package br.evan.minivision;

import android.content.Context;

import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import dalvik.system.DexFile;

/**
 * Lê os dados do BYD Dolphin Mini pelos "aparelhos" BYDAUTO (só leitura).
 *
 * Descobre as classes ...bydauto...*Device uma vez, abre cada uma com o
 * {@link BydPermissionContext} (que concede as permissões BYDAUTO_* já liberadas pelo
 * motorista) e, a cada leitura, chama só getters sem parâmetro, pelo nome. Nenhum método
 * "set/open/start/stop" é chamado: o app não comanda o carro.
 *
 * Os nomes dos getters vieram do diagnóstico rodado no próprio carro do Evan.
 */
public final class CarReader {

    /** Sentinelas de "não disponível" que a central devolve. */
    private static boolean bad(long v) {
        return v == 65535 || v == -1 || v == 1048575 || v <= -10011 && v >= -2147483648L;
    }

    private final Context ctx;
    private final List<Object> devices = new ArrayList<>();
    /** Cache nome-do-getter -> (device, method) já encontrado. */
    private final Map<String, Object[]> methodCache = new LinkedHashMap<>();
    private boolean ready = false;

    public CarReader(Context base) {
        this.ctx = new BydPermissionContext(base.getApplicationContext());
    }

    /** Descobre e abre os aparelhos. Rode uma vez, fora da thread da tela. */
    public synchronized void init() {
        if (ready) return;
        List<String> classes = new ArrayList<>();
        String[] dirs = {"/system/framework", "/system_ext/framework", "/vendor/framework", "/product/framework"};
        for (String d : dirs) {
            java.io.File[] files = new java.io.File(d).listFiles();
            if (files == null) continue;
            for (java.io.File f : files) {
                if (!f.getName().toLowerCase(Locale.ROOT).endsWith(".jar")) continue;
                try {
                    @SuppressWarnings("deprecation")
                    DexFile dex = new DexFile(f.getAbsolutePath());
                    Enumeration<String> en = dex.entries();
                    while (en.hasMoreElements()) {
                        String cls = en.nextElement();
                        if (cls.contains("bydauto") && cls.endsWith("Device") && !cls.contains("$")) {
                            classes.add(cls);
                        }
                    }
                    dex.close();
                } catch (Throwable ignored) {
                }
            }
        }
        for (String cls : classes) {
            try {
                Class<?> c = Class.forName(cls);
                Method gi = c.getMethod("getInstance", Context.class);
                Object inst = gi.invoke(null, ctx);
                if (inst != null) devices.add(inst);
            } catch (Throwable ignored) {
            }
        }
        ready = true;
    }

    public boolean isReady() {
        return ready && !devices.isEmpty();
    }

    /** O aparelho do ar-condicionado, para a classe AcControl (a única que comanda algo, e só o ar). */
    public synchronized Object acDevice() {
        for (Object dev : devices) {
            String n = dev.getClass().getSimpleName().toLowerCase(Locale.ROOT);
            if (n.contains("acdevice") || n.equals("bydautoacdevice")) return dev;
        }
        return null;
    }

    /** O carro está em P? (marcha 3 = P, confirmado no Dolphin Mini). Sem leitura, responde que não. */
    public boolean inPark() {
        Object rev = call("isInReverseGear");
        if (rev instanceof Boolean && (Boolean) rev) return false;
        Integer g = intOrNull("getCurrentGear");
        Double sp = doubleOrNull("getCurrentSpeed", "getSpeedFromGateway", "getVehicleSpeed");
        return g != null && g == 3 && (sp == null || sp < 1);
    }

    public int deviceCount() {
        return devices.size();
    }

    /** Chama um getter sem parâmetro, pelo nome, no primeiro aparelho que o tiver. */
    private Object call(String getter) {
        Object[] cached = methodCache.get(getter);
        if (cached != null) {
            try {
                return ((Method) cached[1]).invoke(cached[0]);
            } catch (Throwable t) {
                return null;
            }
        }
        for (Object dev : devices) {
            try {
                Method m = dev.getClass().getMethod(getter);
                if (m.getParameterTypes().length != 0) continue;
                if (Modifier.isStatic(m.getModifiers())) continue;
                Object v = m.invoke(dev);
                methodCache.put(getter, new Object[]{dev, m});
                return v;
            } catch (NoSuchMethodException e) {
                // Esse aparelho não tem esse getter: tenta o próximo.
            } catch (Throwable t) {
                // Existe mas falhou agora: guarda assim mesmo para tentar de novo depois.
                try {
                    Method m = dev.getClass().getMethod(getter);
                    methodCache.put(getter, new Object[]{dev, m});
                } catch (Throwable ignored) {
                }
                return null;
            }
        }
        return null;
    }

