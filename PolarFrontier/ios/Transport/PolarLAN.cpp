// PFR06: four-byte network-order integers, then length-prefixed UTF-8.
// Keep in sync with android/src/ru/polarfrontier/rts/PolarLAN.java.
#include "PolarLAN.h"

#include <algorithm>
#include <array>
#include <cerrno>
#include <chrono>
#include <cstdint>
#include <cstring>
#include <deque>
#include <mutex>
#include <string>
#include <thread>

#include <arpa/inet.h>
#include <fcntl.h>
#include <ifaddrs.h>
#include <net/if.h>
#include <netinet/in.h>
#include <netinet/tcp.h>
#include <poll.h>
#include <sys/socket.h>
#include <unistd.h>

namespace {
using Clock = std::chrono::steady_clock;
using Lock = std::lock_guard<std::mutex>;
using namespace std::chrono_literals;

constexpr uint32_t magic = 0x50465206;
constexpr uint16_t port = 34719;
constexpr size_t stateLimit = 512 * 1024, commandLimit = 1024, snapshot = 4096;
constexpr size_t maxPeers = 6; // Two seats plus four simultaneous handshakes.
constexpr char unavailable[] = "Ведущий недоступен. Проверьте адрес, сеть Wi-Fi и доступ к локальной сети.";

bool privateIP(in_addr ip) {
    const auto n = ntohl(ip.s_addr);
    return (n >> 24) == 10 || (n >> 20) == 0xac1 || (n >> 16) == 0xc0a8;
}

sockaddr_in endpoint() {
    sockaddr_in addr{};
#ifdef __APPLE__
    addr.sin_len = sizeof(addr);
#endif
    addr.sin_family = AF_INET;
    addr.sin_port = htons(port);
    return addr;
}

bool localIP(in_addr &ip) {
    ifaddrs *list = nullptr;
    if (getifaddrs(&list) != 0) return false;
    int best = 0;
    for (auto *it = list; it; it = it->ifa_next) {
        if (!it->ifa_addr || it->ifa_addr->sa_family != AF_INET ||
            !(it->ifa_flags & IFF_UP) || (it->ifa_flags & IFF_LOOPBACK)) continue;
        const auto address = reinterpret_cast<sockaddr_in *>(it->ifa_addr)->sin_addr;
        if (!privateIP(address)) continue;
        std::string name(it->ifa_name);
#ifdef __APPLE__
        // Wi-Fi, wired adapters or Personal Hotspot. Exclude mobile/VPN links.
        int rank = name == "en0" ? 3 : name.rfind("en", 0) == 0 ? 2 :
                   name == "bridge100" ? 1 : 0;
#else
        int rank = name.rfind("wl", 0) == 0 ? 3 : name.rfind("eth", 0) == 0 ? 2 :
                   name.rfind("en", 0) == 0 ? 1 : 0;
#endif
        if (rank > best) {
            ip = address;
            best = rank;
        }
    }
    freeifaddrs(list);
    return best != 0;
}

bool configure(int fd) {
    const int yes = 1;
#ifdef __APPLE__
    if (setsockopt(fd, SOL_SOCKET, SO_NOSIGPIPE, &yes, sizeof(yes)) != 0) return false;
#endif
    setsockopt(fd, IPPROTO_TCP, TCP_NODELAY, &yes, sizeof(yes));
    return fcntl(fd, F_SETFL, O_NONBLOCK) != -1;
}

std::string word(uint32_t n) {
    n = htonl(n);
    return std::string(reinterpret_cast<char *>(&n), sizeof(n));
}

uint32_t number(const char *s) {
    uint32_t n;
    memcpy(&n, s, sizeof(n));
    return ntohl(n);
}

void quote(std::string &out, const std::string &value) {
    constexpr char hex[] = "0123456789abcdef";
    out += '"';
    for (unsigned char c : value) {
        if (c < 32) {
            out += "\\u00";
            out += hex[c >> 4];
            out += hex[c & 15];
        } else {
            if (c == '"' || c == '\\') out += '\\';
            out += static_cast<char>(c);
        }
    }
    out += '"';
}

struct Event {
    std::string type;
    int id;
    std::string value;

