package ru.polarfrontier.rts;

import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.webkit.JavascriptInterface;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * TCP room for one host (0) and up to three guests (1, 2, 3). Only the packaged page can be loaded.
 * The JavaScript interface only transfers strings and drains queues, never performs I/O.
 */
public final class PolarLAN {
    static final int PORT = 34719;
    private static final int MAGIC = 0x50465206; // "PFR" protocol 6
    private static final int STATE = 1024 * 1024, COMMAND = 4096;
    private static final int SNAPSHOT = 4096, TIMEOUT = 10000, PING = 2000;

    private final ExecutorService control = Executors.newSingleThreadExecutor();
    private final WifiManager.WifiLock wifiLock;
    private volatile Session active;

    PolarLAN(Context context) {
        WifiManager.WifiLock lock = null;
        if (context != null) {
            try {
                WifiManager wm = (WifiManager) context.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                if (wm != null) {
                    int mode = Build.VERSION.SDK_INT >= 29
                            ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                            : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                    lock = wm.createWifiLock(mode, "PolarFrontier:LAN");
                    lock.setReferenceCounted(false);
                }
            } catch (Exception ignored) {}
        }
        this.wifiLock = lock;
    }

    private void holdWifi(boolean on) {
        if (wifiLock == null) return;
        try {
            if (on) {
                if (!wifiLock.isHeld()) wifiLock.acquire();
            } else if (wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (Exception ignored) {}
    }

    @JavascriptInterface public void host() { begin(true, "", null); }

    @JavascriptInterface public void join(String ip) { begin(false, ip == null ? "" : ip.trim(), null); }

    @JavascriptInterface public void hostOnline(String address, String key) { begin(true, address, key); }

    @JavascriptInterface public void joinOnline(String address, String code) { begin(false, address, code); }

    // A non-null secret selects an internet room.
    private synchronized void begin(boolean host, String address, String secret) {
        close();
        if (control.isShutdown()) return;
        holdWifi(true);
        Session room = new Session(host);
        active = room;
        control.execute(() -> room.start(address, secret));
    }

    @JavascriptInterface public synchronized void close() {
        holdWifi(false);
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

    /** Internet room through server/relay.py. Both sides only make outgoing connections. */
    private static final class Relay {
        final String host, secret; // The secret is a server key for the owner and a room code for a guest.
        final int port;

        Relay(String address, String secret) throws IOException {
            String value = address == null ? "" : address.trim();
            int colon = value.indexOf(':');
            int number = PORT;
            if (colon >= 0) {
                try { number = Integer.parseInt(value.substring(colon + 1)); }
                catch (NumberFormatException e) { number = 0; }
                value = value.substring(0, colon);
            }
            this.secret = secret == null ? "" : secret.trim();
            if (!value.matches("[A-Za-z0-9.-]{1,253}") || number < 1 || number > 65535
                    || !this.secret.matches("[A-Za-z0-9]{1,64}")) throw new Refusal("address");
            host = value;
            port = number;
        }

        String address() { return port == PORT ? host : host + ":" + port; }

        /** Connects and returns the server's nonce. */
        String open(Socket socket) throws IOException {
            socket.setTcpNoDelay(true);
            socket.setSendBufferSize(64 * 1024); // Old snapshots must not pile up on a slow uplink.
            socket.connect(new InetSocketAddress(host, port), 7000);
            socket.setSoTimeout(15000);
            String[] greeting = line(socket).split(" ");
            if (greeting.length != 2 || !greeting[0].equals("PFR1")) throw new Refusal("protocol");
            return greeting[1];
        }

        static void say(Socket socket, String text) throws IOException {
            socket.getOutputStream().write((text + "\n").getBytes(StandardCharsets.US_ASCII));
        }

        // Unbuffered on purpose: bytes after the line already belong to the game protocol.
        static String line(Socket socket) throws IOException {
            InputStream input = socket.getInputStream();
            StringBuilder text = new StringBuilder();
            while (text.length() < 256) {
                int ch = input.read();
                if (ch < 0) throw new IOException();
                if (ch == '\n') {
                    String value = text.toString();
                    if (value.startsWith("ERR ")) throw new Refusal(value.substring(4));
                    return value;
                }
                text.append((char)ch);
            }
            throw new Refusal("protocol");
        }

        String proof(String nonce) throws IOException {
            try {
                Mac mac = Mac.getInstance("HmacSHA256");
                mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.US_ASCII), "HmacSHA256"));
                StringBuilder hex = new StringBuilder();
                for (byte b : mac.doFinal(nonce.getBytes(StandardCharsets.US_ASCII))) {
                    hex.append(Character.forDigit(b >> 4 & 15, 16)).append(Character.forDigit(b & 15, 16));
                }
                return hex.toString();
            } catch (GeneralSecurityException e) { throw new IOException(e); }
        }
    }

    /** An error with an explanation for the player. */
    private static final class Refusal extends IOException {
        Refusal(String reason) { super(explain(reason)); }

        static String explain(String reason) {
            switch (reason) {
                case "address": return "Проверьте адрес сервера и код.";
                case "key": return "Сервер отклонил ключ. Проверьте ключ сервера.";
                case "room": return "Комната не найдена. Код меняется при каждом создании комнаты.";
                case "busy": return "Сервер занят или было много попыток. Повторите через минуту.";
                case "silent": return "Ведущий не отвечает. Попросите его создать комнату заново.";
                default: return "Сервер не понял запрос. Обновите игру и сервер.";
            }
        }
    }

