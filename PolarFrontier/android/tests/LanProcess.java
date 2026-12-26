package ru.polarfrontier.rts;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

// Test-only process. No production classes are replaced.
public final class LanProcess {
    public static void main(String[] args) throws Exception {
        PolarLAN lan = new PolarLAN();
        try (BufferedReader input = new BufferedReader(
                new InputStreamReader(System.in, StandardCharsets.UTF_8))) {
            String line;
            while ((line = input.readLine()) != null) {
                String[] arg = line.split(" ", 3);
                switch (arg[0]) {
                    case "host": lan.host(); break;
                    case "join": lan.join(arg[1]); break;
                    case "lock": lan.lock(); break;
                    case "close": lan.close(); break;
                    case "poll": System.out.println(lan.poll()); continue;
                    case "send":
                        lan.send(Integer.parseInt(arg[1]),
                            new String(Base64.getDecoder().decode(arg[2]), StandardCharsets.UTF_8));
                        break;
                    default: throw new IllegalArgumentException(arg[0]);
                }
                System.out.println("[]");
            }
        } finally {
            lan.destroy();
        }
    }
}