    void append(std::string &out) const {
        out += "{\"type\":\"" + type + "\"";
        if (type == "host") out += ",\"ip\":";
        else if (type == "error") out += ",\"message\":";
        else {
            out += ",\"id\":" + std::to_string(id);
            if (type == "data") out += ",\"data\":";
        }
        if (!value.empty()) quote(out, value);
        out += '}';
    }
};

struct Peer {
    int fd = -1, id = -1;
    bool connecting = false, rejected = false, drop = false, visible = false;
    Clock::time_point since = Clock::now(), received = since, sent = since, interval = since;
    int frames = 0;
    std::string input;
    std::deque<std::string> output;
    size_t written = 0;

    void reset() {
        if (fd >= 0) close(fd);
        *this = Peer{};
    }

    void enqueue(const char *data, size_t len) {
        if (len > snapshot) {
            // Drop obsolete waiting snapshots, never an in-flight frame or an order.
            auto first = output.begin();
            if (written) ++first;
            output.erase(std::remove_if(first, output.end(),
                [](const auto &f) { return f.size() > snapshot + 4; }), output.end());
        }
        if (output.size() >= 64) {
            drop = true;
            return;
        }
        output.push_back(word(static_cast<uint32_t>(len)));
        output.back().append(data, len);
    }

    bool flush() {
#ifdef __APPLE__
        constexpr int flags = 0; // SO_NOSIGPIPE on Darwin
#else
        constexpr int flags = MSG_NOSIGNAL;
#endif
        while (!output.empty()) {
            const auto &frame = output.front();
            ssize_t n = send(fd, frame.data() + written, frame.size() - written, flags);
            if (n < 0) return errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR;
            if (!n) return false;
            sent = Clock::now();
            written += static_cast<size_t>(n);
            if (written < frame.size()) return true;
            written = 0;
            output.pop_front();
        }
        return !rejected;
    }
};
} // namespace

struct PFLan {
    std::mutex mutex;
    std::thread worker;
    int listener = -1;
    bool host = false, locked = false, stopping = false;
    std::array<Peer, maxPeers> peers;
    std::deque<Event> events;
    std::string result;

    void fail(const char *message) {
        stopping = true;
        events.clear();
        events.push_back({"error", -1, message});
    }

    void stop() {
        {
            Lock guard(mutex);
            stopping = true;
        }
        if (worker.joinable()) worker.join();
        if (listener >= 0) close(listener);
        listener = -1;
        for (auto &p : peers) p.reset();
        events.clear();
        locked = false;
    }

    bool startSocket(const std::string &ip) {
        auto local = endpoint(), target = endpoint();
        if (!host && (inet_pton(AF_INET, ip.c_str(), &target.sin_addr) != 1 ||
                      !privateIP(target.sin_addr))) {
            fail("Введите локальный IPv4 адрес ведущего.");
            return false;
        }
        if (!localIP(local.sin_addr)) {
            fail("Подключитесь к Wi-Fi или включите точку доступа.");
            return false;
        }
        int fd = socket(AF_INET, SOCK_STREAM, 0);
        if (fd < 0) return false;
        if (host) {
            listener = fd;
            const int yes = 1;
            setsockopt(fd, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof(yes));
            if (fcntl(fd, F_SETFL, O_NONBLOCK) < 0 ||
                bind(fd, reinterpret_cast<sockaddr *>(&local), sizeof(local)) != 0 ||
                listen(fd, 4) != 0) return false;
            char text[INET_ADDRSTRLEN];
            if (!inet_ntop(AF_INET, &local.sin_addr, text, sizeof(text))) return false;
            events.push_back({"host", 0, text});
        } else {
            auto &p = peers.front();
            p.fd = fd;
            local.sin_port = 0;
            if (!configure(fd) || bind(fd, reinterpret_cast<sockaddr *>(&local), sizeof(local)) != 0)
                return false;
            p.since = Clock::now();
            p.connecting = connect(fd, reinterpret_cast<sockaddr *>(&target), sizeof(target)) != 0;
            if (p.connecting && errno != EINPROGRESS) return false;
            p.output.push_back(word(magic));
        }
        return true;
    }