    private static String problem(IOException e) {
        if (e instanceof Refusal) return e.getMessage();
        if (e instanceof UnknownHostException) return "Адрес сервера не найден.";
        return "Сервер недоступен. Проверьте интернет, адрес и TCP-порт " + PORT + " на VPS.";
    }

    private static class Session {
        final boolean host;
        final Peer[] peers = new Peer[4];
        final ArrayDeque<Event> events = new ArrayDeque<>();
        final Object seating = new Object();
        volatile Relay relay; // Null in a local network.
        volatile boolean stopped;
        volatile ServerSocket server;
        volatile Socket pending;
        boolean locked;
        Event latest;

        Session(boolean host) { this.host = host; }

        void start(String ip, String secret) {
            if (stopped) return;
            if (secret != null) {
                try { relay = new Relay(ip, secret); }
                catch (IOException e) { fail(problem(e)); return; }
                if (host) async("relay", this::hostOnline);
                else {
                    Socket socket = new Socket();
                    pending = socket;
                    async("join", () -> joinOnline(socket));
                }
                return;
            }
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

        private void hostOnline() {
            Socket control = new Socket();
            pending = control;
            try {
                if (stopped) { dispose(control); return; }
                Relay.say(control, "HOST " + relay.proof(relay.open(control)));
                String[] room = Relay.line(control).split(" ");
                if (room.length != 2 || !room[0].equals("ROOM")) throw new Refusal("protocol");
                synchronized (this) {
                    if (stopped) return;
                    events.add(new Event("host", 0, relay.address() + "/" + room[1]));
                }
                while (!stopped) {
                    String line = Relay.line(control);
                    if (line.equals("PING")) Relay.say(control, "PING");
                    else if (line.startsWith("GUEST ")) async("link", () -> link(line.substring(6)));
                }
            } catch (IOException e) {
                // After the start no new guests are expected and the battle uses its own connections.
                boolean fighting;
                synchronized (this) { fighting = locked; }
                if (!stopped && !fighting) fail(problem(e));
            } finally { dispose(control); }
        }

        private void link(String ticket) {
            Socket socket = new Socket();
            boolean seated = false;
            try {
                relay.open(socket);
                Relay.say(socket, "LINK " + ticket);
                if (!Relay.line(socket).equals("OK")) return;
                synchronized (seating) { seated = !stopped && welcome(socket); }
            } catch (IOException ignored) {
            } finally { if (!seated) dispose(socket); }
        }

        private void joinOnline(Socket socket) {
            try {
                relay.open(socket);
                Relay.say(socket, "JOIN " + relay.secret);
                if (!Relay.line(socket).equals("OK")) throw new Refusal("protocol");
                greet(socket);
            } catch (IOException e) {
                if (!stopped) fail(problem(e));
            }
        }

        private boolean welcome(Socket socket) throws IOException {
            Peer peer = new Peer(this, socket);
            if (peer.input.readInt() != MAGIC) return false;
            int id;
            synchronized (this) {
                if (stopped) return false;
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
            if (id <= 0) return false;
            synchronized (this) {
                if (stopped || locked || events.size() >= 126) return false;
                peers[id] = peer;
                if (relay == null) pending = null; // Online it holds the control connection.
                events.add(new Event("join", id, null));
                peer.start(id);
            }
            return true;
        }

        private void connect(Socket socket, InetAddress target) {
            try {
                socket.connect(new InetSocketAddress(target, PORT), 5000);
                greet(socket);
            } catch (IOException e) {
                if (!stopped) fail("Ведущий недоступен. Проверьте адрес и сеть Wi-Fi.");
            }
        }

        private void greet(Socket socket) throws IOException {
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
        final Inflater inflater;
        final Deflater deflater;
        final ArrayDeque<String> out = new ArrayDeque<>();
        boolean visible;
        boolean started;
        volatile boolean done;
        volatile long writing;
        int id;
        String latest;

        Peer(Session session, Socket socket) throws IOException {
            this.session = session;
            this.socket = socket;
            socket.setTcpNoDelay(true);
            try { socket.setTrafficClass(0x10); } catch (Exception ignored) {}
            try {
                socket.setSendBufferSize(48 * 1024);
                socket.setReceiveBufferSize(64 * 1024);
            } catch (Exception ignored) {}
            socket.setSoTimeout(session.relay == null ? 3000 : session.host ? 5000 : 20000);
            InputStream in = socket.getInputStream();
            OutputStream out = socket.getOutputStream();
            if (session.relay != null) {
                // Snapshots are repetitive JSON. Compression keeps a big battle within a home uplink.
                inflater = new Inflater();
                deflater = new Deflater(Deflater.BEST_SPEED);
                in = new InflaterInputStream(in, inflater, 8192);
                out = new DeflaterOutputStream(out, deflater, 8192, true);
            } else {
                inflater = null;
                deflater = null;
            }
            input = new DataInputStream(new BufferedInputStream(in));
            output = new DataOutputStream(new BufferedOutputStream(out));
        }

        void start(int id) {
            this.id = id;
            started = true;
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
            synchronized (this) {
                if (!started) {
                    if (inflater != null) inflater.end();
                    if (deflater != null) deflater.end();
                }
                notifyAll();
            }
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
            } finally {
                if (deflater != null) deflater.end();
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
                    // After an internet hiccup a few seconds of messages arrive at once.
                    if (++count > (session.relay != null ? 400 : 180)) throw new IOException();
                    if (length == 0) continue;
                    byte[] bytes = new byte[length];
                    input.readFully(bytes);
                    session.receive(this, new String(bytes, StandardCharsets.UTF_8));
                }
            } catch (IOException closed) {
                session.lost(this);
            } finally {
                if (inflater != null) inflater.end();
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
