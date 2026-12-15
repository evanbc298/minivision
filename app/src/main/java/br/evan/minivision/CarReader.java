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

    /** Lê tudo e devolve um JSON. Chame numa thread de fundo. */
    public synchronized String readJson() {
        if (!isReady()) return "{\"ok\":false}";
        JsonOut j = new JsonOut();
        j.open();
        j.bool("ok", true);

        // --- Bateria e autonomia ---
        j.num("soc", intOrNull("getSOCBatteryPercentage", "getSocPercentage", "getBatteryPercentage"));
        j.num("rangeKm", intOrNull("getElecDrivingRangeValue", "getEnduranceMileage", "getRemainMileage"));

        // --- Velocidade e marcha ---
        Double sp = doubleOrNull("getCurrentSpeed", "getSpeedFromGateway", "getVehicleSpeed");
        j.num("speed", sp == null ? null : (int) Math.round(sp));
        j.num("gearRaw", intOrNull("getCurrentGear"));
        Object rev = call("isInReverseGear");
        j.bool("reverse", rev instanceof Boolean && (Boolean) rev);

        // --- Temperatura externa ---
        j.num("outTemp", intOrNull("getOutCarTemperature", "getOutsideTemperature"));

        // --- Carga ---
        Integer gun = intOrNull("getChargingGunState");
        Integer notInserted = intOrNull("getChargingGunNotInsertedState");
        boolean plugged = (gun != null && gun > 0) || (notInserted != null && notInserted == 0 && gun != null);
        j.bool("plugged", plugged);
        j.num("chargeType", intOrNull("getChargingType"));
        j.num("smartCharge", intOrNull("getSmartChargingState"));
        Double pw = doubleOrNull("getChargingPower");
        j.num("chargePower", pw == null ? null : (int) Math.round(pw * 10) / 10);
        // Tempo restante vem como [horas, minutos].
        Object rest = call("getChargingRestTime");
        Integer restMin = null;
        if (rest instanceof int[]) {
            int[] a = (int[]) rest;
            if (a.length >= 2 && a[0] >= 0 && a[1] >= 0 && a[0] < 100) restMin = a[0] * 60 + a[1];
        }
        j.num("chargeRestMin", restMin);

        // --- Portas (trava) e cinto ---
        j.num("lockFL", intOrNull("getLFDoorLockState"));
        j.num("lockFR", intOrNull("getRFDoorLockState"));
        j.num("lockRL", intOrNull("getLRDoorLockState"));
        j.num("lockRR", intOrNull("getRRDoorLockState"));
        j.num("beltDriver", intOrNull("getSafetyBeltMsrState", "getSafetyBeltReminder"));

        // --- Luzes ---
        j.num("turnLight", intOrNull("getTurnLightState"));
        j.num("dayLight", intOrNull("getDayTimeLightState", "getDayRunningLightState"));
        j.num("reversingLight", intOrNull("getReversingLightState"));

        j.close();
        return j.toString();
    }

    /** Montador de JSON simples, sem dependências. */
    private static final class JsonOut {
        private final StringBuilder sb = new StringBuilder();
        private boolean first = true;

        void open() {
            sb.append('{');
        }

        private void comma() {
            if (!first) sb.append(',');
            first = false;
        }

        void num(String k, Integer v) {
            if (v == null) return;
            comma();
            sb.append('"').append(k).append("\":").append(v.intValue());
        }

        void bool(String k, boolean v) {
            comma();
            sb.append('"').append(k).append("\":").append(v);
        }

        void close() {
            sb.append('}');
        }

        @Override
        public String toString() {
            return sb.toString();
        }
    }
}
