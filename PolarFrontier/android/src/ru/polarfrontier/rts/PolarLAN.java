package ru.polarfrontier.rts;

import android.webkit.JavascriptInterface;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * TCP room for one host (0) and up to three guests (1, 2, 3). Only the packaged page can be loaded.
 * The JavaScript interface only transfers strings and drains queues, never performs I/O.
 */
public final class PolarLAN {
    static final int PORT = 34719;
    private static final int MAGIC = 0x50465206; // "PFR" protocol 6
    private static final int STATE = 512 * 1024, COMMAND = 4096;
    private static final int SNAPSHOT = 4096, TIMEOUT = 10000, PING = 2000;

    private final ExecutorService control = Executors.newSingleThreadExecutor();
    private volatile Session active;

    @JavascriptInterface public void host() { begin(null); }

    @JavascriptInterface public void join(String ip) { begin(ip == null ? "" : ip.trim()); }

    private synchronized void begin(String ip) {
        close();
        if (control.isShutdown()) return;
        Session room = new Session(ip == null);
        active = room;
        control.execute(() -> room.start(ip));
    }

    @JavascriptInterface public synchronized void close() {
        Session old = active;
        active = null; // All future events from old sockets become unreachable.
        if (old != null) {
            old.stopped = true;
            control.execute(old::shutdown);
        }
    }

    synchronized void destroy() {
        close();
        control.shutdown();
    }

    @JavascriptInterface public synchronized void lock() {
        Session room = active;
        if (room != null && room.host) room.lock(control);
    }

    @JavascriptInterface public void send(int to, String data) {
        Session room = active;
        if (room != null && data != null && !data.isEmpty()
                && data.length() <= (room.host ? STATE : COMMAND)) room.send(to, data);
    }

    @JavascriptInterface public String poll() {
        Session room = active;
        return room == null ? "[]" : room.poll();
    }

    private static void async(String name, Runnable work) {
        Thread thread = new Thread(work, "PolarLAN-" + name);
        thread.setDaemon(true);
        thread.start();
    }

    private static void dispose(Closeable object) {
        if (object != null) try { object.close(); } catch (IOException ignored) {}
    }

    private static boolean privateIPv4(InetAddress ip) {
        return ip instanceof Inet4Address && ip.isSiteLocalAddress();
    }

    // Do not resolve DNS names or permit public, multicast, loopback or link-local addresses.
    private static InetAddress parse(String value) throws IOException {
        if (value.length() > 15) throw new IOException();
        String[] parts = value.split("\\.", -1);
        if (parts.length != 4) throw new IOException();
        byte[] address = new byte[4];
        for (int i = 0; i < 4; i++) {
            if (!parts[i].matches("[0-9]{1,3}")) throw new IOException();
            int n = Integer.parseInt(parts[i]);
            if (n > 255) throw new IOException();
            address[i] = (byte)n;
        }
        InetAddress result = InetAddress.getByAddress(address);
        if (!privateIPv4(result)) throw new IOException();
        return result;
    }

