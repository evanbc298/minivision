package br.evan.minivision;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Painel MINI VISION. Carrega a interface (assets/panel/index.html) num WebView, lê os
 * dados reais do carro com o {@link CarReader} e injeta na tela. O {@link AutomationEngine}
 * gera avisos (cinto, porta, bateria, pista molhada) que são falados e mostrados. Só leitura.
 */
public class PanelActivity extends Activity {

    private WebView web;
    private CarReader reader;
    private AutomationEngine engine;
    private SharedPreferences prefs;
    private TextToSpeech tts;
    private boolean ttsReady = false;

    private HandlerThread bgThread;
    private Handler bg;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private boolean running = false;
    private boolean pageReady = false;
    private volatile Double lastLat, lastLon;
    private boolean welcomed = false;

    @Override
    @SuppressWarnings("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fullscreen();

        prefs = getSharedPreferences("minivision", MODE_PRIVATE);
        engine = new AutomationEngine(prefs);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.setBackgroundColor(0xFF0B0D11);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "MiniVision");
        setContentView(web);

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("pt", "BR"));
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                maybeWelcome();
            }
        });

        startGps();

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

    private void fullscreen() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    private void startGps() {
        try {
            if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
                    != PackageManager.PERMISSION_GRANTED) return;
            LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (lm == null) return;
            LocationListener listener = new LocationListener() {
                @Override
                public void onLocationChanged(Location loc) {
                    final double lat = loc.getLatitude(), lon = loc.getLongitude();
                    final float bearing = loc.hasBearing() ? loc.getBearing() : 0f;
                    lastLat = lat;
                    lastLon = lon;
                    prefs.edit().putInt("lastLat", (int) Math.round(lat * 1e6))
                            .putInt("lastLon", (int) Math.round(lon * 1e6)).apply();
                    if (pageReady) {
                        web.evaluateJavascript("window.updateGps && window.updateGps("
                                + lat + "," + lon + "," + bearing + ");", null);
                    }
                }

                @Override
                public void onStatusChanged(String p, int s, Bundle e) { }

                @Override
                public void onProviderEnabled(String p) { }

                @Override
                public void onProviderDisabled(String p) { }
            };
            if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000, 3f, listener, Looper.getMainLooper());
            }
            if (lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 2000, 5f, listener, Looper.getMainLooper());
            }
        } catch (Throwable ignored) {
        }
    }

    private void startLoop() {
        if (running) return;
        running = true;
        tick();
    }

    private void tick() {
        if (!running) return;
        bg.post(() -> {
            final Map<String, Object> data = reader.readMap();
            if (lastLat != null && lastLon != null) {
                data.put("lat", lastLat);
                data.put("lon", lastLon);
            }
            final String json = CarReader.toJson(data);
            final List<AutomationEngine.Alert> alerts = engine.evaluate(data);
            ui.post(() -> {
                if (pageReady) {
                    web.evaluateJavascript("window.updateCar && window.updateCar(" + json + ");", null);
                    for (AutomationEngine.Alert a : alerts) {
                        showAlert(a);
                    }
                }
                if (running) ui.postDelayed(PanelActivity.this::tick, 700);
            });
        });
    }

    private void maybeWelcome() {
        if (welcomed || !ttsReady) return;
        welcomed = true;
        if (!prefs.getBoolean("welcome", true) || !prefs.getBoolean("voice", true)) return;
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        String g = h >= 5 && h < 12 ? "Bom dia" : (h >= 12 && h < 18 ? "Boa tarde" : "Boa noite");
        tts.speak(g + ", Evan. Bem-vindo ao Mini Vision.", TextToSpeech.QUEUE_ADD, null, "welcome");
    }

    private void showAlert(AutomationEngine.Alert a) {
        String t = a.text.replace("'", " ");
        web.evaluateJavascript("window.alertBanner && window.alertBanner('" + t + "','" + a.level + "');", null);
        if (ttsReady && prefs.getBoolean("voice", true)) {
            tts.speak(a.speak, TextToSpeech.QUEUE_ADD, null, "mv");
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        fullscreen();
    }

    /** Ponte chamada pela interface web. */
    private final class Bridge {
        @android.webkit.JavascriptInterface
        public void openDiagnostic() {
            startActivity(new Intent(PanelActivity.this, DiagnosticActivity.class));
        }

        @android.webkit.JavascriptInterface
        public void openSettings() {
            startActivity(new Intent(PanelActivity.this, SettingsActivity.class));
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
        if (tts != null) {
            tts.shutdown();
        }
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
