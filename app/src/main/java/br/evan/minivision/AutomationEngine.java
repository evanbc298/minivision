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
    private boolean armedBelt, armedDoor, armedWet, armedSpeed;
    private int lastBatteryStep = 100;   // último degrau de bateria avisado
    private boolean wasHome = false;     // estava dentro do raio de casa
    private boolean homeDone = false;    // já tratou esta chegada em casa
    private boolean armedTyre, armedHeadlights;
    private boolean wasDriving = false, rearOpenedThisDrive = false, fatigueFired = false;
    private long driveAccumMs = 0, lastTickMs = 0, parkedSinceMs = 0;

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

        // --- Acima da velocidade escolhida ---
        if (on("warnSpeed", false)) {
            int limit = intPref("speedLimit", 110);
            boolean over = speed > limit;
            if (over && !armedSpeed) {
                out.add(new Alert("Acima de " + limit + " km/h",
                        "Você está acima de " + limit + " quilômetros por hora", "warn"));
                armedSpeed = true;
            } else if (speed < limit - 5) {
                armedSpeed = false;
            }
        }

        // --- Pressão de pneu baixa ---
        if (on("warnLowTyre", true)) {
            int lowKpa = intPref("tyreLowKpa", 200);   // ~2.0 bar
            int worst = 999;
            String[] pk = {"pFL", "pFR", "pRL", "pRR"};
            for (String k : pk) {
                Object v = d.get(k);
                if (v instanceof Number) {
                    int p = ((Number) v).intValue();
                    int kpa = p > 50 ? p : p * 100;   // bar -> kPa
                    if (kpa < worst) worst = kpa;
                }
            }
            boolean low = worst < lowKpa;
            if (low && !armedTyre) {
                out.add(new Alert("Pressão de pneu baixa", "Atenção, pressão de pneu baixa", "warn"));
                armedTyre = true;
            } else if (worst >= lowKpa + 10) {
                armedTyre = false;
            }
        }

        // --- Faróis apagados à noite ---
        if (on("warnHeadlights", true)) {
            boolean lightsOff = d.get("dayLight") instanceof Number && i(d, "dayLight", 1) == 0;
            boolean bad = isNight() && speed > 10 && lightsOff;
            if (bad && !armedHeadlights) {
                out.add(new Alert("Acenda os faróis", "Está escuro. Acenda os faróis.", "warn"));
                armedHeadlights = true;
            } else if (!lightsOff || !isNight()) {
                armedHeadlights = false;
            }
        }

        // --- Confira o banco de trás + fadiga (dependem do fim da viagem) ---
        evaluateTrip(d, speed, out);

        // --- Chegada em casa e lembrete de carregar ---
        evaluateHome(d, out);

        return out;
    }

    private static boolean isNight() {
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        return h < 6 || h >= 19;
    }

    private void evaluateTrip(Map<String, Object> d, int speed, List<Alert> out) {
        long now = System.currentTimeMillis();
        boolean driving = speed > 5;

        // porta de trás aberta durante a viagem
        if (!driving && (doorIsOpen(d, "doorRL") || doorIsOpen(d, "doorRR"))) rearOpenedThisDrive = true;   // porta de trás aberta antes de sair: alguém ou algo foi no banco de trás

        // acumula tempo dirigindo (para a fadiga)
        if (driving) {
            if (lastTickMs > 0) driveAccumMs += Math.min(now - lastTickMs, 5000);
            parkedSinceMs = 0;
        } else {
            if (parkedSinceMs == 0) parkedSinceMs = now;
            if (now - parkedSinceMs > 300000) {   // parado 5 min: zera a viagem
                driveAccumMs = 0;
                fatigueFired = false;
            }
        }
        lastTickMs = now;

        // fadiga
        if (on("warnFatigue", false) && !fatigueFired) {
            long limit = (long) intPref("fatigueMin", 120) * 60000L;
            if (driveAccumMs >= limit) {
                out.add(new Alert("Hora de uma pausa", "Você está dirigindo há um bom tempo. Que tal uma pausa?", "info"));
                fatigueFired = true;
            }
        }

        // confira o banco de trás ao estacionar depois de uma viagem
        boolean parkedNow = speed <= 2 && !b(d, "reverse");
        if (wasDriving && parkedNow && rearOpenedThisDrive) {
            if (on("remindRearSeat", true)) {
                out.add(new Alert("Confira o banco de trás", "Não esqueça de conferir o banco de trás", "info"));
            }
            rearOpenedThisDrive = false;
        }
        if (driving) wasDriving = true;
        else if (parkedNow) wasDriving = false;
    }

    private static boolean doorIsOpen(Map<String, Object> d, String k) {
        Object v = d.get(k);
        return v instanceof Number && ((Number) v).intValue() == 1;
    }

    private void evaluateHome(Map<String, Object> d, List<Alert> out) {
        if (!(d.get("lat") instanceof Number) || !(d.get("lon") instanceof Number)) return;
        int hLatI = prefs.getInt("homeLat", 0), hLonI = prefs.getInt("homeLon", 0);
        if (hLatI == 0 && hLonI == 0) return;   // casa não definida

        double lat = ((Number) d.get("lat")).doubleValue();
        double lon = ((Number) d.get("lon")).doubleValue();
        double hLat = hLatI / 1e6, hLon = hLonI / 1e6;
        int radius = intPref("homeRadius", 120);
        double dist = distanceMeters(lat, lon, hLat, hLon);
        boolean home = dist <= radius;

        // Saiu de casa: rearma para a próxima chegada.
        if (!home && dist > radius + 60) {
            wasHome = false;
            homeDone = false;
        }

        int speed = i(d, "speed", 0);
        boolean parked = speed <= 3 && !b(d, "reverse");

        // Chegou agora (entrou no raio e parou) e ainda não tratou.
        if (home && parked && !homeDone) {
            homeDone = true;
            wasHome = true;
            if (on("homeArrive", true)) {
                out.add(new Alert("Bem-vindo em casa", "Bem-vindo em casa, Evan", "info"));
            }
            if (on("remindCharge", true) && !b(d, "plugged") && d.get("soc") instanceof Number) {
                int soc = i(d, "soc", 100);
                if (soc <= intPref("chargeRemindBelow", 40)) {
                    out.add(new Alert("Lembre de carregar (" + soc + "%)",
                            "Bateria em " + soc + " por cento. Lembre de colocar na tomada.", "warn"));
                }
            }
        }
    }

    /** Distância aproximada em metros entre dois pontos (Haversine). */
    private static double distanceMeters(double lat1, double lon1, double lat2, double lon2) {
        double R = 6371000;
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    private static int openDoors(Map<String, Object> d) {
        int n = 0;
        // porta aberta de verdade (sensor da porta, 1 = aberta). Antes isto olhava a trava, com o valor errado, e nunca disparava.
        String[] keys = {"doorFL", "doorFR", "doorRL", "doorRR"};
        for (String k : keys) {
            Object v = d.get(k);
            if (v instanceof Number && ((Number) v).intValue() == 1) n++;
        }
        return n;
    }
}