    private long asLong(String getter) {
        Object v = call(getter);
        if (v instanceof Number) return ((Number) v).longValue();
        if (v instanceof Boolean) return ((Boolean) v) ? 1 : 0;
        return Long.MIN_VALUE;
    }

    private Integer intOrNull(String... getters) {
        for (String g : getters) {
            long v = asLong(g);
            if (v != Long.MIN_VALUE && !bad(v)) return (int) v;
        }
        return null;
    }

    private Double doubleOrNull(String... getters) {
        for (String g : getters) {
            Object v = call(g);
            if (v instanceof Number) {
                double d = ((Number) v).doubleValue();
                if (!bad((long) d)) return d;
            }
        }
        return null;
    }

    /** Lê tudo e devolve um mapa. Chame numa thread de fundo. */
    public synchronized Map<String, Object> readMap() {
        Map<String, Object> m = new LinkedHashMap<>();
        if (!isReady()) {
            m.put("ok", false);
            return m;
        }
        m.put("ok", true);

        // --- Bateria e autonomia ---
        put(m, "soc", intOrNull("getSOCBatteryPercentage", "getSocPercentage", "getBatteryPercentage"));
        put(m, "rangeKm", intOrNull("getElecDrivingRangeValue", "getEnduranceMileage", "getRemainMileage"));

        // --- Velocidade e marcha ---
        Double sp = doubleOrNull("getCurrentSpeed", "getSpeedFromGateway", "getVehicleSpeed");
        put(m, "speed", sp == null ? null : (int) Math.round(sp));
        put(m, "gearRaw", intOrNull("getCurrentGear"));
        Object rev = call("isInReverseGear");
        m.put("reverse", rev instanceof Boolean && (Boolean) rev);

        // --- Temperatura externa ---
        put(m, "outTemp", intOrNull("getOutCarTemperature", "getOutsideTemperature"));

        // --- Carga ---
        // Sinais reais (confirmados no carro do Evan, 15/12): desconectado -> gun=1,
        // chargingState=0, power=0. Conectado+carregando -> gun=3. Então:
        Integer gun = intOrNull("getChargingGunState");
        Integer chState = intOrNull("getChargingState");
        Double pw = doubleOrNull("getChargingPower");
        boolean charging = (chState != null && chState > 0) || (pw != null && pw > 0.1);
        boolean plugged = charging || (gun != null && gun >= 2);
        m.put("plugged", plugged);
        put(m, "gunRaw", gun); put(m, "chStateRaw", chState);
        m.put("charging", charging);
        put(m, "chargeType", intOrNull("getChargingType"));
        put(m, "smartCharge", intOrNull("getSmartChargingState"));
        if (pw != null) m.put("chargePower", Math.round(pw * 10) / 10.0);
        Object rest = call("getChargingRestTime");
        Integer restMin = null;
        if (rest instanceof int[]) {
            int[] a = (int[]) rest;
            if (a.length >= 2 && a[0] >= 0 && a[1] >= 0 && a[0] < 100) restMin = a[0] * 60 + a[1];
        }
        put(m, "chargeRestMin", restMin);

        // --- Portas (trava) e cinto ---
        put(m, "lockFL", intOrNull("getLFDoorLockState"));
        put(m, "lockFR", intOrNull("getRFDoorLockState"));
        put(m, "lockRL", intOrNull("getLRDoorLockState"));
        put(m, "lockRR", intOrNull("getRRDoorLockState"));
        put(m, "beltDriver", intOrNull("getSafetyBeltMsrState", "getSafetyBeltReminder"));
        // cinto do motorista, pela leitura direta do banco (1 = afivelado). Quando existe, vale mais que o lembrete acima.
        Integer beltRaw = intArg("getSafetyBeltStatus", 1);
        if (beltRaw != null) { put(m, "beltRaw", beltRaw); put(m, "beltDriver", (beltRaw & 0xFFFF) == 1 ? 0 : 1); }
        // Porta aberta (para o desenho 3D abrir a porta). Leitura experimental: nomes e áreas a confirmar no carro.
        put(m, "doorFL", doorOpen(1, "getLFDoorState", "getLeftFrontDoorState"));
        put(m, "doorFR", doorOpen(2, "getRFDoorState", "getRightFrontDoorState"));
        put(m, "doorRL", doorOpen(3, "getLRDoorState", "getLeftRearDoorState"));
        put(m, "doorRR", doorOpen(4, "getRRDoorState", "getRightRearDoorState"));

        // --- Luzes ---
        put(m, "odo", intOrNull("getTotalMileageValue"));
        // Seta. O vídeo do Evan (20/12) mostra a direita chegando firme como 3 pelo getTurnLightState; a esquerda não chegava
        // como 2. Então: 3 = direita e 2 = esquerda continuam valendo; quando esse valor não disser nada, vale a fase do pisca
        // (getTurnLightFlashState: 2 e 3 = esquerda, 4 e 5 = direita, 6 e 7 = pisca-alerta). Os dois valores crus vão ao Relatório.
        Integer turnState = intOrNull("getTurnLightState"), turnFlash = intOrNull("getTurnLightFlashState");
        if (turnState != null) put(m, "turnRaw", turnState);
        if (turnFlash != null) put(m, "turnFlash", turnFlash);
        int ts = turnState == null ? 0 : turnState, tf = turnFlash == null ? 0 : turnFlash, side = 0;
        boolean hazard = tf == 6 || tf == 7;
        if (!hazard) {
            if (ts == 3) side = 3;
            else if (ts == 2) side = 2;
            else if (tf == 4 || tf == 5) side = 3;
            else if (tf == 2 || tf == 3) side = 2;
            else if (ts == 1 && turnFlash == null) side = 2;   // sem a fase do pisca: 1 só pode ser o lado que faltava
        }
        if (turnState != null || turnFlash != null) { put(m, "turnLight", side); m.put("hazard", hazard); }
        // sensores de estacionamento: um nível por sensor (0 livre, 2 longe, 3 médio, 4 perto), na ordem do carro
        try {
            Object rd = call("getAllRadarProbeStates");
            if (rd instanceof int[]) {
                StringBuilder sb = new StringBuilder();
                for (int v : (int[]) rd) { if (sb.length() > 0) sb.append(','); sb.append(v); }
                m.put("radar", sb.toString());
            }
        } catch (Throwable ignored) {
        }
        put(m, "dayLight", intOrNull("getDayTimeLightState", "getDayRunningLightState"));
        put(m, "reversingLight", intOrNull("getReversingLightState"));

        // --- Limpador (para o aviso de pista molhada) ---
        put(m, "wiper", intOrNull("getWiperState", "getFrontWiperState", "getWiperSpeed", "getWiperLevel"));

        // --- Ar-condicionado ---
        put(m, "acOn", intOrNull("getAcStartState", "getAcOnlineState"));
        put(m, "fan", intOrNull("getAcWindLevel"));
        // Temperatura ajustada do motorista: getTemprature(1). (A da cabine a BYD não abre.)
        Integer acSet = tempZone(1);
        put(m, "acSet", acSet);
        // Temperatura externa: reforço pela zona 4 se o getter direto não veio.
        if (!m.containsKey("outTemp")) put(m, "outTemp", tempZone(4));

        // --- Pneus (0 = sistema ok) + pressão de cada roda ---
        put(m, "tyre", intOrNull("getTyreSystemState"));
        // tenta array de uma vez
        Object tp = call("getTyrePressures");
        if (tp == null) tp = call("getTyrePressure");
        if (tp instanceof int[]) {
            int[] a = (int[]) tp;
            String[] keys = {"pFL", "pFR", "pRL", "pRR"};
            for (int i = 0; i < 4 && i < a.length; i++) if (plausiblePress(a[i])) m.put(keys[i], a[i]);
        } else {
            // senão, tenta uma roda por vez
            String[] keys = {"pFL", "pFR", "pRL", "pRR"};
            for (int i = 0; i < 4; i++) {
                Integer v = tyrePress(i);
                if (v != null) m.put(keys[i], v);
            }
        }

        // --- Direção (ângulo do volante), para o carro inclinar na faixa ---
        put(m, "steer", intOrNull("getSteeringAngle", "getSteeringWheelAngle",
                "getRudderAngle", "getSteerAngle", "getWheelAngle"));

        return m;
    }

