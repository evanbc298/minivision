package br.evan.minivision;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/**
 * Painel MINI VISION. Carrega a interface (assets/panel/index.html) num WebView e, a cada
 * instante, lê os dados reais do carro com o {@link CarReader} e injeta na tela. Só leitura.
 */
public class PanelActivity extends Activity {

    private WebView web;
    private CarReader reader;
    private HandlerThread bgThread;
    private Handler bg;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean running = false;
    private boolean pageReady = false;

    @Override
    @SuppressWarnings("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setBackgroundColor(0xFF0E1013);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "MiniVision");
        setContentView(web);

        reader = new CarReader(this);
        bgThread = new HandlerThread("car-reader");
        bgThread.start();
        bg = new Handler(bgThread.getLooper());

        web.loadUrl("file:///android_asset/panel/index.html");

        bg.post(() -> {
            reader.init();
            ui.post(this::startLoop);
        });
    }

    private void startLoop() {
        if (running) return;
        running = true;
        tick();
    }

    private void tick() {
        if (!running) return;
        bg.post(() -> {
            final String json = reader.readJson();
            ui.post(() -> {
                if (pageReady) {
                    web.evaluateJavascript("window.updateCar && window.updateCar(" + json + ");", null);
                }
                if (running) ui.postDelayed(PanelActivity.this::tick, 700);
            });
        });
    }

    /** Ponte chamada pela interface web. */
    private final class Bridge {
        @android.webkit.JavascriptInterface
        public void openDiagnostic() {
            startActivity(new Intent(PanelActivity.this, DiagnosticActivity.class));
        }

        @android.webkit.JavascriptInterface
        public int devices() {
            return reader.deviceCount();
        }
    }

    @Override
    protected void onDestroy() {
        running = false;
        if (bgThread != null) bgThread.quitSafely();
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