    private static InetAddress localIP() throws IOException {
        InetAddress best = null;
        int priority = -1;
        for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            String name = net.getName();
            if (name.startsWith("rmnet") || name.startsWith("ccmni")
                    || name.startsWith("tun") || name.startsWith("p2p")) continue;
            for (InetAddress ip : Collections.list(net.getInetAddresses())) {
                if (!privateIPv4(ip)) continue;
                int rank = name.startsWith("wlan") || name.startsWith("ap") || name.startsWith("swlan")
                        ? 3 : name.startsWith("eth") ? 2 : 1;
                if (rank > priority) {
                    priority = rank;
                    best = ip;
                }
            }
        }
        return best;
    }

    private static class Session {
        final boolean host;
        final Peer[] peers = new Peer[4];
        final ArrayDeque<Event> events = new ArrayDeque<>();
        volatile boolean stopped;
        volatile ServerSocket server;
        volatile Socket pending;
        boolean locked;
        Event latest;

        Session(boolean host) { this.host = host; }

        void start(String ip) {
            if (stopped) return;
            try {
                if (host) {
                    InetAddress local = localIP();
                    if (local == null) {
                        synchronized (this) {
                            events.add(new Event("host", 0, "Без Wi-Fi · с ботами"));
                        }
                        return;
                    }
                    server = new ServerSocket();
                    server.setReuseAddress(true);
                    server.bind(new InetSocketAddress(local, PORT), 6);
                    synchronized (this) {
                        events.add(new Event("host", 0, local.getHostAddress()));
                    }
                    async("accept", this::listen);
                } else {
                    InetAddress target;
                    try { target = parse(ip); }
                    catch (IOException invalid) {
                        fail("Введите локальный IPv4 адрес ведущего.");
                        return;
                    }
                    Socket socket = new Socket();
                    pending = socket;
                    async("join", () -> connect(socket, target));
                }
            } catch (IOException | RuntimeException unavailable) {
                fail(host ? "Не удалось создать комнату. Проверьте Wi-Fi и повторите попытку."
                          : "Не удалось открыть соединение.");
            }
        }

        private void listen() {
            while (!stopped) {
                Socket socket;
                try { socket = server.accept(); }
                catch (IOException e) {
                    if (!stopped) fail("Соединение с локальной сетью потеряно.");
                    return;
                }
                pending = socket;
                try {
                    if (!stopped && privateIPv4(socket.getInetAddress())) welcome(socket);
                } catch (IOException ignored) {
                    // A failed handshake affects just the connecting player.
                } finally {
                    if (pending == socket) dispose(socket);
                    pending = null;
                }
            }
        }

        private void welcome(Socket socket) throws IOException {
            Peer peer = new Peer(this, socket);
            if (peer.input.readInt() != MAGIC) return;
            int id;
            synchronized (this) {
                if (stopped) return;
                if (locked) id = -1;
                else {
                    id = 0;
                    for (int i = 1; i <= 3; i++) {
                        if (peers[i] == null) { id = i; break; }
                    }
                }
            }
            peer.output.writeInt(MAGIC);
            peer.output.writeInt(id);
            peer.output.flush();
            if (id <= 0) return;
            synchronized (this) {
                if (stopped || locked || events.size() >= 126) return;
                peers[id] = peer;
                pending = null;
                events.add(new Event("join", id, null));
                peer.start(id);
            }
        }

        private void connect(Socket socket, InetAddress target) {
            try {
                socket.connect(new InetSocketAddress(target, PORT), 5000);
                Peer peer = new Peer(this, socket);
                peer.output.writeInt(MAGIC);
                peer.output.flush();
                if (peer.input.readInt() != MAGIC) throw new IOException();
                int id = peer.input.readInt();
                if (id < 1 || id > 3) {
                    fail(id == -1 ? "Бой уже начался." : "В комнате нет свободных мест.");
                    return;
                }
                synchronized (this) {
                    if (stopped) return;
                    pending = null;
                    peers[0] = peer;
                    events.add(new Event("joined", id, null));
                    peer.start(0);
                }
            } catch (IOException e) {
                if (!stopped) fail("Ведущий недоступен. Проверьте адрес и сеть Wi-Fi.");
            }
        }

        synchronized void lock(ExecutorService control) {
            locked = true;
            // Only keep guests that were visible in the host's last poll.
            for (int i = 1; i <= 3; ++i) {
                Peer peer = peers[i];
                if (peer == null || peer.visible) continue;
                peers[i] = null;
                final int id = i;
                for (java.util.Iterator<Event> it = events.iterator(); it.hasNext();) {
                    Event event = it.next();
                    if (event.id == id && !event.type.equals("left")) it.remove();
                }
                control.execute(peer::stop);
            }
        }

        synchronized void send(int target, String data) {
            if (stopped) return;
            for (int i = 0; i < peers.length; ++i) {
                Peer peer = peers[i];
                if (peer != null && (target == i || (host && target == -1))) peer.enqueue(data);
            }
        }

        synchronized void receive(Peer peer, String value) throws IOException {
            if (stopped || peers[peer.id] != peer) return;
            Event event = new Event("data", peer.id, value);
            if (!host && value.length() > SNAPSHOT) {
                if (latest != null) events.remove(latest);
                latest = event;
            }
            if (events.size() >= 126) throw new IOException();
            events.add(event);
        }

        void lost(Peer peer) {
            synchronized (this) {
                if (stopped || peers[peer.id] != peer) return;
                peers[peer.id] = null;
                if (host) events.add(new Event("left", peer.id, null));
            }
            peer.stop();
            if (!host) fail("Связь с ведущим потеряна.");
        }

        String poll() {
            List<Event> batch;
            synchronized (this) {
                if (events.isEmpty()) return "[]";
                batch = new ArrayList<>(events);
                events.clear();
                latest = null;
                for (Peer peer : peers) if (peer != null) peer.visible = true;
            }
            StringBuilder json = new StringBuilder("[");
            for (Event event : batch) {
                if (json.length() > 1) json.append(',');
                event.append(json);
            }
            return json.append(']').toString();
        }

        private void fail(String message) {
            synchronized (this) {
                if (stopped) return;
                stopped = true;
                events.clear();
                events.add(new Event("error", -1, message));
            }
            shutdown();
        }

        void shutdown() {
            dispose(server);
            dispose(pending);
            Peer[] all;
            synchronized (this) { all = peers.clone(); }
            for (Peer peer : all) if (peer != null) peer.stop();
        }
    }

    private static class Peer {
        final Session session;
        final Socket socket;
        final DataInputStream input;
        final DataOutputStream output;
        final ArrayDeque<String> out = new ArrayDeque<>();
        boolean visible;
        volatile boolean done;
        volatile long writing;
        int id;
        String latest;

        Peer(Session session, Socket socket) throws IOException {
            this.session = session;
            this.socket = socket;
            socket.setTcpNoDelay(true);
            socket.setSoTimeout(3000);
            input = new DataInputStream(new BufferedInputStream(socket.getInputStream()));
            output = new DataOutputStream(new BufferedOutputStream(socket.getOutputStream()));
        }

        void start(int id) {
            this.id = id;
            async("write", this::writer);
            async("read", this::reader);
        }

        synchronized void enqueue(String message) {
            if (done) return;
            if (message.length() > SNAPSHOT) {
                if (latest != null) out.remove(latest);
                latest = message;
            }
            if (out.size() >= 64) {
                done = true;
                async("drop", () -> session.lost(this));
                return;
            }
            out.add(message);
            notifyAll();
        }

        void stop() {
            done = true;
            dispose(socket);
            synchronized (this) { notifyAll(); }
        }

        private void writer() {
            try {
                while (!done) {
                    String message;
                    synchronized (this) {
                        if (out.isEmpty()) wait(PING);
                        if (done) break;
                        message = out.poll();
                        if (message == latest) latest = null;
                    }
                    byte[] bytes = message == null ? new byte[0] : message.getBytes(StandardCharsets.UTF_8);
                    if (bytes.length > (session.host ? STATE : COMMAND)) throw new IOException();
                    writing = System.nanoTime();
                    output.writeInt(bytes.length); // Zero is a heartbeat while the lobby is idle.
                    output.write(bytes);
                    output.flush();
                    writing = 0;
                }
            } catch (IOException | InterruptedException closed) {
                session.lost(this);
            }
        }

        private void reader() {
            try {
                socket.setSoTimeout(TIMEOUT);
                long first = System.nanoTime();
                int count = 0;
                while (!done) {
                    int length = input.readInt();
                    if (length < 0 || length > (session.host ? COMMAND : STATE)) throw new IOException();
                    long now = System.nanoTime();
                    long started = writing;
                    if (started != 0 && now - started > TIMEOUT * 1000000L) throw new IOException();
                    if (now - first >= 1000000000L) {
                        first = now;
                        count = 0;
                    }
                    if (++count > (session.host ? 100 : 40)) throw new IOException();
                    if (length == 0) continue;
                    byte[] bytes = new byte[length];
                    input.readFully(bytes);
                    session.receive(this, new String(bytes, StandardCharsets.UTF_8));
                }
            } catch (IOException closed) {
                session.lost(this);
            }
        }
    }

    private static class Event {
        final String type;
        final int id;
        final String value;
        Event(String type, int id, String value) { this.type = type; this.id = id; this.value = value; }

        // No evaluation of network strings in the WebView. poll() always returns JSON.
        void append(StringBuilder json) {
            json.append("{\"type\":\"").append(type).append('"');
            if (type.equals("host")) json.append(",\"ip\":");
            else if (type.equals("error")) json.append(",\"message\":");
            else {
                json.append(",\"id\":").append(id);
                if (value != null) json.append(",\"data\":");
            }
            if (value != null) {
                json.append('"');
                for (int i = 0; i < value.length(); i++) {
                    char ch = value.charAt(i);
                    if (ch == '"' || ch == '\\') json.append('\\');
                    if (ch < 32) {
                        json.append("\\u00").append(Character.forDigit(ch >> 4, 16))
                                .append(Character.forDigit(ch & 15, 16));
                    } else json.append(ch);
                }
                json.append('"');
            }
            json.append('}');
        }
    }
}
