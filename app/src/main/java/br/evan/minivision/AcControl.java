package br.evan.minivision;

import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Comandos do ar-condicionado. É a ÚNICA classe do app que envia algo ao carro, e só ao ar:
 * ligar, desligar e nível da ventilação. Nada de travas, vidros, luzes ou condução.
 *
 * Só age por toque do motorista e com o carro em P (quem chama confere a marcha).
 * Cada comando lê o estado antes, envia, espera e lê de novo, para dizer se o carro obedeceu.
 */
final class AcControl {

    /** Resultado de um comando, em texto, para o relatório e para a tela. */
    static final class Result {
        final boolean sent;      // o comando foi aceito pela central (não lançou erro)
        final boolean obeyed;    // a leitura depois mudou como esperado
        final String detail;
        Result(boolean sent, boolean obeyed, String detail) { this.sent = sent; this.obeyed = obeyed; this.detail = detail; }
    }

    private final Object ac;

    AcControl(Object acDevice) { this.ac = acDevice; }

    boolean available() { return ac != null; }

    /** Métodos de comando que o aparelho de ar expõe (para o relatório). */
    List<String> commands() {
        List<String> out = new ArrayList<>();
        if (ac == null) return out;
        for (Method m : ac.getClass().getMethods()) {
            String n = m.getName().toLowerCase(Locale.ROOT);
            if (m.getDeclaringClass() == Object.class || m.getParameterTypes().length == 0) continue;
            if (n.startsWith("set") || n.equals("start") || n.equals("stop")) {
                StringBuilder sb = new StringBuilder(m.getName()).append('(');
                Class<?>[] p = m.getParameterTypes();
                for (int i = 0; i < p.length; i++) sb.append(i > 0 ? ", " : "").append(p[i].getSimpleName());
                out.add(sb.append(')').toString());
            }
        }
        return out;
    }

    private Integer readInt(String... getters) {
        for (String g : getters) {
            try {
                Object v = ac.getClass().getMethod(g).invoke(ac);
                if (v instanceof Number) return ((Number) v).intValue();
            } catch (Throwable ignored) { }
        }
        return null;
    }

    /** Chama o primeiro método com esse nome cujos parâmetros são todos int, com os valores dados. */
    private String invoke(String name, int[]... options) throws Throwable {
        for (int[] args : options) {
            for (Method m : ac.getClass().getMethods()) {
                if (!m.getName().equals(name) || m.getParameterTypes().length != args.length) continue;
                boolean allInt = true;
                for (Class<?> p : m.getParameterTypes()) if (p != int.class) { allInt = false; break; }
                if (!allInt) continue;
                Object[] boxed = new Object[args.length];
                for (int i = 0; i < args.length; i++) boxed[i] = args[i];
                Object r = m.invoke(ac, boxed);
                return name + java.util.Arrays.toString(args) + " → " + r;
            }
        }
        return null;   // não existe nesse carro com esse formato
    }

    private static String err(Throwable t) {
        Throwable c = t.getCause() != null ? t.getCause() : t;
        return c.getClass().getSimpleName() + (c.getMessage() == null ? "" : ": " + c.getMessage());
    }

    /** Liga ou desliga o ar. */
    Result power(boolean on) {
        if (ac == null) return new Result(false, false, "Aparelho de ar não encontrado.");
        Integer before = readInt("getAcStartState", "getAcOnlineState");
        String call;
        try {
            // 0 = origem "tela" (comando vindo da interface)
            call = invoke(on ? "start" : "stop", new int[]{0});
            if (call == null) return new Result(false, false, "Este carro não oferece " + (on ? "start" : "stop") + "(int) no ar.");
        } catch (Throwable t) {
            return new Result(false, false, "A central recusou: " + err(t));
        }
        try { Thread.sleep(1800); } catch (InterruptedException ignored) { }
        Integer after = readInt("getAcStartState", "getAcOnlineState");
        boolean obeyed = after != null && (on ? after > 0 : after == 0) && (before == null || !before.equals(after) || (on ? before > 0 : before == 0));
        return new Result(true, obeyed, call + " · estado antes " + before + ", depois " + after);
    }

