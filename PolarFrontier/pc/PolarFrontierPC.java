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
import java.net.URLDecoder;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.security.GeneralSecurityException;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;
import java.util.zip.Inflater;
import java.util.zip.InflaterInputStream;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Desktop (PC) launcher and LAN bridge for Polar Frontier.
 * Serves the shared PolarFrontier/web assets over localhost and runs the exact same
 * binary TCP LAN protocol (port 34719, MAGIC 0x50465206) as Android's PolarLAN.java
 * so PC and Android devices play seamlessly in the same 4-player + bots session.
 */
public final class PolarFrontierPC {
    static final int LAN_PORT = 34719;
    private static final int MAGIC = 0x50465206; // "PFR" protocol 6 (identical to Android PolarLAN)
    private static final int STATE = 1024 * 1024;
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
        "  let flushing = false;\n" +
        "  let stream = null;\n" +
        "  const queue = [];\n" +
        "  const sendQueue = [];\n" +
        "  function ingest(txt) {\n" +
        "    if (!txt || txt === '[]') return;\n" +
        "    try {\n" +
        "      const list = JSON.parse(txt);\n" +
        "      if (!Array.isArray(list) || !list.length) return;\n" +
        "      for (let i = 0; i < list.length; i++) {\n" +
        "        const ev = list[i];\n" +
        "        if (ev && ev.type === 'data' && typeof ev.data === 'string' && ev.data.length > 4096) {\n" +
        "          for (let j = queue.length - 1; j >= 0; j--) {\n" +
        "            const q = queue[j];\n" +
        "            if (q && q.type === 'data' && q.id === ev.id && typeof q.data === 'string' && q.data.length > 4096) {\n" +
        "              queue.splice(j, 1);\n" +
        "            }\n" +
        "          }\n" +
        "        }\n" +
        "        if (queue.length >= 128) queue.shift();\n" +
        "        queue.push(ev);\n" +
        "      }\n" +
        "    } catch (e) {}\n" +
        "  }\n" +
        "  function openStream() {\n" +
        "    if (stream || typeof EventSource === 'undefined') return;\n" +
        "    try {\n" +
        "      stream = new EventSource('/api/lan/stream');\n" +
        "      stream.onmessage = e => { if (active) ingest(e.data); };\n" +
        "      stream.onerror = () => { if (!active && stream) { stream.close(); stream = null; } };\n" +
        "    } catch (e) { stream = null; }\n" +
        "  }\n" +
        "  function closeStream() {\n" +
        "    if (stream) { try { stream.close(); } catch (e) {} stream = null; }\n" +
        "  }\n" +
        "  function fastPost(url, body) {\n" +
        "    fetch(url, {\n" +
        "      method: 'POST',\n" +
        "      cache: 'no-store',\n" +
        "      headers: {'Content-Type': 'text/plain; charset=utf-8'},\n" +
        "      body: body == null ? '' : String(body)\n" +
        "    }).then(r => r && r.body ? r.arrayBuffer() : null).catch(() => {});\n" +
        "  }\n" +
        "  function enqueuePost(url, body, coalesceKey) {\n" +
        "    const payload = body == null ? '' : String(body);\n" +
        "    if (coalesceKey) {\n" +
        "      for (let i = sendQueue.length - 1; i >= 0; i--) {\n" +
        "        if (sendQueue[i].key === coalesceKey) {\n" +
        "          sendQueue[i].url = url;\n" +
        "          sendQueue[i].body = payload;\n" +
        "          flush();\n" +
        "          return;\n" +
        "        }\n" +
        "      }\n" +
        "    }\n" +
        "    if (sendQueue.length >= 64) {\n" +
        "      const drop = sendQueue.findIndex(item => item.key);\n" +
        "      sendQueue.splice(drop >= 0 ? drop : 0, 1);\n" +
        "    }\n" +
        "    sendQueue.push({url, body: payload, key: coalesceKey || ''});\n" +
        "    flush();\n" +
        "  }\n" +
        "  async function flush() {\n" +
        "    if (flushing) return;\n" +
        "    flushing = true;\n" +
        "    while (sendQueue.length) {\n" +
        "      const item = sendQueue.shift();\n" +
        "      try {\n" +
        "        const res = await fetch(item.url, {\n" +
        "          method: 'POST',\n" +
        "          cache: 'no-store',\n" +
        "          headers: {'Content-Type': 'text/plain; charset=utf-8'},\n" +
        "          body: item.body\n" +
        "        });\n" +
        "        if (res && res.body) await res.arrayBuffer().catch(() => {});\n" +
        "      } catch (e) {}\n" +
        "    }\n" +
        "    flushing = false;\n" +
        "  }\n" +
        "  function ask(url, form) {\n" +
        "    return fetch(url, {method: 'POST', cache: 'no-store', body: new URLSearchParams(form || {})}).then(r => {\n" +
        "      if (!r.ok) throw Error(r.status);\n" +
        "      return r.json();\n" +
        "    });\n" +
        "  }\n" +
        "  async function pump() {\n" +
        "    if (polling || !active || (stream && stream.readyState === 1)) return;\n" +
        "    polling = true;\n" +
        "    try {\n" +
        "      const res = await fetch('/api/lan/poll', {cache: 'no-store'});\n" +
        "      if (res.ok) ingest(await res.text());\n" +
        "    } catch (e) {}\n" +
        "    polling = false;\n" +
        "  }\n" +
        "  setInterval(() => { if (active) pump(); }, 25);\n" +
        "  setInterval(() => {\n" +
        "    fetch('/api/ping', {cache: 'no-store'}).then(r => r.arrayBuffer()).catch(() => {});\n" +
        "  }, 2500);\n" +
        "  window.addEventListener('beforeunload', () => {\n" +
        "    closeStream();\n" +
        "    if (navigator.sendBeacon) navigator.sendBeacon('/api/quit', '1');\n" +
        "  });\n" +
        "  window.PolarLAN = {\n" +
        "    host() { active = true; queue.length = 0; sendQueue.length = 0; openStream(); enqueuePost('/api/lan/host', ''); setTimeout(pump, 20); },\n" +
        "    join(ip) { active = true; queue.length = 0; sendQueue.length = 0; openStream(); enqueuePost('/api/lan/join', ip || ''); setTimeout(pump, 20); },\n" +
        "    hostOnline(address, key) { active = true; queue.length = 0; sendQueue.length = 0; openStream(); enqueuePost('/api/online/host', new URLSearchParams({address, secret: key})); setTimeout(pump, 20); },\n" +
        "    joinOnline(address, code) { active = true; queue.length = 0; sendQueue.length = 0; openStream(); enqueuePost('/api/online/join', new URLSearchParams({address, secret: code})); setTimeout(pump, 20); },\n" +
        "    vps: {\n" +
        "      start(form) { return ask('/api/vps/start', form); },\n" +
        "      status() { return ask('/api/vps/status'); },\n" +
        "      answer(yes) { return ask('/api/vps/answer', {yes: yes ? '1' : '0'}); },\n" +
        "      cancel() { return ask('/api/vps/cancel'); },\n" +
        "      check(address, key) { return ask('/api/online/check', {address, secret: key}); }\n" +
        "    },\n" +
        "    close() { active = false; queue.length = 0; sendQueue.length = 0; closeStream(); enqueuePost('/api/lan/close', ''); },\n" +
        "    lock() { enqueuePost('/api/lan/lock', ''); },\n" +
        "    send(to, data) {\n" +
        "      const s = data || '';\n" +
        "      const url = '/api/lan/send?to=' + encodeURIComponent(String(to));\n" +
        "      if (s.length <= 4096) fastPost(url, s);\n" +
        "      else enqueuePost(url, s, 'snap:' + to);\n" +
        "    },\n" +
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
        server.setExecutor(Executors.newFixedThreadPool(12, r -> {
            Thread t = new Thread(r, "PolarPC-HTTP");
            t.setDaemon(true);
            return t;
        }));