    /** 1 = aberta, 0 = fechada, null = o carro não informa. Tenta o getter direto e depois getDoorState(área). */
    /** Chama um getter que recebe um número (ex.: qual banco), no primeiro aparelho que o tiver. */
    private Integer intArg(String getter, int arg) {
        for (Object dev : devices) {
            try {
                Method me = dev.getClass().getMethod(getter, int.class);
                Object r = me.invoke(dev, arg);
                if (r instanceof Number) return ((Number) r).intValue();
            } catch (NoSuchMethodException e) {
                // este aparelho não tem: tenta o próximo
            } catch (Throwable t) {
                return null;
            }
        }
        return null;
    }

    private Integer doorOpen(int area, String... direct) {
        Integer v = intOrNull(direct);
        if (v == null) {
            for (Object dev : devices) {
                try {
                    Method me = dev.getClass().getMethod("getDoorState", int.class);
                    Object r = me.invoke(dev, area);
                    if (r instanceof Number) { v = ((Number) r).intValue(); break; }
                } catch (NoSuchMethodException e) {
                    // este aparelho não tem: tenta o próximo
                } catch (Throwable t) {
                    return null;
                }
            }
        }
        if (v == null || v < 0 || v > 2) return null;
        return v == 1 ? 1 : 0;
    }

