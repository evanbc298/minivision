package br.evan.minivision;

import android.content.Context;

/**
 * Um único carregador para as classes de câmera da BYD (bmmcamera.jar), compartilhado pelo app inteiro.
 * Precisa ser um só: a biblioteca nativa da câmera só pode ser aberta por um carregador por processo.
 */
final class Bmm {
    private static ClassLoader loader;

    static synchronized Class<?> cls(Context ctx, String name) throws ClassNotFoundException {
        try { return Class.forName(name); } catch (ClassNotFoundException e) { /* não está no caminho do app */ }
        if (loader == null) loader = new dalvik.system.PathClassLoader("/system/framework/bmmcamera.jar",
                "/system/lib64:/system/lib:/vendor/lib64:/vendor/lib", ctx.getApplicationContext().getClassLoader());
        return Class.forName(name, true, loader);
    }

    private Bmm() { }
}
