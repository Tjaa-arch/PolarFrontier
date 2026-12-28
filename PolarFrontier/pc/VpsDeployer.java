import com.jcraft.jsch.ChannelExec;
import com.jcraft.jsch.JSch;
import com.jcraft.jsch.JSchException;
import com.jcraft.jsch.KeyPair;
import com.jcraft.jsch.Session;
import com.jcraft.jsch.UIKeyboardInteractive;
import com.jcraft.jsch.UserInfo;

import java.io.BufferedReader;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Installs the internet relay (server/relay.py) on a rented Linux server over SSH.
 * Credentials stay in memory for the duration of one job. They are never logged or saved.
 */
final class VpsDeployer {
    private static final Pattern FINGERPRINT = Pattern.compile("SHA256:[A-Za-z0-9+/=]+");
    private static final Pattern RESULT = Pattern.compile("RESULT (\\d{1,5}) ([0-9a-f]{32})");
    private static final int CONFIRM_SECONDS = 100; // sshd drops an unauthenticated client after 120 s.

    /** One run. The page polls its state. */
    private static final class Job {
        final List<String> log = new ArrayList<>();
        final CompletableFuture<Boolean> answer = new CompletableFuture<>();
        String state = "running"; // running, confirm, done, closed, error
        String message = "", fingerprint = "", address = "", key = "";
        boolean changed;
        volatile boolean cancelled;
        volatile Session ssh;

        synchronized void step(String text) { log.add(text); }

        synchronized void finish(String state, String message) {
            this.state = state;
            this.message = message;
        }

        synchronized String json() {
            StringBuilder out = new StringBuilder("{\"state\":").append(quote(state));
            out.append(",\"message\":").append(quote(message));
            out.append(",\"fingerprint\":").append(quote(fingerprint));
            out.append(",\"changed\":").append(changed);
            out.append(",\"address\":").append(quote(address));
            out.append(",\"key\":").append(quote(key)).append(",\"log\":[");
            for (int i = 0; i < log.size(); i++) out.append(i == 0 ? "" : ",").append(quote(log.get(i)));
            return out.append("]}").toString();
        }
    }

    private static final class Failure extends Exception {
        Failure(String message) { super(message); }
    }

    private Job job;

    synchronized String status() {
        return job == null ? "{\"state\":\"idle\"}" : job.json();
    }

    synchronized void answer(boolean yes) {
        if (job != null) job.answer.complete(yes);
    }

    synchronized void cancel() {
        Job old = job;
        job = null;
        if (old == null) return;
        old.cancelled = true;
        old.answer.complete(false);
        Session ssh = old.ssh;
        if (ssh != null) new Thread(ssh::disconnect, "PolarVPS-Cancel").start();
    }

    synchronized void start(Map<String, String> form) {
        cancel();
        Job next = new Job();
        job = next;
        Thread thread = new Thread(() -> run(next, form), "PolarVPS");
        thread.setDaemon(true);
        thread.start();
    }

    private static void run(Job job, Map<String, String> form) {
        String host = form.getOrDefault("host", "").trim();
        try {
            deploy(job, host, form);
        } catch (Failure e) {
            job.finish("error", e.getMessage());
        } catch (JSchException e) {
            job.finish("error", explain(e, form.containsKey("privateKey")));
        } catch (LinkageError e) {
            job.finish("error", "Нет библиотеки SSH. Рядом с игрой должна лежать папка PolarFrontier/pc/lib.");
        } catch (IOException | RuntimeException e) {
            job.finish("error", "Соединение с VPS прервалось. Повторите попытку.");
        } finally {
            Session ssh = job.ssh;
            if (ssh != null) ssh.disconnect();
        }
    }