    private static boolean plausiblePress(int v) {
        return (v >= 100 && v <= 500) || (v >= 1 && v <= 5);   // kPa ou bar
    }

    /** Pressão de uma roda, pelo getter de 1 parâmetro (kPa ou bar). */
    private Integer tyrePress(int wheel) {
        // nome usado nas centrais BYD: getTyrePressureValue(roda), com as rodas contadas de 1 a 4, em kPa
        for (Object dev : devices) {
            try {
                Method m = dev.getClass().getMethod("getTyrePressureValue", int.class);
                Object v = m.invoke(dev, wheel + 1);
                if (v instanceof Number) { int t = ((Number) v).intValue(); if (t >= 100 && t <= 500) return t; }
            } catch (NoSuchMethodException e) {
                // este aparelho não tem: tenta o próximo
            } catch (Throwable t) {
                break;
            }
        }
        String[] names = {"getTyrePressure", "getTirePressure", "getTyrePress"};
        for (Object dev : devices) {
            for (String nm : names) {
                try {
                    Method m = dev.getClass().getMethod(nm, int.class);
                    Object v = m.invoke(dev, wheel);
                    if (v instanceof Number) {
                        int t = ((Number) v).intValue();
                        return plausiblePress(t) ? t : null;
                    }
                } catch (NoSuchMethodException e) {
                    // tenta o próximo nome/aparelho
                } catch (Throwable t) {
                    return null;
                }
            }
        }
        return null;
    }

    /** Chama getTemprature(zona) no aparelho que tiver esse método de 1 parâmetro int. */
    private Integer tempZone(int zone) {
        for (Object dev : devices) {
            try {
                Method m = dev.getClass().getMethod("getTemprature", int.class);
                Object v = m.invoke(dev, zone);
                if (v instanceof Number) {
                    long t = ((Number) v).longValue();
                    if (!bad(t) && t > -60 && t < 90) return (int) t;
                }
                return null;
            } catch (NoSuchMethodException e) {
                // tenta o próximo aparelho
            } catch (Throwable t) {
                return null;
            }
        }
        return null;
    }

    private static void put(Map<String, Object> m, String k, Integer v) {
        if (v != null) m.put(k, v);
    }

    /** JSON a partir do mapa, para injetar no WebView. */
    public static String toJson(Map<String, Object> m) {
        StringBuilder sb = new StringBuilder("{");
        boolean first = true;
        for (Map.Entry<String, Object> e : m.entrySet()) {
            if (!first) sb.append(',');
            first = false;
            sb.append('"').append(e.getKey()).append("\":");
            Object v = e.getValue();
            if (v instanceof Boolean) sb.append(((Boolean) v) ? "true" : "false");
            else if (v instanceof Number) sb.append(v.toString());
            else sb.append('"').append(String.valueOf(v)).append('"');
        }
        return sb.append('}').toString();
    }

    /** Lê e já devolve em JSON. */
    public synchronized String readJson() {
        return toJson(readMap());
    }

}
