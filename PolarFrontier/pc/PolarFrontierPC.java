import com.sun.net.httpserver.Headers;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.awt.Desktop;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayOutputStream;
import java.io.Closeable;
import java.io.DataInputStream;
import java.io.DataOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Desktop (PC) launcher and LAN bridge for Polar Frontier.
 * Serves the shared PolarFrontier/web assets over localhost and runs the exact same
 * binary TCP LAN protocol (port 34719, MAGIC 0x50465206) as Android's PolarLAN.java
 * so PC and Android devices play seamlessly in the same 4-player + bots session.
 */
public final class PolarFrontierPC {
    static final int LAN_PORT = 34719;
    private static final int MAGIC = 0x50465206; // "PFR" protocol 6 (identical to Android PolarLAN)
    private static final int STATE = 512 * 1024;
    private static final int COMMAND = 4096;
    private static final int SNAPSHOT = 4096;
    private static final int TIMEOUT = 10000;
    private static final int PING = 2000;

    private static final String PC_BRIDGE_JS =
        "'use strict';\n" +
        "(function(){\n" +
        "  if (window.PolarLAN) return;\n" +
        "  let active = false;\n" +
        "  let polling = false;\n" +
        "  const queue = [];\n" +
        "  let chain = Promise.resolve();\n" +
        "  function post(url, body) {\n" +
        "    chain = chain.then(() => fetch(url, {\n" +
        "      method: 'POST',\n" +
        "      headers: {'Content-Type': 'text/plain; charset=utf-8'},\n" +
        "      body: body == null ? '' : String(body)\n" +
        "    })).catch(() => {});\n" +
        "  }\n" +
        "  async function pump() {\n" +
        "    if (polling || !active) return;\n" +
        "    polling = true;\n" +
        "    try {\n" +
        "      const res = await fetch('/api/lan/poll', {cache: 'no-store'});\n" +
        "      if (res.ok) {\n" +
        "        const txt = await res.text();\n" +
        "        if (txt && txt !== '[]') {\n" +
        "          const list = JSON.parse(txt);\n" +
        "          if (Array.isArray(list) && list.length) queue.push(...list);\n" +
        "        }\n" +
        "      }\n" +
        "    } catch (e) {}\n" +
        "    polling = false;\n" +
        "  }\n" +
        "  setInterval(() => { if (active) pump(); }, 30);\n" +
        "  setInterval(() => { fetch('/api/ping', {cache: 'no-store'}).catch(() => {}); }, 2500);\n" +
        "  window.addEventListener('beforeunload', () => {\n" +
        "    if (navigator.sendBeacon) navigator.sendBeacon('/api/quit', '1');\n" +
        "  });\n" +
        "  window.PolarLAN = {\n" +
        "    host() { active = true; queue.length = 0; post('/api/lan/host', ''); setTimeout(pump, 40); },\n" +
        "    join(ip) { active = true; queue.length = 0; post('/api/lan/join', ip || ''); setTimeout(pump, 40); },\n" +
        "    close() { active = false; queue.length = 0; post('/api/lan/close', ''); },\n" +
        "    lock() { post('/api/lan/lock', ''); },\n" +
        "    send(to, data) { post('/api/lan/send?to=' + encodeURIComponent(String(to)), data || ''); },\n" +
        "    poll() {\n" +
        "      if (!queue.length) return '[]';\n" +
        "      const out = queue.splice(0, queue.length);\n" +
        "      return JSON.stringify(out);\n" +
        "    }\n" +
        "  };\n" +
        "})();\n";