    void acceptGuest() {
        sockaddr_in from{};
        socklen_t length = sizeof(from);
        const int fd = accept(listener, reinterpret_cast<sockaddr *>(&from), &length);
        if (fd < 0) return;
        if (privateIP(from.sin_addr) && events.size() < 126 && configure(fd)) {
            for (auto &p : peers) {
                if (p.fd != -1) continue;
                p.since = Clock::now();
                p.fd = fd;
                return;
            }
        }
        close(fd);
    }

    bool handshake(Peer &p) {
        if (number(p.input.data()) != magic) return false;
        if (host) {
            int seat = locked ? -1 : 0;
            if (!locked && events.size() < 126) {
                for (int i : {1, 2}) {
                    if (std::none_of(peers.begin(), peers.end(),
                            [i](const Peer &q){ return q.id == i && !q.drop; })) {
                        seat = i;
                        break;
                    }
                }
            }
            p.output.push_back(word(magic) + word(static_cast<uint32_t>(seat)));
            if (seat <= 0) {
                p.rejected = true;
                return true;
            }
            p.id = seat;
            events.push_back({"join", seat, {}});
            p.input.erase(0, 4);
        } else {
            const auto seat = number(p.input.data() + 4);
            if (seat != 1 && seat != 2) {
                fail(seat == UINT32_MAX ? "Бой уже начался." : "В комнате нет свободных мест.");
                return false;
            }
            p.id = 0;
            events.push_back({"joined", static_cast<int>(seat), {}});
            p.input.erase(0, 8);
        }
        p.sent = p.received = p.interval = Clock::now();
        return true;
    }

    bool read(Peer &p) {
        // Limit work per iteration and handle partial headers, partial payloads and
        // several messages arriving together, including data after the handshake.
        char buf[32768];
        ssize_t n = recv(p.fd, buf, sizeof(buf), 0);
        if (n < 0) return errno == EAGAIN || errno == EWOULDBLOCK || errno == EINTR;
        if (!n) return false;
        p.input.append(buf, static_cast<size_t>(n));
        if (p.id < 0) {
            if (p.input.size() < (host ? 4u : 8u)) return true;
            if (!handshake(p)) return false;
            if (p.rejected) return true;
        }
        const auto now = Clock::now();
        if (now - p.interval >= 1s) {
            p.interval = now;
            p.frames = 0;
        }
        size_t pos = 0;
        while (p.input.size() - pos >= 4) {
            const auto size = number(p.input.data() + pos);
            if (size > (host ? commandLimit : stateLimit)) return false;
            if (p.input.size() - pos < size + 4) break;
            if (++p.frames > (host ? 100 : 40)) return false;
            p.received = now;
            pos += 4;
            if (!size) continue; // heartbeat
            if (!host && size > snapshot) {
                events.erase(std::remove_if(events.begin(), events.end(), [](const auto &e) {
                    return e.type == "data" && e.value.size() > snapshot;
                }), events.end());
            }
            if (events.size() >= 126) return false;
            events.push_back({"data", p.id, p.input.substr(pos, size)});
            pos += size;
        }
        if (pos) p.input.erase(0, pos);
        return true;
    }

    bool service(Peer &p, short revents) {
        if (p.drop || (revents & (POLLERR | POLLNVAL))) return false;
        if (p.connecting && (revents & POLLOUT)) {
            int error = 0;
            socklen_t n = sizeof(error);
            if (getsockopt(p.fd, SOL_SOCKET, SO_ERROR, &error, &n) != 0 || error) return false;
            p.connecting = false;
        }
        const auto now = Clock::now();
        if (p.id < 0 && now - p.since > (host ? 3s : 8s)) return false;
        if (p.id >= 0) {
            if (now - p.received > 10s || now - p.sent > 10s) return false;
            if (p.output.empty() && now - p.sent >= 2s) p.output.push_back(word(0));
        }
        if (!p.rejected && (revents & POLLIN) && !read(p)) return false;
        if (revents & POLLHUP) return false;
        return p.connecting || p.output.empty() || p.flush();
    }