    /** Sobe ou desce um nível da ventilação. */
    Result fan(int delta) {
        if (ac == null) return new Result(false, false, "Aparelho de ar não encontrado.");
        Integer before = readInt("getAcWindLevel");
        if (before == null) return new Result(false, false, "Não consegui ler o nível atual da ventilação.");
        int target = Math.max(1, Math.min(7, before + delta));
        if (target == before) return new Result(false, false, "A ventilação já está no limite (nível " + before + ").");
        String call;
        try {
            // formato mais comum: (origem, nível); alternativa: só (nível)
            call = invoke("setAcWindLevel", new int[]{0, target}, new int[]{target});
            if (call == null) return new Result(false, false, "Este carro não oferece setAcWindLevel no formato esperado.");
        } catch (Throwable t) {
            return new Result(false, false, "A central recusou: " + err(t));
        }
        try { Thread.sleep(1500); } catch (InterruptedException ignored) { }
        Integer after = readInt("getAcWindLevel");
        return new Result(true, after != null && after == target, call + " · nível antes " + before + ", pedido " + target + ", depois " + after);
    }

    private Integer readTemp() {
        for (int zone : new int[]{1, 0}) {
            try {
                Object v = ac.getClass().getMethod("getTemprature", int.class).invoke(ac, zone);
                if (v instanceof Number) { int t = ((Number) v).intValue(); if (t >= 16 && t <= 33) return t; }
            } catch (Throwable ignored) { }
        }
        return null;
    }

    /** Compressor do ar (o "A/C" que gela): liga ou desliga. */
    Result compressor(boolean on) {
        if (ac == null) return new Result(false, false, "Aparelho de ar não encontrado.");
        Integer before = readInt("getAcCompressorMode", "getAcCompressorManualSign");
        String call;
        try {
            call = invoke("setAcCompressorMode", new int[]{0, on ? 1 : 0});
            if (call == null) return new Result(false, false, "Este carro não oferece setAcCompressorMode(int, int).");
        } catch (Throwable t) { return new Result(false, false, "A central recusou: " + err(t)); }
        try { Thread.sleep(1800); } catch (InterruptedException ignored) { }
        Integer after = readInt("getAcCompressorMode", "getAcCompressorManualSign");
        return new Result(true, after != null && after == (on ? 1 : 0), call + " · compressor antes " + before + ", depois " + after);
    }

    /** As ordens de parâmetros que podem valer para a temperatura neste carro; o teste descobre qual. */
    static int[] tempArgs(int fmt, int target) {
        switch (fmt) {
            case 0: return new int[]{1, target, 1, 0};   // zona, valor, unidade, origem
            case 1: return new int[]{0, 1, target, 1};   // origem, zona, valor, unidade
            case 2: return new int[]{1, target, 0, 1};   // zona, valor, origem, unidade
            default: return null;
        }
    }

    /** Muda a temperatura em 1 grau. fmt < 0: experimenta os formatos, um por vez, até a leitura confirmar. */
    Result temperature(int delta, int fmt) {
        if (ac == null) return new Result(false, false, "Aparelho de ar não encontrado.");
        Integer before = readTemp();
        if (before == null) return new Result(false, false, "Não consegui ler a temperatura ajustada (o ar precisa estar ligado).");
        int target = Math.max(18, Math.min(32, before + delta));
        if (target == before) return new Result(false, false, "A temperatura já está no limite (" + before + "°).");
        StringBuilder log = new StringBuilder("antes " + before + "°, pedido " + target + "°");
        int from = fmt >= 0 ? fmt : 0, to = fmt >= 0 ? fmt : 2;
        for (int f = from; f <= to; f++) {
            try {
                String call = invoke("setAcTemperature", tempArgs(f, target));
                if (call == null) return new Result(false, false, "Este carro não oferece setAcTemperature com 4 números.");
                try { Thread.sleep(1700); } catch (InterruptedException ignored) { }
                Integer after = readTemp();
                log.append(" | formato ").append(f).append(": ").append(call).append(", leu ").append(after);
                if (after != null && after == target) { okFmt = f; return new Result(true, true, log.toString()); }
            } catch (Throwable t) { log.append(" | formato ").append(f).append(" recusado: ").append(err(t)); }
        }
        return new Result(true, false, log.toString());
    }
    int okFmt = -1;
}
