package br.evan.minivision;

import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Copiloto do MINI VISION: avalia os dados do carro (só leitura) e devolve avisos para
 * falar e mostrar na tela. Não envia nenhum comando ao carro.
 *
 * Cada regra tem trava: fala uma vez quando a condição começa e só repete depois que ela
 * some e volta. As preferências ligam/desligam cada aviso e ajustam os limites.
 */
public final class AutomationEngine {

    /** Um aviso gerado por uma regra. */
    public static final class Alert {
        public final String text;   // texto na tela
        public final String speak;  // texto falado (pode ser igual)
        public final String level;  // "info" | "warn" | "bad"

        Alert(String text, String speak, String level) {
            this.text = text;
            this.speak = speak;
            this.level = level;
        }
    }

    private final SharedPreferences prefs;

    // Travas por regra (true = já avisou, aguardando a condição sumir).
    private boolean armedBelt, armedDoor, armedWet;
    private int lastBatteryStep = 100;   // último degrau de bateria avisado

    public AutomationEngine(SharedPreferences prefs) {
        this.prefs = prefs;
    }

    private boolean on(String key, boolean def) {
        return prefs.getBoolean(key, def);
    }

    private int intPref(String key, int def) {
        return prefs.getInt(key, def);
    }

    private static int i(Map<String, Object> m, String k, int def) {
        Object v = m.get(k);
        return v instanceof Number ? ((Number) v).intValue() : def;
    }

    private static boolean b(Map<String, Object> m, String k) {
        Object v = m.get(k);
        return v instanceof Boolean && (Boolean) v;
    }

    /** Avalia os dados e devolve os avisos deste instante (geralmente vazio). */
    public List<Alert> evaluate(Map<String, Object> d) {
        List<Alert> out = new ArrayList<>();
        if (!(d.get("ok") instanceof Boolean) || !(Boolean) d.get("ok")) return out;

        int speed = i(d, "speed", 0);
        boolean plugged = b(d, "plugged");
        boolean reverse = b(d, "reverse");
        boolean moving = speed > 3 || reverse;

        // --- Cinto solto andando ---
        if (on("warnBelt", true)) {
            int belt = i(d, "beltDriver", 0);
            boolean loose = belt != 0 && speed > 5;
            if (loose && !armedBelt) {
                out.add(new Alert("Cinto solto", "Coloque o cinto de segurança", "bad"));
                armedBelt = true;
            } else if (!loose) {
                armedBelt = false;
            }
        }

        // --- Porta aberta andando ou engatado ---
        if (on("warnDoor", true)) {
            int open = openDoors(d);
            boolean bad = open > 0 && (moving || !plugged);
            if (bad && !armedDoor) {
                String t = open > 1 ? "Portas abertas" : "Porta aberta";
                out.add(new Alert(t, t, "warn"));
                armedDoor = true;
            } else if (open == 0) {
                armedDoor = false;
            }
        }

        // --- Bateria baixa (avisa ao cruzar 30%, 15% e 10%) ---
        if (on("warnBattery", true) && d.get("soc") instanceof Number) {
            int soc = i(d, "soc", 100);
            int step = soc <= 10 ? 10 : (soc <= 15 ? 15 : (soc <= intPref("batteryLow", 30) ? 30 : 100));
            if (step < 100 && step < lastBatteryStep) {
                String lvl = step <= 15 ? "bad" : "warn";
                out.add(new Alert("Bateria em " + soc + "%",
                        "Atenção, bateria em " + soc + " por cento", lvl));
            }
            lastBatteryStep = step;
            // Religa quando recarrega acima de 35%.
            if (soc > intPref("batteryLow", 30) + 5) lastBatteryStep = 100;
        }

        // --- Pista molhada (limpador ligado em velocidade) ---
        if (on("warnWetRoad", true)) {
            int wiper = i(d, "wiper", 0);
            int wetSpeed = intPref("wetSpeed", 60);
            boolean wet = wiper > 0 && speed >= wetSpeed;
            if (wet && !armedWet) {
                out.add(new Alert("Pista molhada", "Pista molhada, reduza a velocidade", "warn"));
                armedWet = true;
            } else if (wiper == 0 || speed < wetSpeed - 10) {
                armedWet = false;
            }
        }

        return out;
    }

    private static int openDoors(Map<String, Object> d) {
        int n = 0;
        String[] keys = {"lockFL", "lockFR", "lockRL", "lockRR"};
        for (String k : keys) {
            Object v = d.get(k);
            if (v instanceof Number && ((Number) v).intValue() == 0) n++;
        }
        return n;
    }
}