    void run(const std::string &ip) {
        {
            Lock guard(mutex);
            if (stopping) return;
            if (!startSocket(ip)) {
                if (!stopping) fail(host ? "Не удалось создать комнату. Проверьте Wi-Fi." : unavailable);
                return;
            }
        }
        for (;;) {
            pollfd descriptors[1 + maxPeers]{};
            {
                Lock guard(mutex);
                if (stopping) break;
                descriptors[0] = {listener, POLLIN, 0};
                for (size_t i = 0; i < peers.size(); ++i) {
                    const auto &p = peers[i];
                    auto &fd = descriptors[1 + i];
                    fd.fd = p.fd;
                    fd.events = p.rejected ? 0 : POLLIN;
                    if (p.connecting || !p.output.empty()) fd.events |= POLLOUT;
                }
            }
            // No blocking socket I/O under the lock. Poll bounds the latency
            // of new commands, room shutdown and timer checks to one frame.
            int count = poll(descriptors, 1 + maxPeers, 16);
            if (count < 0 && errno == EINTR) continue;
            Lock guard(mutex);
            if (stopping) break;
            if (count < 0 || (descriptors[0].revents & (POLLERR | POLLNVAL | POLLHUP))) {
                fail("Соединение с локальной сетью потеряно.");
                break;
            }
            for (size_t i = 0; i < peers.size(); ++i) {
                auto &p = peers[i];
                if (p.fd < 0 || service(p, descriptors[i + 1].revents)) continue;
                if (!host && !stopping) fail(p.id < 0 ? unavailable : "Связь с ведущим потеряна.");
                if (host && p.id > 0) events.push_back({"left", p.id, {}});
                p.reset();
            }
            if (descriptors[0].revents & POLLIN) acceptGuest();
        }
    }

    void begin(bool hosting, const std::string &ip) {
        stop();
        host = hosting;
        stopping = false;
        try {
            worker = std::thread(&PFLan::run, this, ip);
        } catch (...) {
            fail("Не удалось открыть соединение.");
        }
    }
};

PFLan *pf_create() { return new PFLan; }
void pf_destroy(PFLan *room) {
    if (room) room->stop();
    delete room;
}
void pf_host(PFLan *room) { if (room) room->begin(true, {}); }
void pf_join(PFLan *room, const char *ip) { if (room) room->begin(false, ip ? ip : ""); }
void pf_close(PFLan *room) { if (room) room->stop(); }

void pf_lock(PFLan *room) {
    if (!room) return;
    Lock guard(room->mutex);
    if (!room->host || room->stopping) return;
    room->locked = true;
    for (auto &p : room->peers) {
        if (p.id <= 0 || p.visible) continue;
        p.drop = true;
        auto &events = room->events;
        events.erase(std::remove_if(events.begin(), events.end(), [&](const auto &e) {
            return e.id == p.id && e.type != "left";
        }), events.end());
        // Lock removes the unseen seat entirely. A queue overflow, on the
        // other hand, must report a normal departure for a visible seat.
        p.id = -1;
    }
}

void pf_send_bytes(PFLan *room, int to, const char *data, size_t n) {
    if (!room || !data || !n) return;
    Lock guard(room->mutex);
    if (room->stopping || n > (room->host ? stateLimit : commandLimit)) return;
    for (auto &p : room->peers) {
        if (p.id >= 0 && !p.drop && (p.id == to || (room->host && to == -1)))
            p.enqueue(data, n);
    }
}

void pf_send(PFLan *room, int to, const char *data) {
    if (data) pf_send_bytes(room, to, data, strlen(data));
}

const char *pf_poll(PFLan *room) {
    if (!room) return "[]";
    std::deque<Event> events;
    {
        Lock guard(room->mutex);
        if (room->events.empty()) return "[]";
        events.swap(room->events);
        for (auto &p : room->peers) if (p.id > 0 && !p.drop) p.visible = true;
    }
    auto &json = room->result;
    json = "[";
    for (const auto &event : events) {
        if (json.size() > 1) json += ',';
        event.append(json);
    }
    json += ']';
    return json.c_str();
}