        final CopyOnWriteArrayList<OutputStream> sseStreams = new CopyOnWriteArrayList<>();
        final Object ssePushLock = new Object();
        final Runnable pushToStreams = () -> {
            if (sseStreams.isEmpty()) return;
            synchronized (ssePushLock) {
                if (sseStreams.isEmpty()) return;
                String json = lan.poll();
                if ("[]".equals(json)) return;
                byte[] frame = ("data: " + json + "\n\n").getBytes(StandardCharsets.UTF_8);
                for (OutputStream os : sseStreams) {
                    try {
                        os.write(frame);
                        os.flush();
                    } catch (IOException dead) {
                        sseStreams.remove(os);
                        try { os.close(); } catch (IOException ignored) {}
                    }
                }
            }
        };
        lan.setOnEvent(pushToStreams);

        server.createContext("/api/lan/stream", ex -> {
            lastPing.set(System.currentTimeMillis());
            Headers h = ex.getResponseHeaders();
            h.set("Content-Type", "text/event-stream; charset=utf-8");
            h.set("Cache-Control", "no-store");
            h.set("Connection", "keep-alive");
            ex.sendResponseHeaders(200, 0);
            OutputStream os = ex.getResponseBody();
            sseStreams.add(os);
            pushToStreams.run();
            try {
                byte[] ka = ": ka\n\n".getBytes(StandardCharsets.UTF_8);
                while (sseStreams.contains(os)) {
                    Thread.sleep(10000);
                    lastPing.set(System.currentTimeMillis());
                    synchronized (ssePushLock) {
                        os.write(ka);
                        os.flush();
                    }
                }
            } catch (Exception closed) {
                sseStreams.remove(os);
                try { os.close(); } catch (IOException ignored) {}
            }
        });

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