    public static void main(String[] args) throws Exception {
        Path webDir = null;
        boolean noBrowser = false;
        int httpPort = 0;
        for (int i = 0; i < args.length; i++) {
            if ("--web".equals(args[i]) && i + 1 < args.length) {
                webDir = Paths.get(args[++i]).toAbsolutePath().normalize();
            } else if ("--no-browser".equals(args[i])) {
                noBrowser = true;
            } else if ("--port".equals(args[i]) && i + 1 < args.length) {
                httpPort = Integer.parseInt(args[++i]);
            }
        }
        if (webDir == null) webDir = locateWebDir();
        if (webDir == null || !Files.isDirectory(webDir) || !Files.isRegularFile(webDir.resolve("index.html"))) {
            System.err.println("ERROR: Could not locate PolarFrontier/web directory.");
            System.exit(1);
        }

        final Path root = webDir;
        final LanEngine lan = new LanEngine();
        final AtomicLong lastPing = new AtomicLong(System.currentTimeMillis());
        final boolean autoQuit = !noBrowser;

        HttpServer server;
        if (httpPort != 0) {
            server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), httpPort), 32);
        } else {
            HttpServer bound;
            try {
                bound = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 34720), 32);
            } catch (IOException busy) {
                bound = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 32);
            }
            server = bound;
        }
        server.setExecutor(Executors.newCachedThreadPool(r -> {
            Thread t = new Thread(r, "PolarPC-HTTP");
            t.setDaemon(true);
            return t;
        }));

        server.createContext("/pc-bridge.js", ex -> {
            byte[] data = PC_BRIDGE_JS.getBytes(StandardCharsets.UTF_8);
            sendBytes(ex, 200, "application/javascript; charset=utf-8", data);
        });

        server.createContext("/api/ping", ex -> {
            lastPing.set(System.currentTimeMillis());
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });

        server.createContext("/api/quit", ex -> {
            sendBytes(ex, 200, "text/plain", "bye".getBytes(StandardCharsets.UTF_8));
            if (autoQuit) {
                new Thread(() -> {
                    try { Thread.sleep(350); } catch (InterruptedException ignored) {}
                    lan.destroy();
                    server.stop(0);
                    System.exit(0);
                }, "PolarPC-Exit").start();
            }
        });

        server.createContext("/api/lan/host", ex -> {
            drainBody(ex);
            lan.host();
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });
        server.createContext("/api/lan/join", ex -> {
            String ip = readBody(ex);
            lan.join(ip);
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });
        server.createContext("/api/lan/close", ex -> {
            drainBody(ex);
            lan.close();
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });
        server.createContext("/api/lan/lock", ex -> {
            drainBody(ex);
            lan.lock();
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });
        server.createContext("/api/lan/send", ex -> {
            String q = ex.getRequestURI().getRawQuery();
            int to = -1;
            if (q != null) {
                for (String pair : q.split("&")) {
                    if (pair.startsWith("to=")) {
                        try { to = Integer.parseInt(pair.substring(3)); } catch (NumberFormatException ignored) {}
                    }
                }
            }
            String body = readBody(ex);
            lan.send(to, body);
            sendBytes(ex, 200, "text/plain", "ok".getBytes(StandardCharsets.UTF_8));
        });
        server.createContext("/api/lan/poll", ex -> {
            lastPing.set(System.currentTimeMillis());
            byte[] json = lan.poll().getBytes(StandardCharsets.UTF_8);
            sendBytes(ex, 200, "application/json; charset=utf-8", json);
        });

        server.createContext("/", ex -> serveStatic(ex, root));
        server.start();

        int actualPort = server.getAddress().getPort();
        String url = "http://127.0.0.1:" + actualPort + "/";
        System.out.println("Polar Frontier PC running at " + url);
        System.out.println("Shared web dir: " + root);
        InetAddress ip = LanEngine.localIP();
        System.out.println("LAN IPv4 (TCP " + LAN_PORT + "): " + (ip != null ? ip.getHostAddress() : "Offline"));

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            lan.destroy();
            server.stop(0);
        }));

        if (autoQuit) {
            ScheduledExecutorService watchdog = Executors.newSingleThreadScheduledExecutor(r -> {
                Thread t = new Thread(r, "PolarPC-Watchdog");
                t.setDaemon(true);
                return t;
            });
            // Exit automatically if browser window was closed without firing beforeunload.
            watchdog.scheduleAtFixedRate(() -> {
                if (System.currentTimeMillis() - lastPing.get() > 25000) {
                    lan.destroy();
                    server.stop(0);
                    System.exit(0);
                }
            }, 30, 5, TimeUnit.SECONDS);

            launchWindow(url);
        }
    }

    private static Path locateWebDir() {
        try {
            Path codeLoc = Paths.get(PolarFrontierPC.class.getProtectionDomain().getCodeSource().getLocation().toURI());
            Path base = Files.isRegularFile(codeLoc) ? codeLoc.getParent() : codeLoc;
            Path[] candidates = new Path[] {
                base.resolve("../web"),
                base.resolve("web"),
                base.resolve("PolarFrontier/web"),
                Paths.get("").toAbsolutePath().resolve("PolarFrontier/web"),
                Paths.get("").toAbsolutePath().resolve("web")
            };
            for (Path p : candidates) {
                Path norm = p.toAbsolutePath().normalize();
                if (Files.isRegularFile(norm.resolve("index.html"))) return norm;
            }
        } catch (Exception ignored) {}
        return null;
    }

    private static void launchWindow(String url) {
        String os = System.getProperty("os.name", "").toLowerCase(Locale.ROOT);
        if (os.contains("win")) {
            String[] browsers = new String[] {
                System.getenv("ProgramFiles(x86)") + "\\Microsoft\\Edge\\Application\\msedge.exe",
                System.getenv("ProgramFiles") + "\\Microsoft\\Edge\\Application\\msedge.exe",
                System.getenv("ProgramFiles") + "\\Google\\Chrome\\Application\\chrome.exe",
                System.getenv("ProgramFiles(x86)") + "\\Google\\Chrome\\Application\\chrome.exe",
                System.getenv("LOCALAPPDATA") + "\\Google\\Chrome\\Application\\chrome.exe"
            };
            String localAppData = System.getenv("LOCALAPPDATA");
            String profileDir = (localAppData != null ? localAppData : System.getProperty("user.home"))
                + File.separator + "PolarFrontierPC" + File.separator + "profile";
            for (String exe : browsers) {
                if (exe != null && new File(exe).isFile()) {
                    try {
                        new ProcessBuilder(
                            exe,
                            "--app=" + url,
                            "--window-size=1280,720",
                            "--user-data-dir=" + profileDir,
                            "--no-first-run",
                            "--disable-features=Translate"
                        ).start();
                        return;
                    } catch (IOException ignored) {}
                }
            }
        }
        try {
            if (Desktop.isDesktopSupported()) {
                Desktop.getDesktop().browse(URI.create(url));
            }
        } catch (Exception e) {
            System.out.println("Open in browser: " + url);
        }
    }

    private static void serveStatic(HttpExchange ex, Path root) throws IOException {
        String reqPath = ex.getRequestURI().getPath();
        if (reqPath == null || reqPath.equals("/") || reqPath.isEmpty()) reqPath = "/index.html";
        if (reqPath.startsWith("/")) reqPath = reqPath.substring(1);
        Path target = root.resolve(reqPath).normalize();
        if (!target.startsWith(root) || !Files.isRegularFile(target)) {
            sendBytes(ex, 404, "text/plain", "Not found".getBytes(StandardCharsets.UTF_8));
            return;
        }
        byte[] bytes = Files.readAllBytes(target);
        if ("index.html".equals(reqPath)) {
            String html = new String(bytes, StandardCharsets.UTF_8);
            String inject = "<script src=\"pc-bridge.js\"></script>\n<script src=\"network.js\"></script>";
            if (html.contains("<script src=\"network.js\"></script>")) {
                html = html.replace("<script src=\"network.js\"></script>", inject);
            } else {
                html = html.replace("</body>", "<script src=\"pc-bridge.js\"></script>\n</body>");
            }
            bytes = html.getBytes(StandardCharsets.UTF_8);
        }
        String range = ex.getRequestHeaders().getFirst("Range");
        if (range != null && range.startsWith("bytes=") && bytes.length > 0) {
            try {
                String spec = range.substring(6).trim();
                int dash = spec.indexOf('-');
                if (dash >= 0) {
                    String a = spec.substring(0, dash).trim();
                    String b = spec.substring(dash + 1).trim();
                    int start = a.isEmpty() ? Math.max(0, bytes.length - Integer.parseInt(b)) : Integer.parseInt(a);
                    int end = (a.isEmpty() || b.isEmpty()) ? bytes.length - 1 : Math.min(bytes.length - 1, Integer.parseInt(b));
                    if (start >= 0 && start <= end && start < bytes.length) {
                        int len = end - start + 1;
                        Headers h = ex.getResponseHeaders();
                        h.set("Content-Type", mime(reqPath));
                        h.set("Accept-Ranges", "bytes");
                        h.set("Content-Range", "bytes " + start + "-" + end + "/" + bytes.length);
                        h.set("Cache-Control", "no-store");
                        ex.sendResponseHeaders(206, len);
                        try (OutputStream os = ex.getResponseBody()) {
                            os.write(bytes, start, len);
                        }
                        return;
                    }
                }
            } catch (Exception ignored) {}
        }
        sendBytes(ex, 200, mime(reqPath), bytes);
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html; charset=utf-8";
        if (path.endsWith(".js")) return "application/javascript; charset=utf-8";
        if (path.endsWith(".css")) return "text/css; charset=utf-8";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".webp")) return "image/webp";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".json")) return "application/json; charset=utf-8";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".ogg")) return "audio/ogg";
        if (path.endsWith(".wav")) return "audio/wav";
        if (path.endsWith(".m4a")) return "audio/mp4";
        return "application/octet-stream";
    }

    private static void sendBytes(HttpExchange ex, int code, String contentType, byte[] data) throws IOException {
        Headers h = ex.getResponseHeaders();
        h.set("Content-Type", contentType);
        h.set("Cache-Control", "no-store");
        ex.sendResponseHeaders(code, data.length);
        try (OutputStream os = ex.getResponseBody()) {
            os.write(data);
        }
    }

    private static String readBody(HttpExchange ex) throws IOException {
        try (InputStream is = ex.getRequestBody()) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = is.read(buf)) >= 0) {
                if (out.size() + n > STATE + 4096) break;
                out.write(buf, 0, n);
            }
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        }
    }

    private static void drainBody(HttpExchange ex) throws IOException {
        try (InputStream is = ex.getRequestBody()) {
            byte[] buf = new byte[1024];
            while (is.read(buf) >= 0) {}
        }
    }

    /**
     * Wire-compatible LAN TCP engine matching Android's ru.polarfrontier.rts.PolarLAN.
     */
    public static final class LanEngine {
        private final ExecutorService control = Executors.newSingleThreadExecutor(r -> {
            Thread t = new Thread(r, "PolarLAN-Control");
            t.setDaemon(true);
            return t;
        });
        private volatile Session active;

        public void host() { begin(null); }

        public void join(String ip) { begin(ip == null ? "" : ip.trim()); }

        private synchronized void begin(String ip) {
            close();
            if (control.isShutdown()) return;
            Session room = new Session(ip == null);
            active = room;
            control.execute(() -> room.start(ip));
        }

        public synchronized void close() {
            Session old = active;
            active = null;
            if (old != null) {
                old.stopped = true;
                control.execute(old::shutdown);
            }
        }

        public synchronized void destroy() {
            close();
            control.shutdown();
        }

        public synchronized void lock() {
            Session room = active;
            if (room != null && room.host) room.lock(control);
        }

        public void send(int to, String data) {
            Session room = active;
            if (room != null && data != null && !data.isEmpty()
                    && data.length() <= (room.host ? STATE : COMMAND)) room.send(to, data);
        }

        public String poll() {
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
            return ip instanceof Inet4Address && (ip.isSiteLocalAddress() || ip.isLoopbackAddress());
        }

        private static InetAddress parse(String value) throws IOException {
            if (value.length() > 15) throw new IOException();
            String[] parts = value.split("\\.", -1);
            if (parts.length != 4) throw new IOException();
            byte[] address = new byte[4];
            for (int i = 0; i < 4; i++) {
                if (!parts[i].matches("[0-9]{1,3}")) throw new IOException();
                int n = Integer.parseInt(parts[i]);
                if (n > 255) throw new IOException();
                address[i] = (byte) n;
            }
            InetAddress result = InetAddress.getByAddress(address);
            if (!privateIPv4(result)) throw new IOException();
            return result;
        }

        private static int interfaceScore(NetworkInterface net, InetAddress ip) {
            String n = (net.getName() + " " + net.getDisplayName()).toLowerCase(Locale.ROOT);
            int score = 0;
            if (n.contains("wi-fi") || n.contains("wifi") || n.contains("wlan") || n.contains("wireless")) score += 60;
            else if (n.contains("ethernet") || n.contains("eth") || n.contains("en0")) score += 45;
            if (n.contains("virtual") || n.contains("vethernet") || n.contains("hyper-v") || n.contains("wsl")
                    || n.contains("vmware") || n.contains("vbox") || n.contains("docker") || n.contains("tailscale")
                    || n.contains("zerotier") || n.contains("hamachi") || n.contains("bluetooth")) score -= 80;
            byte[] b = ip.getAddress();
            int a0 = b[0] & 0xFF, a1 = b[1] & 0xFF;
            if (a0 == 192 && a1 == 168) score += 25;
            else if (a0 == 10) score += 15;
            else if (a0 == 172 && a1 >= 16 && a1 <= 31) score += 10;
            return score;
        }

        public static InetAddress localIP() {
            InetAddress best = null;
            int bestScore = Integer.MIN_VALUE;
            try {
                for (NetworkInterface net : Collections.list(NetworkInterface.getNetworkInterfaces())) {
                    if (!net.isUp() || net.isLoopback() || net.isVirtual()) continue;
                    for (InetAddress ip : Collections.list(net.getInetAddresses())) {
                        if (ip instanceof Inet4Address && ip.isSiteLocalAddress()) {
                            int s = interfaceScore(net, ip);
                            if (s > bestScore) {
                                bestScore = s;
                                best = ip;
                            }
                        }
                    }
                }
            } catch (IOException ignored) {}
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
                        // Bind on wildcard 0.0.0.0 so both Wi-Fi peers and local loopback tests can reach port 34719.
                        server.bind(new InetSocketAddress(LAN_PORT), 6);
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
                    fail(host ? "Не удалось создать комнату. Проверьте порт " + LAN_PORT + " и сеть."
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
                    socket.connect(new InetSocketAddress(target, LAN_PORT), 5000);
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
                        output.writeInt(bytes.length);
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
}
