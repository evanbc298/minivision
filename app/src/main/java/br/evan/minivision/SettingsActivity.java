package br.evan.minivision;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;

/**
 * Ajustes do copiloto. WebView com settings.html; as mudanças vão para o SharedPreferences
 * pela ponte "Prefs", e o {@link AutomationEngine} lê de lá.
 */
public class SettingsActivity extends Activity {

    private WebView web;
    private SharedPreferences prefs;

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

        prefs = getSharedPreferences("minivision", MODE_PRIVATE);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.setBackgroundColor(0xFF0B0D11);
        web.addJavascriptInterface(new Prefs(), "Prefs");
        setContentView(web);
        web.loadUrl("file:///android_asset/panel/settings.html");
    }

    private final class Prefs {
        @android.webkit.JavascriptInterface
        public boolean getBool(String key, boolean def) {
            return prefs.getBoolean(key, def);
        }

        @android.webkit.JavascriptInterface
        public void setBool(String key, boolean value) {
            prefs.edit().putBoolean(key, value).apply();
        }

        @android.webkit.JavascriptInterface
        public int getInt(String key, int def) {
            return prefs.getInt(key, def);
        }

        @android.webkit.JavascriptInterface
        public void setInt(String key, int value) {
            prefs.edit().putInt(key, value).apply();
        }

        @android.webkit.JavascriptInterface
        public void close() {
            finish();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