        final VpsDeployer vps = new VpsDeployer();
        action(server, "/api/online/host", form -> {
            lan.hostOnline(form.get("address"), form.getOrDefault("secret", ""));
            return "{}";
        });
        action(server, "/api/online/join", form -> {
            lan.joinOnline(form.get("address"), form.getOrDefault("secret", ""));
            return "{}";
        });
        action(server, "/api/online/check", form -> {
            String problem = LanEngine.checkRelay(form.get("address"), form.get("secret"));
            return "{\"error\":" + VpsDeployer.quote(problem == null ? "" : problem) + "}";
        });
        action(server, "/api/vps/start", form -> { vps.start(form); return vps.status(); });
        action(server, "/api/vps/status", form -> vps.status());
        action(server, "/api/vps/answer", form -> { vps.answer("1".equals(form.get("yes"))); return vps.status(); });
        action(server, "/api/vps/cancel", form -> { vps.cancel(); return vps.status(); });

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

    private interface Action { String run(Map<String, String> form); }

    /** A form endpoint for the game page only. Other sites open in a browser must not reach it. */
    private static void action(HttpServer server, String path, Action work) {
        server.createContext(path, ex -> {
            int port = server.getAddress().getPort();
            String host = ex.getRequestHeaders().getFirst("Host");
            String origin = ex.getRequestHeaders().getFirst("Origin");
            boolean ours = ("127.0.0.1:" + port).equals(host) || ("localhost:" + port).equals(host);
            if (!"POST".equals(ex.getRequestMethod()) || !ours || !("http://" + host).equals(origin)) {
                sendBytes(ex, 403, "text/plain", "Forbidden".getBytes(StandardCharsets.UTF_8));
                return;
            }
            Map<String, String> form = new HashMap<>();
            for (String pair : readBody(ex).split("&")) {
                int eq = pair.indexOf('=');
                if (eq > 0) form.put(URLDecoder.decode(pair.substring(0, eq), "UTF-8"),
                        URLDecoder.decode(pair.substring(eq + 1), "UTF-8"));
            }
            sendBytes(ex, 200, "application/json; charset=utf-8", work.run(form).getBytes(StandardCharsets.UTF_8));
        });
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
                            // The room owner's window runs the battle: keep it alive while covered by a messenger.
                            "--disable-background-timer-throttling",
                            "--disable-renderer-backgrounding",
                            "--disable-backgrounding-occluded-windows",
                            "--disable-features=Translate,IntensiveWakeUpThrottling,CalculateNativeWinOcclusion"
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
        private volatile Runnable onEvent;

        public void setOnEvent(Runnable cb) { this.onEvent = cb; }

        public void host() { begin(true, "", null); }

        public void join(String ip) { begin(false, ip == null ? "" : ip.trim(), null); }

        public void hostOnline(String address, String key) { begin(true, address, key); }

        public void joinOnline(String address, String code) { begin(false, address, code); }

        // A non-null secret selects an internet room.
        private synchronized void begin(boolean host, String address, String secret) {
            close();
            if (control.isShutdown()) return;
            Session room = new Session(host, onEvent);
            active = room;
            control.execute(() -> room.start(address, secret));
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

        /** Internet room through server/relay.py. Both sides only make outgoing connections. */
        private static final class Relay {
            final String host, secret; // The secret is a server key for the owner and a room code for a guest.
            final int port;

            Relay(String address, String secret) throws IOException {
                String value = address == null ? "" : address.trim();
                int colon = value.indexOf(':');
                int number = LAN_PORT;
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

            String address() { return port == LAN_PORT ? host : host + ":" + port; }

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
            return "Сервер недоступен. Проверьте интернет, адрес и TCP-порт " + LAN_PORT + " на VPS.";
        }

        /** Tests the address, port and key from this computer. Returns null when everything works. */
        static String checkRelay(String address, String key) {
            for (int attempt = 0; ; attempt++) {
                try (Socket socket = new Socket()) {
                    Relay relay = new Relay(address, key);
                    Relay.say(socket, "CHECK " + relay.proof(relay.open(socket)));
                    if (!Relay.line(socket).equals("OK")) throw new Refusal("protocol");
                    return null;
                } catch (IOException e) {
                    if (e instanceof Refusal || attempt == 2) return problem(e);
                }
            }
        }

        private static class Session {
            final boolean host;
            final Runnable onEvent;
            final Peer[] peers = new Peer[4];
            final ArrayDeque<Event> events = new ArrayDeque<>();
            final Object seating = new Object();
            volatile Relay relay; // Null in a local network.
            volatile boolean stopped;
            volatile ServerSocket server;
            volatile Socket pending;
            boolean locked;
            Event latest;

            Session(boolean host, Runnable onEvent) { this.host = host; this.onEvent = onEvent; }

            private void notifyReady() {
                Runnable cb = onEvent;
                if (cb != null) {
                    try { cb.run(); } catch (Exception ignored) {}
                }
            }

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
                            notifyReady();
                            return;
                        }
                        server = new ServerSocket();
                        server.setReuseAddress(true);
                        // Bind on wildcard 0.0.0.0 so both Wi-Fi peers and local loopback tests can reach port 34719.
                        server.bind(new InetSocketAddress(LAN_PORT), 6);
                        synchronized (this) {
                            events.add(new Event("host", 0, local.getHostAddress()));
                        }
                        notifyReady();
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
                    notifyReady();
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
                notifyReady();
                return true;
            }

            private void connect(Socket socket, InetAddress target) {
                try {
                    socket.connect(new InetSocketAddress(target, LAN_PORT), 5000);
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
                notifyReady();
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

            void receive(Peer peer, String value) throws IOException {
                synchronized (this) {
                    if (stopped || peers[peer.id] != peer) return;
                    Event event = new Event("data", peer.id, value);
                    if (!host && value.length() > SNAPSHOT) {
                        if (latest != null) events.remove(latest);
                        latest = event;
                    }
                    if (events.size() >= 126) throw new IOException();
                    events.add(event);
                }
                notifyReady();
            }

            void lost(Peer peer) {
                boolean notifyHost = false;
                synchronized (this) {
                    if (stopped || peers[peer.id] != peer) return;
                    peers[peer.id] = null;
                    if (host) { events.add(new Event("left", peer.id, null)); notifyHost = true; }
                }
                if (notifyHost) notifyReady();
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
                notifyReady();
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
                        output.writeInt(bytes.length);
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