    private static void deploy(Job job, String host, Map<String, String> form)
            throws Failure, JSchException, IOException {
        String user = form.getOrDefault("user", "").trim();
        String password = form.getOrDefault("password", "");
        String privateKey = form.get("privateKey");
        if (!host.matches("[A-Za-z0-9.-]{1,253}")) throw new Failure("Проверьте IP-адрес VPS.");
        if (!user.matches("[A-Za-z0-9._-]{1,64}")) throw new Failure("Проверьте логин.");
        int port;
        try { port = Integer.parseInt(form.getOrDefault("port", "22").trim()); }
        catch (NumberFormatException e) { port = 0; }
        if (port < 1 || port > 65535) throw new Failure("Проверьте порт SSH. Обычно это 22.");

        JSch jsch = new JSch();
        String sudoPassword;
        if (privateKey != null) {
            addKey(jsch, privateKey, form.getOrDefault("passphrase", ""));
            sudoPassword = form.getOrDefault("sudo", "");
        } else {
            if (password.isEmpty()) throw new Failure("Введите пароль.");
            sudoPassword = password;
        }
        jsch.setKnownHosts(knownHosts().toString());

        job.step("Подключаюсь к " + host + " по SSH");
        Session ssh = jsch.getSession(user, host, port);
        job.ssh = ssh;
        ssh.setConfig("StrictHostKeyChecking", "ask");
        ssh.setConfig("PreferredAuthentications", privateKey != null ? "publickey" : "password,keyboard-interactive");
        ssh.setConfig("MaxAuthTries", "3");
        ssh.setServerAliveInterval(15000);
        if (privateKey == null) ssh.setPassword(password);
        ssh.setUserInfo(new Dialog(job, password));
        if (job.cancelled) return;
        ssh.connect(20000);

        job.step("Вход выполнен, проверяю систему");
        String probe = exec(ssh, "id -u; . /etc/os-release && echo \"$PRETTY_NAME\"; uname -s", null, null);
        if (!probe.contains("Linux")) throw new Failure("Нужен сервер с Linux: Ubuntu 24.04, 22.04 или Debian 12.");
        String[] lines = probe.split("\n");
        boolean root = lines[0].trim().equals("0");
        if (lines.length > 2) job.step("Система: " + lines[1].trim());

        String dir = exec(ssh, "umask 077; d=$(mktemp -d /tmp/polar.XXXXXXXX) && cat > \"$d/relay.py\" && echo \"$d\"",
                resource("relay.py"), null).trim();
        if (!dir.matches("/tmp/polar\\.[A-Za-z0-9]+")) throw new Failure("Не удалось скопировать файлы на VPS.");
        String output;
        try {
            exec(ssh, "cat > " + dir + "/install.sh", resource("install.sh"), null);
            String command = "bash " + dir + "/install.sh";
            byte[] input = null;
            if (!root) {
                // The password travels in the encrypted channel's stdin, not in the process list.
                command = "sudo -S -p '' " + command;
                input = (sudoPassword + "\n").getBytes(StandardCharsets.UTF_8);
            }
            output = exec(ssh, command, input, job);
        } finally {
            try { exec(ssh, "rm -rf -- " + dir, null, null); } catch (Exception ignored) {}
        }
        Matcher result = RESULT.matcher(output);
        if (!result.find()) throw new Failure("Установка завершилась без результата. Повторите попытку.");

        int gamePort = Integer.parseInt(result.group(1));
        synchronized (job) {
            job.address = gamePort == PolarFrontierPC.LAN_PORT ? host : host + ":" + gamePort;
            job.key = result.group(2);
        }
        job.step("Проверяю доступ из интернета");
        String problem = PolarFrontierPC.LanEngine.checkRelay(job.address, job.key);
        if (problem == null) job.finish("done", "Сервер готов. Можно создавать комнату.");
        else job.finish("closed", "Сервер установлен, но TCP-порт " + gamePort + " закрыт снаружи. "
                + "Откройте его в панели хостера: раздел «Файрвол» или «Группы безопасности», "
                + "входящий TCP " + gamePort + " для всех адресов (0.0.0.0/0). Затем нажмите «Проверить связь».");
    }

    private static void addKey(JSch jsch, String text, String passphrase) throws Failure, JSchException {
        byte[] secret = (text.replace("\r\n", "\n").trim() + "\n").getBytes(StandardCharsets.UTF_8);
        if (text.trim().startsWith("ssh-") || text.trim().startsWith("ecdsa-"))
            throw new Failure("Это открытый ключ (.pub). Нужен закрытый — файл с тем же именем без .pub.");
        byte[] phrase = passphrase.isEmpty() ? null : passphrase.getBytes(StandardCharsets.UTF_8);
        KeyPair pair;
        try { pair = KeyPair.load(jsch, secret, null); }
        catch (JSchException e) {
            throw new Failure("Не удалось прочитать закрытый ключ. Подойдёт файл OpenSSH (id_ed25519, id_rsa) или .ppk.");
        }
        try {
            if (pair.isEncrypted() && phrase == null) throw new Failure("Ключ защищён. Введите пароль от ключа.");
            if (pair.isEncrypted() && !pair.decrypt(phrase)) throw new Failure("Пароль от ключа не подходит.");
        } finally { pair.dispose(); }
        jsch.addIdentity("game", secret, null, phrase);
    }

    private static Path knownHosts() throws IOException {
        String base = System.getenv("LOCALAPPDATA");
        Path dir = base != null ? Paths.get(base, "PolarFrontierPC")
                : Paths.get(System.getProperty("user.home"), ".polarfrontier");
        Files.createDirectories(dir);
        Path file = dir.resolve("known_hosts");
        if (!Files.exists(file)) Files.createFile(file);
        return file;
    }

    private static byte[] resource(String name) throws Failure, IOException {
        try (InputStream in = VpsDeployer.class.getResourceAsStream("/server/" + name)) {
            if (in == null) throw new Failure("В сборке нет файла " + name + ". Пересоберите ПК-версию через build_pc.ps1.");
            // A Windows checkout may contain CRLF, which bash rejects.
            return new String(in.readAllBytes(), StandardCharsets.UTF_8).replace("\r\n", "\n")
                    .getBytes(StandardCharsets.UTF_8);
        }
    }

    private static String exec(Session ssh, String command, byte[] input, Job progress)
            throws Failure, JSchException, IOException {
        ChannelExec channel = (ChannelExec) ssh.openChannel("exec");
        ByteArrayOutputStream errors = new ByteArrayOutputStream();
        StringBuilder output = new StringBuilder();
        String failure = null;
        try {
            channel.setCommand(command);
            channel.setInputStream(new ByteArrayInputStream(input == null ? new byte[0] : input));
            channel.setErrStream(errors);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(channel.getInputStream(), StandardCharsets.UTF_8));
            channel.connect(20000);
            String line;
            while ((line = reader.readLine()) != null) {
                output.append(line).append('\n');
                if (line.startsWith("FAIL ")) failure = line.substring(5);
                else if (progress != null && line.startsWith("STEP ")) progress.step(line.substring(5));
            }
            for (int i = 0; i < 100 && !channel.isClosed(); i++) Thread.sleep(50);
        } catch (InterruptedException e) {
            throw new IOException(e);
        } finally {
            channel.disconnect();
        }
        if (failure != null) throw new Failure(failure);
        if (channel.getExitStatus() != 0) {
            String detail = errors.toString("UTF-8").trim();
            String lower = (detail + " " + output).toLowerCase(Locale.ROOT);
            if (lower.contains("password change required") || lower.contains("password has expired"))
                throw new Failure("Хостер требует сменить временный пароль. Один раз войдите на VPS через консоль "
                        + "хостера, задайте новый пароль и введите его здесь.");
            if (lower.contains("incorrect password") || lower.contains("no password was provided")
                    || lower.contains("try again"))
                throw new Failure("Пароль sudo не подошёл. Введите пароль пользователя или войдите как root.");
            if (lower.contains("not in the sudoers") || lower.contains("sudo: not found")
                    || lower.contains("sudo: command not found"))
                throw new Failure("У пользователя нет прав sudo. Войдите как root.");
            if (detail.length() > 300) detail = detail.substring(detail.length() - 300);
            throw new Failure("Команда на VPS завершилась с ошибкой. " + detail);
        }
        return output.toString();
    }

    private static String explain(JSchException e, boolean key) {
        String text = String.valueOf(e.getMessage()).toLowerCase(Locale.ROOT);
        if (text.contains("auth"))
            return key ? "VPS не принял ключ. Проверьте логин и добавлен ли открытый ключ на сервер."
                       : "VPS не принял логин или пароль. Если вход по паролю отключён, используйте ключ.";
        if (text.contains("reject") || text.contains("hostkey"))
            return "Отпечаток сервера не подтверждён. Вход не выполнялся, пароль не отправлялся.";
        if (text.contains("unknownhost")) return "Адрес VPS не найден. Проверьте IP.";
        if (text.contains("timeout") || text.contains("timed out") || text.contains("refused")
                || text.contains("connect"))
            return "VPS не отвечает по SSH. Проверьте IP, порт SSH и запущен ли сервер.";
        return "Ошибка SSH: " + e.getMessage();
    }

    static String quote(String value) {
        StringBuilder out = new StringBuilder("\"");
        for (int i = 0; i < value.length(); i++) {
            char ch = value.charAt(i);
            if (ch == '"' || ch == '\\') out.append('\\').append(ch);
            else if (ch < 32) out.append(String.format("\\u%04x", (int) ch));
            else out.append(ch);
        }
        return out.append('"').toString();
    }

    /** Asks the player to confirm an unknown server and answers password prompts. */
    private static final class Dialog implements UserInfo, UIKeyboardInteractive {
        private final Job job;
        private final String password;

        Dialog(Job job, String password) { this.job = job; this.password = password; }

        @Override public boolean promptYesNo(String text) {
            Matcher found = FINGERPRINT.matcher(text);
            // JSch also asks before creating files. Only a host key question carries a fingerprint.
            if (!found.find()) return false;
            synchronized (job) {
                job.fingerprint = found.group();
                job.changed = text.contains("CHANGED");
                job.state = "confirm";
            }
            boolean yes;
            try { yes = job.answer.get(CONFIRM_SECONDS, TimeUnit.SECONDS); }
            catch (Exception timeout) { yes = false; }
            synchronized (job) { job.state = "running"; }
            return yes;
        }

        @Override public String[] promptKeyboardInteractive(String destination, String name, String instruction,
                                                            String[] prompt, boolean[] echo) {
            // A single hidden prompt is the login password. Anything else, such as 2FA, needs a human.
            return prompt.length == 0 ? new String[0]
                    : prompt.length == 1 && !echo[0] && !password.isEmpty() ? new String[] {password} : null;
        }

        @Override public String getPassphrase() { return null; }
        @Override public String getPassword() { return password; }
        @Override public boolean promptPassword(String message) { return false; }
        @Override public boolean promptPassphrase(String message) { return false; }
        @Override public void showMessage(String message) {}
    }
}
