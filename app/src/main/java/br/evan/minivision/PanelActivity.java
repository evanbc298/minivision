package br.evan.minivision;

import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.MediaMetadata;
import android.media.session.MediaController;
import android.media.session.MediaSessionManager;
import android.media.session.PlaybackState;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.util.Base64;

import android.app.AlertDialog;
import android.net.Uri;
import androidx.core.content.FileProvider;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.LinearLayout;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;

import java.io.ByteArrayOutputStream;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.webkit.WebViewAssetLoader;

import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Painel MINI VISION. Carrega a interface (assets/panel/index.html) num WebView, lê os
 * dados reais do carro com o {@link CarReader} e injeta na tela. O {@link AutomationEngine}
 * gera avisos (cinto, porta, bateria, pista molhada) que são falados e mostrados. Só leitura.
 */
public class PanelActivity extends Activity {
    private volatile int duckedFrom = -1;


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
    private MediaSessionManager msm;
    private String lastTrack = "";
    private SpeechRecognizer speech;

    @Override
    @SuppressWarnings("SetJavaScriptEnabled")
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
        fullscreen();
        // se o sistema mostrar as barras de novo (teclado, toque na borda), some com elas depois de um instante
        getWindow().getDecorView().setOnSystemUiVisibilityChangeListener(vis -> {
            if ((vis & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) ui.postDelayed(this::fullscreen, 1500);
        });

        prefs = getSharedPreferences("minivision", MODE_PRIVATE);
        engine = new AutomationEngine(prefs);
        msm = (MediaSessionManager) getSystemService(MEDIA_SESSION_SERVICE);

        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        // a conversa em tempo real usa o microfone pela própria tela: libera só o áudio, só para a página do app, e só se o Android já liberou o microfone
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public void onPermissionRequest(final android.webkit.PermissionRequest req) {
                ui.post(() -> {
                    try {
                        boolean mine = req.getOrigin() != null && "appassets.androidplatform.net".equals(req.getOrigin().getHost());
                        boolean mic = checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                        for (String r : req.getResources()) if (mine && mic && android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r)) { req.grant(new String[]{r}); return; }
                        req.deny();
                    } catch (Throwable t) { try { req.deny(); } catch (Throwable ignore) { } }
                });
            }
        });
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);   // os sons de aviso tocam sem precisar de toque
        web.setBackgroundColor(0xFF0B0D11);
        // Serve os assets por https interno, para o carro 3D (fetch) poder ler o .glb local.
        final WebViewAssetLoader assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return assetLoader.shouldInterceptRequest(request.getUrl());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "MiniVision");
        // a tela do app e, por cima dela, a janela da câmera lateral (escondida até a seta ligar)
        android.widget.FrameLayout root = new android.widget.FrameLayout(this);
        root.addView(web, new android.widget.FrameLayout.LayoutParams(-1, -1));
        buildSideCam(root);
        setContentView(root);

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(new Locale("pt", "BR"));
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
                try {   // escolhe a melhor voz em português instalada no aparelho
                    android.speech.tts.Voice best = null;
                    for (android.speech.tts.Voice v : tts.getVoices()) {
                        Locale l = v.getLocale();
                        if (l == null || !"pt".equals(l.getLanguage()) || !"BR".equals(l.getCountry())) continue;
                        if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) continue;
                        if (best == null || v.getQuality() > best.getQuality()) best = v;
                    }
                    String saved = prefs.getString("ttsVoice", "");
                    if (!saved.isEmpty()) for (android.speech.tts.Voice v : tts.getVoices()) if (saved.equals(v.getName())) best = v;
                    if (best != null) tts.setVoice(best);
                    tts.setSpeechRate(1.04f);
                } catch (Throwable ignore) { }
                maybeWelcome();
            }
        });

        startGps();
        ui.postDelayed(this::askRuntimePerms, 1800);
        if (prefs.getBoolean("autoStart", true)) KeepService.start(this);   // fica pronto para abrir sozinho ao ligar o carro   // pede GPS, câmera e microfone logo ao abrir

        reader = new CarReader(this);
        bgThread = new HandlerThread("car-reader");
        bgThread.start();
        bg = new Handler(bgThread.getLooper());

        web.loadUrl("https://appassets.androidplatform.net/assets/panel2/index.html");   // nova estrutura (v68)
        ui.postDelayed(() -> handleKeyLink(getIntent()), 1500);   // aberto pelo QR code do carro
        ui.postDelayed(() -> checkForUpdate(false), 6000);   // checa atualização sozinho ao abrir
        bg.post(() -> {
            reader.init();
            ui.post(this::startLoop);
        });
    }

    /** Voltou o foco (fechou o teclado, um aviso, outro app): esconde de novo as barras do sistema. */
    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) fullscreen();
    }

    private void fullscreen() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        // desenha por trás das barras do sistema (tira as faixas claras em cima/embaixo)
        try {
            getWindow().setStatusBarColor(0xFF0B0D11);
            getWindow().setNavigationBarColor(0xFF0B0D11);
            if (android.os.Build.VERSION.SDK_INT >= 28) {
                android.view.WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.layoutInDisplayCutoutMode =
                        android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                getWindow().setAttributes(lp);
            }
        } catch (Throwable ignored) {
        }
    }

    // ---------- Liberações: o app pede ao abrir o que precisa (GPS, câmera, microfone) ----------
    private static final String[] RUNTIME_PERMS = {
            android.Manifest.permission.ACCESS_FINE_LOCATION, android.Manifest.permission.CAMERA, android.Manifest.permission.RECORD_AUDIO};
    private boolean gpsStarted = false;

    private void askRuntimePerms() {
        List<String> need = new ArrayList<>();
        for (String perm : RUNTIME_PERMS) if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) need.add(perm);
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 41);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (!gpsStarted) startGps();   // se o GPS acabou de ser liberado, liga agora
        if (web != null) web.evaluateJavascript("window.onPerms && window.onPerms();", null);
    }

    // GPS: pede a posição a TODOS os provedores que a central tiver (gps, rede, fused, passivo…), sem distância mínima,
    // e de 5 em 5 segundos confere a última posição conhecida, para a tela nunca ficar sem saber onde o carro está.
    private volatile long gpsFixAt = 0;
    private volatile long gpsTrueAt = 0;
    private volatile String gpsFrom = "", gpsNote = "ainda não iniciado";
    private LocationListener gpsListenerP;

    private void pushFix(Location loc, String from) {
        if (loc == null) return;
        final double lat = loc.getLatitude(), lon = loc.getLongitude();
        if (lat == 0 && lon == 0) return;
        // o GPS de verdade manda: posição vinda da rede (menos exata, sem rumo) só entra se o GPS estiver calado há 8 s
        boolean isGps = from != null && from.startsWith("gps");
        long nowMs = System.currentTimeMillis();
        if (isGps) gpsTrueAt = nowMs;
        else if (nowMs - gpsTrueAt < 8000 || (loc.hasAccuracy() && loc.getAccuracy() > 60f && lastLat != null && nowMs - gpsFixAt < 20000)) return;
        // parado ou devagar, o rumo do GPS gira à toa: só vale acima de uns 6 km/h
        final float bearing = (loc.hasBearing() && loc.hasSpeed() && loc.getSpeed() > 1.7f) ? loc.getBearing() : -1f;
        boolean same = lastLat != null && Math.abs(lastLat - lat) < 1e-7 && Math.abs(lastLon - lon) < 1e-7;
        lastLat = lat; lastLon = lon; gpsFixAt = System.currentTimeMillis(); gpsFrom = from;
        if (!same) prefs.edit().putInt("lastLat", (int) Math.round(lat * 1e6)).putInt("lastLon", (int) Math.round(lon * 1e6)).apply();
        if (pageReady && web != null) web.evaluateJavascript("window.updateGps && window.updateGps(" + lat + "," + lon + "," + (bearing < 0 ? "null" : String.valueOf(bearing)) + ");", null);
    }

    @SuppressWarnings("MissingPermission")
    private void startGps() {
        try {
            if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION)
                    != PackageManager.PERMISSION_GRANTED) { gpsNote = "sem permissão de localização"; return; }
            final LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
            if (lm == null) { gpsNote = "a central não tem serviço de localização"; return; }
            gpsStarted = true;
            gpsListenerP = new LocationListener() {
                @Override public void onLocationChanged(Location loc) { pushFix(loc, loc.getProvider()); }
                @Override public void onStatusChanged(String p, int s, Bundle e) { }
                @Override public void onProviderEnabled(String p) { try { lm.requestLocationUpdates(p, 1000, 0f, this, Looper.getMainLooper()); } catch (Throwable ignore) { } }
                @Override public void onProviderDisabled(String p) { }
            };
            StringBuilder sb = new StringBuilder();
            List<String> provs = new ArrayList<>();
            try { provs.addAll(lm.getAllProviders()); } catch (Throwable ignore) { }
            for (String p : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) if (!provs.contains(p)) provs.add(p);
            for (String p : provs) {
                boolean on = false; String err = "";
                try { on = lm.isProviderEnabled(p); } catch (Throwable ignore) { }
                try { lm.requestLocationUpdates(p, 1000, 0f, gpsListenerP, Looper.getMainLooper()); }   // pede mesmo se estiver desligado: passa a valer quando ligarem
                catch (Throwable t) { err = " (recusado)"; }
                sb.append(sb.length() > 0 ? ", " : "").append(p).append(on ? "" : " desligado").append(err);
            }
            gpsNote = "provedores: " + sb;
            // rede de segurança: última posição conhecida, de qualquer provedor
            final Runnable poll = new Runnable() {
                @Override public void run() {
                    try {
                        if (System.currentTimeMillis() - gpsFixAt > 6000) {
                            Location best = null;
                            for (String p : lm.getAllProviders()) {
                                try { Location l = lm.getLastKnownLocation(p); if (l != null && (best == null || l.getTime() > best.getTime())) best = l; } catch (Throwable ignore) { }
                            }
                            if (best != null && System.currentTimeMillis() - best.getTime() < 3 * 60 * 1000) pushFix(best, best.getProvider() + " (última)");
                            else if (best != null && lastLat == null) { pushFix(best, best.getProvider() + " (antiga)"); gpsFixAt = 0; }
                        } else if (pageReady && lastLat != null && !gpsSentOnce) { gpsSentOnce = true; web.evaluateJavascript("window.updateGps && window.updateGps(" + lastLat + "," + lastLon + ",null);", null); }
                    } catch (Throwable ignore) { }
                    ui.postDelayed(this, 5000);
                }
            };
            ui.postDelayed(poll, 2500);
        } catch (Throwable t) {
            gpsNote = "erro ao iniciar: " + t.getClass().getSimpleName();
        }
    }
    private boolean gpsSentOnce = false;

    /** Estado do GPS em palavras, para a aba Sistema e o Relatório. */
    private String gpsStatusText() {
        boolean perm = checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED;
        if (!perm) return "sem permissão de localização";
        long age = gpsFixAt == 0 ? -1 : (System.currentTimeMillis() - gpsFixAt) / 1000;
        return (age < 0 ? "sem posição ainda" : age < 15 ? "recebendo (" + gpsFrom + ")" : "última posição há " + (age < 120 ? age + " s" : (age / 60) + " min") + " (" + gpsFrom + ")") + " · " + gpsNote;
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
            sideCamDecide(data);
            final String json = CarReader.toJson(data);
            final List<AutomationEngine.Alert> alerts = engine.evaluate(data);
            ui.post(() -> {
                if (pageReady) {
                    web.evaluateJavascript("window.updateCar && window.updateCar(" + json + ");", null);
                    for (AutomationEngine.Alert a : alerts) {
                        showAlert(a);
                    }
                    pushMedia();
                }
                if (running) ui.postDelayed(PanelActivity.this::tick, 700);
            });
        });
    }

    // ---------- Câmera lateral na seta ----------
    // Usa a câmera 360 da própria BYD (android.hardware.AVMCamera, em bmmcamera.jar). A imagem chega como uma
    // faixa com quatro câmeras lado a lado: traseira, esquerda, direita, dianteira. A janela mostra só a do lado da seta.
    // Só lê imagem. Nunca abre em ré nem em P, para não disputar a câmera com a visão de manobra do carro.
    private android.widget.FrameLayout camBox;
    private android.view.TextureView camView;
    private android.widget.TextView camLabel;
    private Object avmCam;
    private Class<?> avmCls;
    private ClassLoader bmmLoader;
    private HandlerThread camThread;
    private Handler camH;
    private volatile char camShown = 0;      // 'L', 'R' ou 0
    private char camWant = 0;
    private long camOffAt = 0;
    private int camW = 0, camHh = 0, tileW = 0, tileH = 0;
    private static final float CAM_ZOOM = 1.42f;
    private android.widget.FrameLayout camBox2;
    private android.widget.ImageView camRear;
    private android.graphics.Bitmap rearStrip, rearOut;
    private volatile long camTestUntil = 0;   // durante o teste manual a janela não segue a seta nem a marcha

    private void buildSideCam(android.widget.FrameLayout root) {
        android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
        int sw = Math.max(dm.widthPixels, dm.heightPixels), sh = Math.min(dm.widthPixels, dm.heightPixels);
        camW = Math.round(sw * 0.285f); camHh = Math.round(camW * 0.75f);           // cada câmera é 4:3; duas janelas lado a lado
        tileW = Math.round(camW * CAM_ZOOM); tileH = Math.round(camHh * CAM_ZOOM);   // a imagem é ampliada: o centro preenche a janela e a borda redonda da lente fica de fora
        int dock = Math.round(sw * 0.0125f * 4.4f), gap = Math.round(sw * 0.012f);
        camBox = new android.widget.FrameLayout(this);
        android.widget.FrameLayout.LayoutParams lp = new android.widget.FrameLayout.LayoutParams(camW, camHh);
        lp.leftMargin = Math.round(sw * 0.40f) + gap; lp.topMargin = sh - dock - camHh - gap;
        camBox.setLayoutParams(lp);
        camBox.setBackgroundColor(0xFF0B0D11);
        final float radius = sw * 0.012f;
        camBox.setOutlineProvider(new android.view.ViewOutlineProvider() {
            @Override public void getOutline(View v, android.graphics.Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), radius); }
        });
        camBox.setClipToOutline(true);
        camBox.setElevation(sw * 0.01f);
        camView = new android.view.TextureView(this);
        camBox.addView(camView, new android.widget.FrameLayout.LayoutParams(tileW * 4, tileH));   // a faixa inteira, ampliada; a caixa recorta o centro de um quarto
        camView.setTranslationY(-(tileH - camHh) / 2f);
        camLabel = new TextView(this);
        camLabel.setTextColor(0xFFFFFFFF); camLabel.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, sw * 0.0125f);
        camLabel.setShadowLayer(6, 0, 1, 0xCC000000);
        android.widget.FrameLayout.LayoutParams ll = new android.widget.FrameLayout.LayoutParams(-2, -2);
        ll.leftMargin = gap; ll.topMargin = gap / 2;
        camBox.addView(camLabel, ll);
        camBox.setVisibility(View.GONE);
        camBox.setOnClickListener(v -> { camTestUntil = 0; camOffAt = 0; camWant = 0; sideCamApply((char) 0); });   // um toque fecha
        root.addView(camBox);
        // segunda janela: a câmera traseira, ao lado da lateral. É atualizada algumas vezes por segundo a partir da mesma imagem.
        camBox2 = new android.widget.FrameLayout(this);
        android.widget.FrameLayout.LayoutParams lp2 = new android.widget.FrameLayout.LayoutParams(camW, camHh);
        lp2.leftMargin = lp.leftMargin + camW + gap; lp2.topMargin = lp.topMargin;
        camBox2.setLayoutParams(lp2);
        camBox2.setBackgroundColor(0xFF0B0D11);
        camBox2.setOutlineProvider(new android.view.ViewOutlineProvider() {
            @Override public void getOutline(View v, android.graphics.Outline o) { o.setRoundRect(0, 0, v.getWidth(), v.getHeight(), radius); }
        });
        camBox2.setClipToOutline(true);
        camBox2.setElevation(sw * 0.01f);
        camRear = new android.widget.ImageView(this);
        camRear.setScaleType(android.widget.ImageView.ScaleType.FIT_XY);
        camBox2.addView(camRear, new android.widget.FrameLayout.LayoutParams(camW, camHh));
        TextView rl = new TextView(this);
        rl.setText("Traseira"); rl.setTextColor(0xFFFFFFFF); rl.setTextSize(android.util.TypedValue.COMPLEX_UNIT_PX, sw * 0.0125f);
        rl.setShadowLayer(6, 0, 1, 0xCC000000);
        android.widget.FrameLayout.LayoutParams rll = new android.widget.FrameLayout.LayoutParams(-2, -2);
        rll.leftMargin = gap; rll.topMargin = gap / 2;
        camBox2.addView(rl, rll);
        camBox2.setVisibility(View.GONE);
        camBox2.setOnClickListener(v -> { camTestUntil = 0; camOffAt = 0; camWant = 0; sideCamApply((char) 0); });
        root.addView(camBox2);
        camThread = new HandlerThread("camera-lateral"); camThread.start(); camH = new Handler(camThread.getLooper());
    }

    /** Chamado a cada leitura do carro: decide se a janela deve estar aberta, de que lado, e se a detecção roda. */
    private void sideCamDecide(Map<String, Object> d) {
        if (camBox == null) return;
        Object t = d.get("turnLight"), g = d.get("gearRaw"), r = d.get("reverse"), okv = d.get("ok");
        int turn = t instanceof Number ? ((Number) t).intValue() : 0, gear = g instanceof Number ? ((Number) g).intValue() : 3;
        boolean rev = r instanceof Boolean && (Boolean) r, carOk = okv instanceof Boolean && (Boolean) okv;
        // detecção: só com o carro em marcha de andar; nunca em P, carregando ou em ré
        Object spv = d.get("speed");
        detTurn = turn; detSpeed = spv instanceof Number ? ((Number) spv).doubleValue() : 0;
        long now = System.currentTimeMillis();
        // saída segura: nos 40 s depois de estacionar (vindo de uma marcha de andar), a câmera traseira continua olhando,
        // para avisar de moto, bicicleta ou carro vindo rente antes de abrir a porta. Nunca em ré nem carregando.
        Object chv = d.get("charging"), plv = d.get("plugged");
        boolean charging = (chv instanceof Boolean && (Boolean) chv) || (plv instanceof Boolean && (Boolean) plv);
        if (gear == 3 && lastGearSeen != 3 && lastGearSeen != -1 && !rev && !charging && prefs.getBoolean("doorWatch", true)) parkWatchUntil = now + 40000;
        if (gear != 3 || rev || charging) parkWatchUntil = 0;
        lastGearSeen = gear;
        detPark = gear == 3;
        final boolean det = carOk && !rev && ((prefs.getBoolean("detectOn", false) && gear != 3) || now < parkWatchUntil);
        char w = camWant;
        if (now >= camTestUntil) {
            char want = (!prefs.getBoolean("sideCam", true) || rev || gear == 3) ? 0 : turn == 2 ? 'L' : turn == 3 ? 'R' : 0;
            if (want != 0) { camWant = want; camOffAt = now + 1500; }           // segura 1,5 s depois que a seta apaga
            else if (rev || gear == 3 || now > camOffAt || !prefs.getBoolean("sideCam", true)) camWant = 0;
            w = camWant;
        }
        final char side = w;
        if (side != camShown || det != detectActive) ui.post(() -> { detectActive = det; sideCamApply(side); });
    }

    /** Copia a câmera traseira (o primeiro quarto da faixa) para a segunda janela, umas 6 vezes por segundo, espelhada como um retrovisor. */
    private final Runnable rearTick = new Runnable() {
        @Override public void run() {
            if (camShown == 0 || camBox2 == null || camBox2.getVisibility() != View.VISIBLE) return;
            try {
                if (avmCam != null && camView.isAvailable()) {
                    final int gw = 240, gh = 180;
                    if (rearStrip == null) rearStrip = android.graphics.Bitmap.createBitmap(gw * 4, gh, android.graphics.Bitmap.Config.RGB_565);
                    if (rearOut == null) rearOut = android.graphics.Bitmap.createBitmap(gw, gh, android.graphics.Bitmap.Config.RGB_565);
                    camView.getBitmap(rearStrip);
                    int cw = Math.round(gw / CAM_ZOOM), ch = Math.round(gh / CAM_ZOOM), cx = (gw - cw) / 2, cy = (gh - ch) / 2;
                    android.graphics.Canvas cv = new android.graphics.Canvas(rearOut);
                    boolean mirror = prefs.getBoolean("rearMirror", true);
                    cv.save();
                    if (mirror) cv.scale(-1f, 1f, gw / 2f, gh / 2f);
                    cv.drawBitmap(rearStrip, new android.graphics.Rect(cx, cy, cx + cw, cy + ch), new android.graphics.Rect(0, 0, gw, gh), rearPaint);
                    cv.restore();
                    camRear.setImageBitmap(rearOut); camRear.invalidate();
                }
            } catch (Throwable ignore) { }
            ui.postDelayed(this, 160);
        }
    };
    private final android.graphics.Paint rearPaint = new android.graphics.Paint(android.graphics.Paint.FILTER_BITMAP_FLAG);

    private volatile long parkWatchUntil = 0;
    private volatile int lastGearSeen = -1;
    private volatile boolean detPark = false;
    private volatile boolean detectActive = false;
    private volatile int detTurn = 0;          // 2 = seta esquerda, 3 = seta direita
    private volatile double detSpeed = 0;
    private boolean camOpening = false;

    private void sideCamApply(final char side) {
        camShown = side;
        boolean need = side != 0 || detectActive;
        if (!need) { camBox.setVisibility(View.GONE); camBox2.setVisibility(View.GONE); ui.removeCallbacks(rearTick); camH.post(this::avmClose); return; }
        if (side != 0) {
            boolean swap = prefs.getBoolean("sideCamSwap", false);
            int tile = (side == 'L') != swap ? 1 : 2;                             // faixa: 0 traseira, 1 esquerda, 2 direita, 3 dianteira
            camView.setTranslationX(-(tile * tileW + (tileW - camW) / 2f));
            camLabel.setText(side == 'L' ? "Esquerda" : "Direita");
            android.widget.FrameLayout.LayoutParams lp = (android.widget.FrameLayout.LayoutParams) camBox.getLayoutParams();
            android.util.DisplayMetrics dm = getResources().getDisplayMetrics();
            int sw = Math.max(dm.widthPixels, dm.heightPixels), gap = Math.round(sw * 0.012f);
            boolean rear = prefs.getBoolean("rearWithSide", true);
            // a lateral fica do seu próprio lado; a traseira, ao lado dela
            int leftEdge = Math.round(sw * 0.40f) + gap, rightEdge = sw - camW - gap;
            lp.leftMargin = side == 'L' ? leftEdge : rightEdge;
            camBox.setLayoutParams(lp);
            android.widget.FrameLayout.LayoutParams lp2 = (android.widget.FrameLayout.LayoutParams) camBox2.getLayoutParams();
            lp2.leftMargin = side == 'L' ? leftEdge + camW + gap : rightEdge - camW - gap;
            camBox2.setLayoutParams(lp2);
            camBox2.setVisibility(rear ? View.VISIBLE : View.GONE);
            ui.removeCallbacks(rearTick); if (rear) ui.postDelayed(rearTick, 400);
        } else { camBox2.setVisibility(View.GONE); ui.removeCallbacks(rearTick);
        }
        // só a detecção rodando: a janela fica invisível, mas a câmera continua entregando imagem para o modelo
        camBox.setAlpha(side != 0 ? 1f : 0.01f);
        camBox.setClickable(side != 0);
        camBox.setVisibility(View.VISIBLE);
        if (avmCam != null || camOpening) return;
        if (camView.isAvailable()) { camOpening = true; final SurfaceTextureHolder h = new SurfaceTextureHolder(camView.getSurfaceTexture()); camH.post(() -> avmOpen(h.st)); }
        else camView.setSurfaceTextureListener(new android.view.TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(final android.graphics.SurfaceTexture st, int w, int h) { if ((camShown != 0 || detectActive) && avmCam == null && !camOpening) { camOpening = true; camH.post(() -> avmOpen(st)); } }
            @Override public void onSurfaceTextureSizeChanged(android.graphics.SurfaceTexture st, int w, int h) { }
            @Override public boolean onSurfaceTextureDestroyed(android.graphics.SurfaceTexture st) { camH.post(PanelActivity.this::avmClose); return true; }
            @Override public void onSurfaceTextureUpdated(android.graphics.SurfaceTexture st) { }
        });
    }

    // ---------- Detecção na via (experimental): o modelo olha as quatro câmeras e a tela desenha o que achou ----------
    // As posições são ESTIMADAS pela posição da caixa na imagem (lente olho de peixe, sem calibração). Servem para
    // mostrar "tem um carro ali", não para medir distância.
    private Thread detThread;

    private void detectLoopStart() {
        if (detThread != null && detThread.isAlive()) return;
        detThread = new Thread(() -> {
            org.tensorflow.lite.task.vision.detector.ObjectDetector det = null;
            try {
                det = org.tensorflow.lite.task.vision.detector.ObjectDetector.createFromFileAndOptions(this, "models/det.tflite",
                        org.tensorflow.lite.task.vision.detector.ObjectDetector.ObjectDetectorOptions.builder()
                                .setBaseOptions(org.tensorflow.lite.task.core.BaseOptions.builder().setNumThreads(3).build())
                                .setMaxResults(6).setScoreThreshold(0.42f).build());
                final int bw = 320, bh = 240;
                int turn = 0;
                while (detectActive && avmCam != null) {
                    long t0 = android.os.SystemClock.elapsedRealtime();
                    final android.graphics.Bitmap[] strip = new android.graphics.Bitmap[1];
                    final java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1);
                    ui.post(() -> { try { strip[0] = camView.getBitmap(bw * 4, bh); } catch (Throwable ignore) { } l.countDown(); });
                    l.await(2, java.util.concurrent.TimeUnit.SECONDS);
                    if (strip[0] == null) { Thread.sleep(300); continue; }
                    // Qual câmera olhar depende da situação (0 traseira, 1 esquerda, 2 direita, 3 dianteira):
                    //  · seta ligada: a lateral daquele lado em todo ciclo, junto com a dianteira
                    //  · trânsito lento ou parado: as duas laterais e a traseira se revezam (é onde as motos passam)
                    //  · andando normal: a dianteira em todo ciclo e as outras três em revezamento
                    int[] tiles;
                    int sig = detTurn; turn++;
                    if (detPark) tiles = new int[]{0, turn % 2 == 0 ? 1 : 2};                 // estacionado: traseira em todo ciclo e as laterais em revezamento
                    else if (sig == 2) tiles = new int[]{1, turn % 2 == 0 ? 3 : 0};
                    else if (sig == 3) tiles = new int[]{2, turn % 2 == 0 ? 3 : 0};
                    else if (detSpeed < 20) tiles = new int[]{turn % 2 == 0 ? 1 : 2, turn % 3 == 0 ? 0 : 3};
                    else tiles = new int[]{3, new int[]{1, 2, 0}[turn % 3]};
                    for (int tile : tiles) {
                        android.graphics.Bitmap one = android.graphics.Bitmap.createBitmap(strip[0], tile * bw, 0, bw, bh);
                        java.util.List<org.tensorflow.lite.task.vision.detector.Detection> res = det.detect(org.tensorflow.lite.support.image.TensorImage.fromBitmap(one));
                        one.recycle();
                        JSONArray arr = new JSONArray(); int n = 0;
                        for (org.tensorflow.lite.task.vision.detector.Detection dd : res) {
                            if (dd.getCategories().isEmpty()) continue;
                            String lab = dd.getCategories().get(0).getLabel();
                            String k = "car".equals(lab) ? "car" : ("truck".equals(lab) || "bus".equals(lab)) ? "truck" : "motorcycle".equals(lab) ? "moto" : "bicycle".equals(lab) ? "bike" : "person".equals(lab) ? "person" : null;
                            if (k == null) continue;
                            android.graphics.RectF b = dd.getBoundingBox();
                            float u = (b.left + b.right) / 2f / bw, vb = Math.min(1f, b.bottom / bh), hgt = (b.bottom - b.top) / bh;
                            if (hgt > 0.85f) continue;                                    // caixa do tamanho da imagem: quase sempre a própria lataria
                            float far = Math.max(0f, Math.min(1f, (0.95f - vb) / 0.55f));  // 0 = colado, 1 = longe
                            float x, z;
                            if (tile == 3) { z = 3 + far * 25; x = (u - 0.5f) * (2 + z * 0.9f); }
                            else if (tile == 0) { z = -(3 + far * 20); x = -(u - 0.5f) * (2 + (-z) * 0.9f); }
                            else if (tile == 1) { x = -(1.6f + far * 6); z = (u - 0.5f) * 10; }
                            else { x = 1.6f + far * 6; z = -(u - 0.5f) * 10; }
                            arr.put(new JSONObject().put("id", "t" + tile + "-" + (n++)).put("k", k).put("x", Math.round(x * 10) / 10.0).put("z", Math.round(z * 10) / 10.0)
                                    .put("alert", "moto".equals(k) && (tile == 1 || tile == 2)));
                        }
                        final String js = "window.MVDetect && MVDetect.cam && MVDetect.cam(" + tile + "," + arr + ");";
                        ui.post(() -> { if (pageReady) web.evaluateJavascript(js, null); });
                    }
                    strip[0].recycle();
                    long spent = android.os.SystemClock.elapsedRealtime() - t0;
                    lastDetMs = spent;
                    if (spent < 250) Thread.sleep(250 - spent);                          // no máximo 4 vezes por segundo
                }
            } catch (Throwable t) {
                final String m = t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage());
                ui.post(() -> web.evaluateJavascript("window.onSideCamError && window.onSideCamError('detecção: " + esc(m.length() > 100 ? m.substring(0, 100) : m) + "');", null));
            } finally {
                try { if (det != null) det.close(); } catch (Throwable ignore) { }
                ui.post(() -> { if (pageReady) web.evaluateJavascript("window.MVDetect && MVDetect.cam && MVDetect.cam(-1, []);", null); });
            }
        }, "deteccao");
        detThread.setPriority(Thread.MIN_PRIORITY + 1);
        detThread.start();
    }
    private volatile long lastDetMs = 0;

    private static final class SurfaceTextureHolder { final android.graphics.SurfaceTexture st; SurfaceTextureHolder(android.graphics.SurfaceTexture s) { st = s; } }

    private Class<?> bmmClass(String name) throws ClassNotFoundException { return Bmm.cls(this, name); }

    private int avmCameraId() {
        try {
            java.lang.reflect.Method get = bmmClass("android.hardware.BmmCameraInfo").getDeclaredMethod("getCameraId", String.class);
            get.setAccessible(true);
            for (String tag : new String[]{"pano_h", "pano_l", "byd_apa", "apa"}) {
                Object v = get.invoke(null, tag);
                if (v instanceof Integer && (Integer) v >= 0) return (Integer) v;
            }
        } catch (Throwable ignore) { }
        return 1;
    }

    /** Roda na linha da câmera. */
    private void avmOpen(android.graphics.SurfaceTexture st) {
        if (avmCam != null || (camShown == 0 && !detectActive)) { camOpening = false; return; }
        Object c = null;
        try {
            avmCls = bmmClass("android.hardware.AVMCamera");
            int id = avmCameraId();
            try {
                java.lang.reflect.Constructor<?> k = avmCls.getDeclaredConstructor(int.class); k.setAccessible(true);
                c = k.newInstance(id);
                java.lang.reflect.Method open = avmCls.getDeclaredMethod("open"); open.setAccessible(true);
                Object r = open.invoke(c);
                if (!(r instanceof Boolean) || !(Boolean) r) { c = null; throw new IllegalStateException("a câmera está em uso por outro aplicativo"); }
            } catch (NoSuchMethodException e) {
                java.lang.reflect.Method open = avmCls.getDeclaredMethod("open", int.class); open.setAccessible(true);
                c = open.invoke(null, id);
                if (c == null) throw new IllegalStateException("a câmera não abriu");
            }
            java.lang.reflect.Method add = avmCls.getDeclaredMethod("addPreviewSurface", android.view.Surface.class, int.class); add.setAccessible(true);
            add.invoke(c, new android.view.Surface(st), 0);
            java.lang.reflect.Method start = avmCls.getDeclaredMethod("startPreview"); start.setAccessible(true);
            start.invoke(c);
            avmCam = c; camOpening = false;
            if (camShown == 0 && !detectActive) avmClose();   // não é mais necessária
            else if (detectActive) detectLoopStart();
        } catch (Throwable t) {
            if (c != null) try { java.lang.reflect.Method x = avmCls.getDeclaredMethod("close"); x.setAccessible(true); x.invoke(c); } catch (Throwable ignore) { }
            Throwable cause = t.getCause() != null ? t.getCause() : t;
            final String m = cause.getClass().getSimpleName() + (cause.getMessage() == null ? "" : ": " + cause.getMessage());
            camTestUntil = 0; camOpening = false; detectActive = false;
            ui.post(() -> { camShown = 0; camWant = 0; camBox.setVisibility(View.GONE); if (camBox2 != null) camBox2.setVisibility(View.GONE);
                web.evaluateJavascript("window.onSideCamError && window.onSideCamError('" + esc(m.length() > 120 ? m.substring(0, 120) : m) + "');", null); });
        }
    }

    private void avmClose() {
        Object c = avmCam; avmCam = null;
        if (c == null || avmCls == null) return;
        for (String m : new String[]{"stopPreview", "close"}) {
            try { java.lang.reflect.Method x = avmCls.getDeclaredMethod(m); x.setAccessible(true); x.invoke(c); } catch (Throwable ignore) { }
        }
    }

    // ---------- Comandos de voz ----------

    private void startVoice() {
        stopCloudVoice();   // ela para de falar quando você vai falar
        if (checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.RECORD_AUDIO}, 40);
            voiceResult("__perm__");
            return;
        }
        if (!SpeechRecognizer.isRecognitionAvailable(this)) {
            voiceResult("__unavailable__");
            return;
        }
        try {
            if (speech == null) {
                speech = SpeechRecognizer.createSpeechRecognizer(this);
                speech.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle p) { }
                    @Override public void onBeginningOfSpeech() { }
                    @Override public void onRmsChanged(float v) { }
                    @Override public void onBufferReceived(byte[] b) { }
                    @Override public void onEndOfSpeech() { }
                    @Override public void onPartialResults(Bundle p) { }
                    @Override public void onEvent(int t, Bundle p) { }
                    @Override public void onError(int e) { voiceResult("__none__"); }
                    @Override public void onResults(Bundle results) {
                        ArrayList<String> list = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                        voiceResult(list != null && !list.isEmpty() ? list.get(0) : "__none__");
                    }
                });
            }
            Intent it = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            it.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            it.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
            it.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            speech.startListening(it);
        } catch (Throwable t) {
            voiceResult("__unavailable__");
        }
    }

    private void voiceResult(String text) {
        if (!pageReady) return;
        web.evaluateJavascript("window.onVoiceResult && window.onVoiceResult('" + esc(text) + "');", null);
    }

    // ---------- Música (Spotify e outros) ----------

    private boolean notifAccess() {
        String flat = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return flat != null && flat.contains(getPackageName());
    }

    private MediaController currentController() {
        if (msm == null || !notifAccess()) return null;
        try {
            List<MediaController> list = msm.getActiveSessions(new ComponentName(this, MediaService.class));
            if (list == null || list.isEmpty()) return null;
            MediaController playing = null, spotify = null, first = list.get(0);
            for (MediaController c : list) {
                if ("com.spotify.music".equals(c.getPackageName()) || "com.vivid.music.byd".equals(c.getPackageName())) spotify = c;
                PlaybackState st = c.getPlaybackState();
                if (st != null && st.getState() == PlaybackState.STATE_PLAYING && playing == null) playing = c;
            }
            return spotify != null ? spotify : (playing != null ? playing : first);
        } catch (Throwable t) {
            return null;
        }
    }

    private void pushMedia() {
        MediaController c = currentController();
        if (c == null) {
            lastTrack = "";
            String js = "window.updateMedia && window.updateMedia({have:false,perm:" + notifAccess() + "});";
            web.evaluateJavascript(js, null);
            return;
        }
        MediaMetadata md = c.getMetadata();
        PlaybackState st = c.getPlaybackState();
        String title = md != null ? str(md.getString(MediaMetadata.METADATA_KEY_TITLE)) : "";
        String artist = md != null ? str(md.getString(MediaMetadata.METADATA_KEY_ARTIST)) : "";
        if (artist.isEmpty() && md != null) artist = str(md.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST));
        boolean playing = st != null && st.getState() == PlaybackState.STATE_PLAYING;

        StringBuilder js = new StringBuilder("window.updateMedia && window.updateMedia({have:true,perm:true,playing:")
                .append(playing).append(",title:'").append(esc(title)).append("',artist:'").append(esc(artist)).append("'");
        // Capa só quando a faixa muda, para não pesar.
        String key = title + "|" + artist;
        if (!key.equals(lastTrack)) {
            lastTrack = key;
            String art = artBase64(md);
            if (art != null) js.append(",art:'").append(art).append("'");
        }
        js.append("});");
        web.evaluateJavascript(js.toString(), null);
    }

    private String artBase64(MediaMetadata md) {
        if (md == null) return null;
        Bitmap bmp = md.getBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART);
        if (bmp == null) bmp = md.getBitmap(MediaMetadata.METADATA_KEY_ART);
        if (bmp == null) bmp = md.getBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON);
        if (bmp == null) return null;
        try {
            int sz = 132;
            Bitmap small = Bitmap.createScaledBitmap(bmp, sz, sz, true);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            small.compress(Bitmap.CompressFormat.JPEG, 72, out);
            return "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
        } catch (Throwable t) {
            return null;
        }
    }

    private static String str(String s) {
        return s == null ? "" : s;
    }

    private static String esc(String s) {
        return s.replace("\\", "\\\\").replace("'", "\\'").replace("\n", " ");
    }

    // Volta sozinho: depois de abrir o Spotify pelo MINI VISION, o app retorna à frente passado um tempo.
    private final Runnable returnRun = () -> {
        try {
            android.app.ActivityManager am = (android.app.ActivityManager) getSystemService(ACTIVITY_SERVICE);
            if (am != null) am.moveTaskToFront(getTaskId(), 0);
        } catch (Throwable ignore) { }
        KeepService.openPanel(getApplicationContext(), "volta do Spotify");
    };

    private void scheduleReturn(int seconds) {
        ui.removeCallbacks(returnRun);
        ui.postDelayed(returnRun, Math.max(8, Math.min(120, seconds)) * 1000L);
    }

    // Botões do volante: com o MINI VISION na frente, as teclas de mídia chegam aqui em vez de ir para o Spotify.
    // O app não fica com elas: repassa na hora ao tocador que estiver ativo. A última tecla recebida vai para o Relatório.
    private volatile String lastKey = "nenhuma";

    @Override
    public boolean dispatchKeyEvent(android.view.KeyEvent ev) {
        try {
            int code = ev.getKeyCode();
            if (ev.getAction() == android.view.KeyEvent.ACTION_DOWN && ev.getRepeatCount() == 0)
                lastKey = code + " (" + android.view.KeyEvent.keyCodeToString(code).replace("KEYCODE_", "") + ")";
            boolean media = code == android.view.KeyEvent.KEYCODE_MEDIA_NEXT || code == android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    || code == android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || code == android.view.KeyEvent.KEYCODE_MEDIA_PLAY
                    || code == android.view.KeyEvent.KEYCODE_MEDIA_PAUSE || code == android.view.KeyEvent.KEYCODE_MEDIA_STOP
                    || code == android.view.KeyEvent.KEYCODE_MEDIA_FAST_FORWARD || code == android.view.KeyEvent.KEYCODE_MEDIA_REWIND
                    || code == android.view.KeyEvent.KEYCODE_HEADSETHOOK;
            if (media) {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                if (am != null) { am.dispatchMediaKeyEvent(new android.view.KeyEvent(ev)); return true; }
            }
        } catch (Throwable ignore) { }
        return super.dispatchKeyEvent(ev);
    }

    private void mediaControl(String action) {
        MediaController c = currentController();
        if (c == null) {
            // sem acesso ao tocador (a central não deixa liberar): manda a tecla de mídia, que o Spotify atende
            int code = "next".equals(action) ? android.view.KeyEvent.KEYCODE_MEDIA_NEXT : "prev".equals(action) ? android.view.KeyEvent.KEYCODE_MEDIA_PREVIOUS
                    : "play".equals(action) ? android.view.KeyEvent.KEYCODE_MEDIA_PLAY : "pause".equals(action) ? android.view.KeyEvent.KEYCODE_MEDIA_PAUSE
                    : android.view.KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE;
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_DOWN, code));
                am.dispatchMediaKeyEvent(new android.view.KeyEvent(android.view.KeyEvent.ACTION_UP, code));
            } catch (Throwable ignore) { }
            return;
        }
        MediaController.TransportControls tc = c.getTransportControls();
        PlaybackState st = c.getPlaybackState();
        switch (action) {
            case "toggle":
                if (st != null && st.getState() == PlaybackState.STATE_PLAYING) tc.pause();
                else tc.play();
                break;
            case "play":
                if (st == null || st.getState() != PlaybackState.STATE_PLAYING) tc.play();
                break;
            case "pause":
                if (st != null && st.getState() == PlaybackState.STATE_PLAYING) tc.pause();
                break;
            case "next": tc.skipToNext(); break;
            case "prev": tc.skipToPrevious(); break;
        }
    }

    private void maybeWelcome() {
        if (welcomed || !ttsReady) return;
        welcomed = true;
        // A saudação falada era da primeira versão do app, com a voz do aparelho. Agora as boas-vindas são só na tela;
        // a voz só fala quando o dono chama. (O ajuste antigo "welcome" deixou de valer.)
        if (true) return;
        int h = java.util.Calendar.getInstance().get(java.util.Calendar.HOUR_OF_DAY);
        String g = h >= 5 && h < 12 ? "Bom dia" : (h >= 12 && h < 18 ? "Boa tarde" : "Boa noite");
        // sem fala de boas-vindas: a tela nova recebe o motorista com som próprio, não com a voz do sistema
    }

    private void showAlert(AutomationEngine.Alert a) {
        String t = a.text.replace("'", " ");
        web.evaluateJavascript("window.alertBanner && window.alertBanner('" + t + "','" + a.level + "');", null);
        // a voz dos avisos agora é decidida pela tela (Sistema > Voz nos avisos)
    }

    @Override
    protected void onResume() {
        super.onResume();
        ui.removeCallbacks(returnRun);   // já voltou: cancela a volta automática
        fullscreen();
        // checa atualização ao voltar pro app, no máximo a cada 10 min
        long now = System.currentTimeMillis();
        if (now - lastUpdateCheck > 600000) {
            lastUpdateCheck = now;
            ui.postDelayed(() -> checkForUpdate(false), 3000);
        }
    }

    private long lastUpdateCheck = 0;

    /** Ponte chamada pela interface web. */
    // ------------------------------------------------------------------ atualização pela internet
    private static final String RELEASE_API =
            "https://api.github.com/repos/evanbc298/minivision/releases/latest";

    private void toastUi(String s) {
        ui.post(() -> android.widget.Toast.makeText(this, s, android.widget.Toast.LENGTH_LONG).show());
    }

    void checkForUpdate(boolean userAsked) {
        new Thread(() -> {
            try {
                int cur = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
                HttpURLConnection c = (HttpURLConnection) new URL(RELEASE_API).openConnection();
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setConnectTimeout(8000);
                c.setReadTimeout(8000);
                if (c.getResponseCode() != 200) {
                    if (userAsked) toastUi("Não consegui checar agora.");
                    return;
                }
                StringBuilder sb = new StringBuilder();
                InputStream in = c.getInputStream();
                byte[] buf = new byte[4096];
                int n;
                while ((n = in.read(buf)) > 0) sb.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.UTF_8));
                in.close();
                JSONObject o = new JSONObject(sb.toString());
                String tag = o.optString("tag_name", "");
                int latest = 0;
                try { latest = Integer.parseInt(tag.replaceAll("[^0-9]", "")); } catch (Throwable ignored) { }
                String url = null;
                String vname = o.optString("name", tag);
                JSONArray assets = o.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        if (a.optString("name", "").toLowerCase(Locale.ROOT).endsWith(".apk")) {
                            url = a.optString("browser_download_url", null);
                            break;
                        }
                    }
                }
                final String furl = url;
                final String fv = vname;
                if (latest > cur && furl != null) {
                    ui.post(() -> promptUpdate(fv, furl));
                } else if (userAsked) {
                    toastUi("Você já está na versão mais recente.");
                }
            } catch (Throwable t) {
                if (userAsked) toastUi("Não consegui checar atualização.");
            }
        }).start();
    }

    private void promptUpdate(String vname, String url) {
        try {
            new AlertDialog.Builder(this)
                    .setTitle("Atualização disponível")
                    .setMessage("Nova versão: " + vname + "\n\nBaixar e instalar agora?")
                    .setPositiveButton("Atualizar", (d, w) -> downloadAndInstall(url))
                    .setNegativeButton("Agora não", null)
                    .show();
        } catch (Throwable ignored) {
        }
    }

    private AlertDialog otaDialog;
    private ProgressBar otaBar;
    private TextView otaText;

    private void showOtaProgress() {
        try {
            float d = getResources().getDisplayMetrics().density;
            int pad = (int) (20 * d);
            LinearLayout ll = new LinearLayout(this);
            ll.setOrientation(LinearLayout.VERTICAL);
            ll.setPadding(pad, pad, pad, pad);
            otaText = new TextView(this);
            otaText.setText("Baixando atualização…");
            otaText.setTextColor(0xFFFFFFFF);
            otaText.setTextSize(15);
            ll.addView(otaText);
            otaBar = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
            otaBar.setMax(100);
            otaBar.setIndeterminate(true);
            LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
            lp.topMargin = (int) (14 * d);
            ll.addView(otaBar, lp);
            otaDialog = new AlertDialog.Builder(this)
                    .setTitle("Atualização MINI VISION")
                    .setView(ll)
                    .setCancelable(false)
                    .create();
            otaDialog.show();
        } catch (Throwable ignored) { }
    }

    private void setOtaProgress(int pct) {
        if (otaBar != null) { otaBar.setIndeterminate(false); otaBar.setProgress(pct); }
        if (otaText != null) otaText.setText("Baixando atualização… " + pct + "%");
    }

    private void dismissOta() {
        try { if (otaDialog != null) { otaDialog.dismiss(); otaDialog = null; } } catch (Throwable ignored) { }
    }

    private void otaError(String msg, String url) {
        dismissOta();
        try {
            new AlertDialog.Builder(this)
                    .setTitle("Não deu pra atualizar")
                    .setMessage(msg)
                    .setPositiveButton("Tentar de novo", (d, w) -> downloadAndInstall(url))
                    .setNegativeButton("Fechar", null)
                    .show();
        } catch (Throwable ignored) { }
    }

    private boolean looksLikeApk(File f) {
        try (InputStream s = new FileInputStream(f)) {
            byte[] m = new byte[4];
            int r = s.read(m);
            return r == 4 && m[0] == 'P' && m[1] == 'K' && m[2] == 3 && m[3] == 4;
        } catch (Throwable e) { return false; }
    }

    private void downloadAndInstall(String url) {
        showOtaProgress();
        new Thread(() -> {
            File tmp = new File(getExternalFilesDir(null), "update.part");
            File apk = new File(getExternalFilesDir(null), "update.apk");
            try {
                String cur = url;
                HttpURLConnection c = null;
                int code = 0;
                // segue redirects na mão (GitHub -> CDN release-assets.githubusercontent.com)
                for (int hop = 0; hop < 6; hop++) {
                    c = (HttpURLConnection) new URL(cur).openConnection();
                    c.setInstanceFollowRedirects(false);
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(60000);
                    c.setRequestProperty("Accept", "*/*");
                    code = c.getResponseCode();
                    if (code == 200) break;
                    if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                        String loc = c.getHeaderField("Location");
                        c.disconnect();
                        if (loc == null) { ui.post(() -> otaError("O servidor não indicou onde está o arquivo.", url)); return; }
                        cur = loc;
                        continue;
                    }
                    final int fc = code; c.disconnect();
                    ui.post(() -> otaError("O servidor respondeu " + fc + ". Tente de novo com um sinal melhor.", url));
                    return;
                }
                if (code != 200) { ui.post(() -> otaError("Muitos redirecionamentos. Tente de novo.", url)); return; }

                int total = c.getContentLength();
                InputStream in = c.getInputStream();
                OutputStream out = new FileOutputStream(tmp);
                byte[] buf = new byte[16384];
                int n; long got = 0; int lastPct = -1;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    got += n;
                    if (total > 0) {
                        int pct = (int) (got * 100 / total);
                        if (pct != lastPct) { lastPct = pct; final int p = pct; ui.post(() -> setOtaProgress(p)); }
                    }
                }
                out.close(); in.close(); c.disconnect();

                // valida: APK de verdade começa com PK\x03\x04 e não é um HTML de erro
                if (got < 100000 || !looksLikeApk(tmp)) {
                    tmp.delete();
                    ui.post(() -> otaError("O arquivo veio incompleto (provável sinal fraco na garagem). "
                            + "Tente perto de uma janela ou no Wi‑Fi de casa.", url));
                    return;
                }
                apk.delete();
                tmp.renameTo(apk);
                ui.post(() -> { dismissOta(); installApk(apk); });
            } catch (Throwable t) {
                tmp.delete();
                ui.post(() -> otaError("A conexão caiu durante o download. No sinal fraco da garagem costuma cortar — "
                        + "tente perto de uma janela ou no Wi‑Fi.", url));
            }
        }).start();
    }

    private void installApk(File apk) {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                new AlertDialog.Builder(this)
                        .setTitle("Falta uma permissão (só na 1ª vez)")
                        .setMessage("Pra atualizar sozinho, o MINI VISION precisa de permissão pra instalar apps.\n\n"
                                + "Vou abrir a tela: ligue \"Permitir desta fonte\", volte, e toque Atualizar de novo.")
                        .setPositiveButton("Abrir a permissão", (d, w) ->
                                startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                        Uri.parse("package:" + getPackageName())).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)))
                        .setNegativeButton("Agora não", null)
                        .show();
                return;
            }
            Uri uri = FileProvider.getUriForFile(this, "br.evan.minivision.fileprovider", apk);
            Intent i = new Intent(Intent.ACTION_VIEW);
            i.setDataAndType(uri, "application/vnd.android.package-archive");
            i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
        } catch (Throwable t) {
            toastUi("Não consegui abrir o instalador.");
        }
    }

    // ---------- Assistente (Claude) ----------
    // A chave é digitada pelo dono do carro e fica só nas preferências privadas deste app.
    // ---------- Receber as chaves pelo celular, sem digitar na central ----------
    // Enquanto a janela está aberta, o app atende uma página simples na rede local (a do roteador do celular).
    // A página pede o código de 4 dígitos mostrado na central. Fechou a janela, o atendimento para.
    private java.net.ServerSocket keyServer;

    private void stopKeyServer() {
        try { if (keyServer != null) keyServer.close(); } catch (Throwable ignore) { }
        keyServer = null;
    }

    private static String localAddresses(int port) {
        StringBuilder sb = new StringBuilder();
        try {
            for (java.util.Enumeration<java.net.NetworkInterface> en = java.net.NetworkInterface.getNetworkInterfaces(); en.hasMoreElements(); ) {
                java.net.NetworkInterface ni = en.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (java.util.Enumeration<java.net.InetAddress> ad = ni.getInetAddresses(); ad.hasMoreElements(); ) {
                    java.net.InetAddress a = ad.nextElement();
                    if (a instanceof java.net.Inet4Address) sb.append("http://").append(a.getHostAddress()).append(':').append(port).append('\n');
                }
            }
        } catch (Throwable ignore) { }
        return sb.toString().trim();
    }

    private void receiveKeys() {
        stopKeyServer();
        final int port = 8787;
        final String code = String.valueOf(1000 + new java.security.SecureRandom().nextInt(9000));
        final java.net.ServerSocket srv;
        try { srv = new java.net.ServerSocket(port); keyServer = srv; }
        catch (Throwable t) { new AlertDialog.Builder(this).setMessage("Não consegui abrir o recebimento de chaves nesta central.").setPositiveButton("OK", null).show(); return; }
        String addrs = localAddresses(port);
        // QR code: a câmera do celular abre a página do carro já com o código, sem digitar nada
        android.widget.LinearLayout box = new android.widget.LinearLayout(this);
        box.setOrientation(android.widget.LinearLayout.HORIZONTAL); box.setPadding(40, 24, 40, 8);
        if (!addrs.isEmpty()) {
            String first = addrs.split("\n")[0];
            for (String a : addrs.split("\n")) if (a.contains("//192.168.") || a.contains("//172.") || a.contains("//10.")) { first = a; break; }
            try {
                com.google.zxing.common.BitMatrix bm = new com.google.zxing.qrcode.QRCodeWriter().encode(first + "/?c=" + code, com.google.zxing.BarcodeFormat.QR_CODE, 360, 360);
                android.graphics.Bitmap bmp = android.graphics.Bitmap.createBitmap(360, 360, android.graphics.Bitmap.Config.RGB_565);
                for (int y = 0; y < 360; y++) for (int x = 0; x < 360; x++) bmp.setPixel(x, y, bm.get(x, y) ? 0xFF000000 : 0xFFFFFFFF);
                android.widget.ImageView iv = new android.widget.ImageView(this); iv.setImageBitmap(bmp);
                box.addView(iv, new android.widget.LinearLayout.LayoutParams(360, 360));
            } catch (Throwable ignore) { }
        }
        android.widget.TextView tv = new android.widget.TextView(this); tv.setTextSize(17); tv.setPadding(36, 0, 0, 0);
        tv.setText(addrs.isEmpty() ? "A central não está em nenhuma rede. Conecte-a ao roteador do celular e tente de novo."
                : "1. O carro precisa estar na internet do seu celular.\n\n2. Aponte a câmera do celular para o QR code e abra o link.\n\n3. Toque em \"Enviar as chaves do app\".\n\nSem câmera: abra no navegador do celular\n" + addrs + "\ne use o código " + code + ".\n\nEsta janela fecha sozinha em 5 minutos.");
        box.addView(tv);
        final AlertDialog dlg = new AlertDialog.Builder(this)
                .setTitle("Receber as chaves do celular")
                .setView(box)
                .setNegativeButton("Fechar", null)
                .setOnDismissListener(d -> { if (keyServer == srv) stopKeyServer(); })
                .show();
        ui.postDelayed(() -> { if (dlg.isShowing()) dlg.dismiss(); }, 5 * 60 * 1000);
        new Thread(() -> {
            int wrong = 0;
            while (!srv.isClosed()) {
                try (java.net.Socket sk = srv.accept()) {
                    sk.setSoTimeout(8000);
                    InputStream in = sk.getInputStream();
                    ByteArrayOutputStream head = new ByteArrayOutputStream();
                    int b, st = 0;
                    while (head.size() < 16000 && (b = in.read()) >= 0) {   // lê o cabeçalho até a linha em branco
                        head.write(b);
                        st = (b == '\r' && (st == 0 || st == 2)) ? st + 1 : (b == '\n' && (st == 1 || st == 3)) ? st + 1 : 0;
                        if (st == 4) break;
                    }
                    String h = head.toString("UTF-8");
                    boolean post = h.startsWith("POST ");
                    String msg = "";
                    if (post) {
                        int len = 0;
                        java.util.regex.Matcher m = java.util.regex.Pattern.compile("(?i)content-length:\\s*(\\d+)").matcher(h);
                        if (m.find()) len = Math.min(8000, Integer.parseInt(m.group(1)));
                        byte[] body = new byte[len]; int got = 0;
                        while (got < len) { int n = in.read(body, got, len - got); if (n < 0) break; got += n; }
                        java.util.Map<String, String> f = new java.util.HashMap<>();
                        for (String kv : new String(body, 0, got, "UTF-8").split("&")) {
                            int eq = kv.indexOf('=');
                            if (eq > 0) f.put(java.net.URLDecoder.decode(kv.substring(0, eq), "UTF-8"), java.net.URLDecoder.decode(kv.substring(eq + 1), "UTF-8").trim());
                        }
                        if (!code.equals(f.get("codigo"))) {
                            msg = "Código errado. Confira o número na tela do carro.";
                            if (++wrong >= 5) { ui.post(dlg::dismiss); }
                        } else {
                            String ck = f.get("claude"), ok = f.get("openai");
                            SharedPreferences.Editor ed = prefs.edit(); int n = 0;
                            if (ck != null && !ck.isEmpty()) { ed.putString("claudeKey", ck); n++; }
                            if (ok != null && !ok.isEmpty()) { ed.putString("openaiKey", ok); n++; }
                            final String which = ((ck != null && !ck.isEmpty()) ? "Claude" : "") + ((ck != null && !ck.isEmpty() && ok != null && !ok.isEmpty()) ? " e " : "") + ((ok != null && !ok.isEmpty()) ? "OpenAI (voz)" : "");
                            // confere se ficou mesmo gravado antes de responder
                            boolean saved = n > 0 && ed.commit() && (ck == null || ck.isEmpty() || ck.equals(prefs.getString("claudeKey", ""))) && (ok == null || ok.isEmpty() || ok.equals(prefs.getString("openaiKey", "")));
                            msg = n == 0 ? "Nenhuma chave foi preenchida." : saved ? "Pronto: " + which + " guardada(s) no carro. Pode fechar esta página." : "O carro recebeu, mas não conseguiu gravar. Tente de novo.";
                            if (saved) ui.post(() -> {
                                android.widget.Toast.makeText(PanelActivity.this, "Chaves recebidas: " + which, android.widget.Toast.LENGTH_LONG).show();
                                dlg.dismiss();
                                web.evaluateJavascript("window.onAssistantKey && window.onAssistantKey(); window.onVoiceKey && window.onVoiceKey();", null);
                            });
                        }
                    }
                    String qc = ""; { java.util.regex.Matcher qm = java.util.regex.Pattern.compile("[?&]c=(\\d{4})").matcher(h.split("\r\n")[0]); if (qm.find()) qc = qm.group(1); }
                    String hostHdr = ""; { java.util.regex.Matcher hm = java.util.regex.Pattern.compile("(?i)\r\nhost:\\s*([0-9.]+)").matcher(h); if (hm.find()) hostHdr = hm.group(1); }
                    String appBtn = (qc.isEmpty() || hostHdr.isEmpty() || !msg.isEmpty()) ? "" : "<p><a href='intent://chaves?h=" + hostHdr + "&c=" + qc + "#Intent;scheme=minivision;package=br.evan.minivision;end' style='display:inline-block;font-size:19px;padding:14px 28px;border-radius:26px;background:#3e6ae1;color:#fff;text-decoration:none'>Enviar as chaves do app</a></p>"
                            + "<p style='color:#9aa0a8'>Usa as chaves que você já colou no MINI VISION deste celular. Se preferir, cole abaixo.</p><hr style='border:0;border-top:1px solid #2a2e34;margin:22px 0'>";
                    String page = "<!doctype html><html lang=pt-BR><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'>"
                            + "<title>MINI VISION</title><body style='font-family:sans-serif;background:#0c0d0f;color:#f2f3f5;padding:22px;max-width:520px;margin:auto'>"
                            + "<h2 style='font-weight:400'>MINI VISION · chaves</h2>"
                            + (msg.isEmpty() ? "" : "<p style='padding:12px;border-radius:10px;background:#1c2430'>" + msg + "</p>") + appBtn
                            + "<form method=post action='/'><p>Código mostrado no carro<br><input name=codigo inputmode=numeric maxlength=4 value='" + qc + "' style='font-size:22px;width:120px;padding:8px'></p>"
                            + "<p>Chave do Claude (opcional)<br><input name=claude type=password autocomplete=off style='width:100%;padding:10px'></p>"
                            + "<p>Chave da OpenAI, para a voz (opcional)<br><input name=openai type=password autocomplete=off style='width:100%;padding:10px'></p>"
                            + "<p><button style='font-size:18px;padding:12px 26px;border-radius:24px;border:0;background:#3e6ae1;color:#fff'>Enviar para o carro</button></p></form></body></html>";
                    byte[] out = page.getBytes("UTF-8");
                    OutputStream o = sk.getOutputStream();
                    o.write(("HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: " + out.length + "\r\nConnection: close\r\n\r\n").getBytes("UTF-8"));
                    o.write(out); o.flush();
                } catch (Throwable t) {
                    if (srv.isClosed()) break;
                }
            }
        }, "chaves").start();
    }

    /** No celular: manda as chaves já guardadas aqui para o carro, que está com "Receber do celular" aberto. Só pede o código. */
    private void sendKeysToCar() {
        final String ck = prefs.getString("claudeKey", ""), ok = prefs.getString("openaiKey", "");
        if (ck.isEmpty() && ok.isEmpty()) {
            new AlertDialog.Builder(this).setMessage("Este aparelho ainda não tem nenhuma chave guardada para enviar.").setPositiveButton("OK", null).show();
            return;
        }
        final android.widget.EditText in = new android.widget.EditText(this);
        in.setInputType(android.text.InputType.TYPE_CLASS_NUMBER);
        in.setHint("Código de 4 dígitos da tela do carro");
        new AlertDialog.Builder(this)
                .setTitle("Enviar as chaves para o carro")
                .setMessage("No carro, abra Controles → Sistema → \"Receber do celular\". O carro precisa estar na internet deste celular. Digite aqui o código que aparecer lá.")
                .setView(in)
                .setPositiveButton("Enviar", (d, w) -> {
                    final String code = in.getText().toString().trim();
                    final AlertDialog wait = new AlertDialog.Builder(this).setMessage("Procurando o carro na rede…").setCancelable(false).show();
                    new Thread(() -> {
                        final String res = pushKeys(code, ck, ok);
                        ui.post(() -> { wait.dismiss(); new AlertDialog.Builder(this).setMessage(res).setPositiveButton("OK", null).show(); });
                    }, "enviar-chaves").start();
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    /** Procura na rede local quem está atendendo na porta das chaves e entrega. Devolve o texto para mostrar. */
    private String pushKeys(String code, String claudeKey, String openaiKey) { return pushKeys(code, claudeKey, openaiKey, null); }

    /** O QR code do carro abre o app do celular aqui: entrega direto no endereço que veio no código. */
    private void handleKeyLink(android.content.Intent it) {
        android.net.Uri u = it == null ? null : it.getData();
        if (u == null || !"minivision".equals(u.getScheme()) || !"chaves".equals(u.getHost())) return;
        final String h = u.getQueryParameter("h"), c = u.getQueryParameter("c");
        it.setData(null);
        if (h == null || c == null || !h.matches("(10|172|192)\\.[0-9.]{5,13}") || !c.matches("\\d{4}")) return;   // só endereço de rede local
        final String ck = prefs.getString("claudeKey", ""), ok = prefs.getString("openaiKey", "");
        if (ck.isEmpty() && ok.isEmpty()) { new AlertDialog.Builder(this).setMessage("Este celular ainda não tem nenhuma chave guardada. Cole a chave em Controles → Sistema e aponte a câmera para o QR code de novo.").setPositiveButton("OK", null).show(); return; }
        final String have = (ck.isEmpty() ? "" : "Claude") + (!ck.isEmpty() && !ok.isEmpty() ? " e " : "") + (ok.isEmpty() ? "" : "OpenAI (voz)");
        new AlertDialog.Builder(this).setTitle("Enviar as chaves para o carro").setMessage("Este celular tem: " + have + ".\n\nEnviar para o carro agora?")
                .setPositiveButton("Enviar", (d, w) -> {
                    final AlertDialog wait = new AlertDialog.Builder(this).setMessage("Enviando…").setCancelable(false).show();
                    new Thread(() -> { final String res = pushKeys(c, ck, ok, h); ui.post(() -> { wait.dismiss(); new AlertDialog.Builder(this).setMessage(res).setPositiveButton("OK", null).show(); }); }, "enviar-chaves").start();
                }).setNegativeButton("Cancelar", null).show();
    }

    @Override
    protected void onNewIntent(android.content.Intent intent) { super.onNewIntent(intent); setIntent(intent); handleKeyLink(intent); }

    private String pushKeys(String code, String claudeKey, String openaiKey, String direct) {
        final int port = 8787;
        final java.util.List<String> bases = new ArrayList<>();
        try {
            for (java.util.Enumeration<java.net.NetworkInterface> en = java.net.NetworkInterface.getNetworkInterfaces(); en.hasMoreElements(); ) {
                java.net.NetworkInterface ni = en.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (java.util.Enumeration<java.net.InetAddress> ad = ni.getInetAddresses(); ad.hasMoreElements(); ) {
                    java.net.InetAddress a = ad.nextElement();
                    if (!(a instanceof java.net.Inet4Address) || !a.isSiteLocalAddress()) continue;
                    String ip = a.getHostAddress();
                    bases.add(ip.substring(0, ip.lastIndexOf('.') + 1) + "|" + ip);
                }
            }
        } catch (Throwable ignore) { }
        if (bases.isEmpty() && direct == null) return "Este celular não está roteando internet nem em uma rede local. Ligue o roteador do celular, conecte o carro e tente de novo.";
        final java.util.concurrent.atomic.AtomicReference<String> found = new java.util.concurrent.atomic.AtomicReference<>();
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(48);
        if (direct != null) found.set(direct);
        else for (String b : bases) {
            final String base = b.substring(0, b.indexOf('|')), self = b.substring(b.indexOf('|') + 1);
            for (int i = 1; i < 255; i++) {
                final String host = base + i;
                if (host.equals(self)) continue;
                pool.execute(() -> {
                    if (found.get() != null) return;
                    try (java.net.Socket sk = new java.net.Socket()) {
                        sk.connect(new java.net.InetSocketAddress(host, port), 450);
                        found.compareAndSet(null, host);
                    } catch (Throwable ignore) { }
                });
            }
        }
        pool.shutdown();
        try { pool.awaitTermination(12, java.util.concurrent.TimeUnit.SECONDS); } catch (InterruptedException ignore) { }
        String host = found.get();
        if (host == null) return "Não achei o carro na rede. Confira se ele está na internet deste celular e com a janela \"Receber do celular\" aberta.";
        HttpURLConnection c = null;
        try {
            String body = "codigo=" + java.net.URLEncoder.encode(code, "UTF-8") + "&claude=" + java.net.URLEncoder.encode(claudeKey, "UTF-8")
                    + "&openai=" + java.net.URLEncoder.encode(openaiKey, "UTF-8");
            c = (HttpURLConnection) new URL("http://" + host + ":" + port + "/").openConnection();
            c.setRequestMethod("POST"); c.setConnectTimeout(4000); c.setReadTimeout(8000); c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes("UTF-8")); }
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            try (InputStream is = c.getInputStream()) { byte[] buf = new byte[4096]; int n; while ((n = is.read(buf)) > 0) bo.write(buf, 0, n); }
            String page = bo.toString("UTF-8");
            if (page.contains("Pronto:")) return "Chaves entregues e gravadas no carro: " + (claudeKey.isEmpty() ? "" : "Claude") + (!claudeKey.isEmpty() && !openaiKey.isEmpty() ? " e " : "") + (openaiKey.isEmpty() ? "" : "OpenAI (voz)") + ".";
            if (page.contains("não conseguiu gravar")) return "O carro recebeu, mas não conseguiu gravar. Tente de novo.";
            if (page.contains("Código errado")) return "Código errado. Confira o número na tela do carro e tente de novo.";
            return "O carro respondeu, mas não confirmou o recebimento.";
        } catch (Throwable t) {
            return "Achei o carro, mas a entrega falhou: " + (t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage());
        } finally {
            if (c != null) c.disconnect();
        }
    }

    // ---------- Conversa em tempo real (OpenAI Realtime, por WebRTC) ----------
    // O app pede aqui uma chave de uso único, que vale por pouco tempo; é ela que vai para a tela. A chave de verdade não sai daqui.
    private String realtimeSecret(String key, String context, String name) throws Exception {
        JSONArray tools = new JSONArray();
        JSONArray src = new JSONArray(ASSISTANT_TOOLS);
        for (int i = 0; i < src.length(); i++) {
            JSONObject s = src.getJSONObject(i);
            tools.put(new JSONObject().put("type", "function").put("name", s.getString("name")).put("description", s.getString("description")).put("parameters", s.getJSONObject("input_schema")));
        }
        tools.put(new JSONObject().put("type", "function").put("name", "estado_do_carro").put("description", "Lê o estado atual do carro (bateria, autonomia, velocidade, portas, pneus, clima, onde está, rota). Use antes de responder qualquer pergunta sobre o carro.").put("parameters", new JSONObject().put("type", "object").put("properties", new JSONObject())));
        tools.put(new JSONObject().put("type", "function").put("name", "encerrar_conversa").put("description", "Encerra a conversa quando o motorista se despedir ou disser que era só isso.").put("parameters", new JSONObject().put("type", "object").put("properties", new JSONObject())));
        String who = (name == null || name.trim().isEmpty()) ? "a assistente de bordo" : name.trim() + ", a assistente de bordo";
        String instr = "Você é " + who + " do MINI VISION, no BYD Dolphin Mini do Evan. Fale sempre em português do Brasil, com voz feminina, calorosa e natural, em ritmo de conversa. "
                + "Ele costuma estar dirigindo: responda em uma ou duas frases curtas, direto ao ponto, sem listas. "
                + "Para qualquer pergunta sobre o carro, chame antes a ferramenta estado_do_carro; o resumo abaixo é só o ponto de partida. "
                + "Você pode controlar a música, abrir aplicativos e traçar rotas pelas ferramentas; ao usar uma, diga em uma frase o que fez. "
                + "Você não controla o carro (ar, travas, vidros, direção) e nunca diga que fez algo nele. "
                + "Você não tem dados de trânsito ao vivo: se perguntarem, diga isso e ofereça abrir o Maps ou o Waze. "
                + "Se não souber, diga que não sabe em vez de supor. Quando ele se despedir, despeça-se em uma frase e chame encerrar_conversa. "
                + "Estado do carro ao começar (JSON): " + (context == null ? "{}" : context);
        // Duas tentativas por modelo: a primeira com o ajuste para carro (microfone longe da boca, ruído de cabine, e a fala
        // dela não se interrompe com barulho); se o serviço recusar esse ajuste, vai sem ele.
        String[] models = {"gpt-realtime-2.1-mini", "gpt-realtime-2.1-mini", "gpt-realtime-2.1"};
        String lastErr = "falhou";
        for (int mi = 0; mi < models.length; mi++) {
            String model = models[mi];
            boolean tuned = mi == 0;
            HttpURLConnection c = null;
            try {
                JSONObject audio = new JSONObject().put("output", new JSONObject().put("voice", prefs.getString("openaiVoice", "marin")));
                if (tuned) audio.put("input", new JSONObject()
                        .put("noise_reduction", new JSONObject().put("type", "far_field"))
                        .put("turn_detection", new JSONObject().put("type", "server_vad").put("threshold", 0.72).put("prefix_padding_ms", 300)
                                .put("silence_duration_ms", 650).put("create_response", true).put("interrupt_response", false)));
                JSONObject session = new JSONObject().put("type", "realtime").put("model", model)
                        .put("audio", audio)
                        .put("instructions", instr).put("tools", tools);
                c = (HttpURLConnection) new URL("https://api.openai.com/v1/realtime/client_secrets").openConnection();
                c.setRequestMethod("POST"); c.setConnectTimeout(8000); c.setReadTimeout(15000); c.setDoOutput(true);
                c.setRequestProperty("Authorization", "Bearer " + key);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = c.getOutputStream()) { o.write(new JSONObject().put("session", session).toString().getBytes("UTF-8")); }
                int code = c.getResponseCode();
                ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[4096]; int n;
                try (InputStream is = code == 200 ? c.getInputStream() : c.getErrorStream()) { if (is != null) while ((n = is.read(b)) > 0 && bo.size() < 60000) bo.write(b, 0, n); }
                JSONObject j = new JSONObject(bo.size() == 0 ? "{}" : bo.toString("UTF-8"));
                if (code == 200) { String v = j.optString("value", ""); if (!v.isEmpty()) return v; lastErr = "resposta sem chave"; continue; }
                JSONObject e = j.optJSONObject("error");
                lastErr = code == 401 ? "chave da OpenAI recusada" : code == 429 ? "sem crédito ou limite atingido na OpenAI" : (e != null ? e.optString("message", "erro " + code) : "erro " + code);
                if (code == 401 || code == 429) break;   // trocar de modelo não resolve
            } finally { if (c != null) c.disconnect(); }
        }
        throw new RuntimeException(lastErr.length() > 140 ? lastErr.substring(0, 140) : lastErr);
    }

    private String keyProbe(String url, String key, boolean claude) {
        if (key.isEmpty()) return "sem chave neste aparelho";
        HttpURLConnection c = null;
        try {
            JSONObject body = claude
                    ? new JSONObject().put("model", "claude-haiku-5-5").put("max_tokens", 1).put("messages", new JSONArray().put(new JSONObject().put("role", "user").put("content", "oi")))
                    : new JSONObject().put("model", "gpt-4o-mini-tts").put("voice", prefs.getString("openaiVoice", "marin")).put("input", "oi").put("response_format", "mp3");
            c = (HttpURLConnection) new URL(url).openConnection();
            c.setRequestMethod("POST"); c.setConnectTimeout(8000); c.setReadTimeout(20000); c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            if (claude) { c.setRequestProperty("x-api-key", key); c.setRequestProperty("anthropic-version", "2023-06-01"); }
            else c.setRequestProperty("Authorization", "Bearer " + key);
            try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes("UTF-8")); }
            int code = c.getResponseCode();
            if (code == 200) return "funcionando";
            String msg = "";
            try (InputStream es = c.getErrorStream()) {
                if (es != null) { ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[2048]; int n; while ((n = es.read(b)) > 0 && bo.size() < 6000) bo.write(b, 0, n);
                    JSONObject e = new JSONObject(bo.toString("UTF-8")).optJSONObject("error"); if (e != null) msg = e.optString("message", ""); }
            } catch (Throwable ignore) { }
            if (msg.length() > 110) msg = msg.substring(0, 110);
            return (code == 401 ? "chave recusada (apagada ou errada)" : code == 429 ? "sem crédito ou limite atingido" : code == 403 ? "chave sem permissão para este serviço" : "erro " + code) + (msg.isEmpty() ? "" : " · " + msg);
        } catch (java.net.UnknownHostException e) { return "sem internet";
        } catch (Throwable t) { return "falhou: " + (t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage());
        } finally { if (c != null) c.disconnect(); }
    }

    // ---------- Voz natural (serviço de voz da OpenAI) ----------
    private android.media.MediaPlayer voicePlayer;
    private volatile int voiceSeq = 0;
    private static final String VOICE_STYLE = "Fale em português do Brasil, com voz feminina, calorosa e natural, em ritmo de conversa, "
            + "como uma assistente simpática dentro do carro. Sem tom de locução nem de leitura.";

    private void askVoiceKey() {
        final android.widget.EditText in = new android.widget.EditText(this);
        in.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        in.setHint("sk-...");
        new AlertDialog.Builder(this)
                .setTitle("Chave da OpenAI (voz natural)")
                .setMessage("Cole a chave criada em platform.openai.com. Ela fica guardada só neste aparelho e é usada apenas para gerar a voz.")
                .setView(in)
                .setPositiveButton("Salvar", (d, w) -> {
                    String k = in.getText().toString().trim();
                    if (!k.isEmpty()) prefs.edit().putString("openaiKey", k).apply();
                    web.evaluateJavascript("window.onVoiceKey && window.onVoiceKey();", null);
                    if (!k.isEmpty()) cloudSpeak(k, "Oi! Agora eu falo assim com você.");
                })
                .setNeutralButton("Remover", (d, w) -> {
                    prefs.edit().remove("openaiKey").apply();
                    web.evaluateJavascript("window.onVoiceKey && window.onVoiceKey();", null);
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    private void stopCloudVoice() {
        voiceSeq++;
        try { if (voicePlayer != null) { voicePlayer.release(); voicePlayer = null; } } catch (Throwable ignore) { }
        voicePlaying = false;
    }

    /** Gera a fala na nuvem, guarda num arquivo temporário e toca. Se falhar, fica em silêncio e avisa na tela. */
    // A fala sai em pedaços: a primeira frase é pedida sozinha e começa a tocar assim que chega, enquanto o resto é preparado.
    private File[] voiceFiles = new File[0];
    private boolean[] voiceReady = new boolean[0];
    private int voiceNext = 0;
    private boolean voicePlaying = false;

    private static List<String> splitSpeech(String text) {
        List<String> out = new ArrayList<>();
        String s = text.trim();
        if (s.length() > 1500) s = s.substring(0, 1500);
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("^(.{12,}?[.!?…])\\s+(.{12,})$", java.util.regex.Pattern.DOTALL).matcher(s);
        if (m.find()) { out.add(m.group(1)); out.add(m.group(2)); } else out.add(s);
        return out;
    }

    private void cloudSpeak(final String key, final String text) {
        final int seq = ++voiceSeq;
        final List<String> parts = splitSpeech(text);
        ui.post(() -> {
            if (seq != voiceSeq) return;
            try { if (voicePlayer != null) { voicePlayer.release(); voicePlayer = null; } } catch (Throwable ignore) { }
            voiceFiles = new File[parts.size()]; voiceReady = new boolean[parts.size()]; voiceNext = 0; voicePlaying = false;
            for (int k = 0; k < parts.size(); k++) { final int idx = k; new Thread(() -> cloudFetch(key, parts.get(idx), seq, idx), "voz-" + idx).start(); }
        });
    }

    private void cloudFetch(String key, String text, final int seq, final int idx) {
        HttpURLConnection c = null;
        try {
            JSONObject body = new JSONObject().put("model", "gpt-4o-mini-tts")
                    .put("voice", prefs.getString("openaiVoice", "marin"))
                    .put("input", text)
                    .put("instructions", VOICE_STYLE).put("response_format", "mp3");
            c = (HttpURLConnection) new URL("https://api.openai.com/v1/audio/speech").openConnection();
            c.setRequestMethod("POST"); c.setConnectTimeout(8000); c.setReadTimeout(30000); c.setDoOutput(true);
            c.setRequestProperty("Authorization", "Bearer " + key);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes("UTF-8")); }
            int code = c.getResponseCode();
            if (code != 200) {
                String msg = "erro " + code;
                try (InputStream es = c.getErrorStream()) {
                    if (es != null) {
                        ByteArrayOutputStream bo = new ByteArrayOutputStream(); byte[] b = new byte[2048]; int n;
                        while ((n = es.read(b)) > 0 && bo.size() < 6000) bo.write(b, 0, n);
                        JSONObject e = new JSONObject(bo.toString("UTF-8")).optJSONObject("error");
                        if (e != null) msg = e.optString("message", msg);
                    }
                } catch (Throwable ignore) { }
                throw new RuntimeException(code == 401 ? "chave da OpenAI recusada" : code == 429 ? "sem crédito ou limite atingido na OpenAI" : msg);
            }
            final File f = new File(getCacheDir(), "voz-" + (seq % 3) + "-" + idx + ".mp3");
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(f)) {
                byte[] b = new byte[8192]; int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
            }
            ui.post(() -> { if (seq != voiceSeq || idx >= voiceFiles.length) return; voiceFiles[idx] = f; voiceReady[idx] = true; playNextVoice(seq); });
        } catch (Throwable t) {
            final String m = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
            ui.post(() -> { if (seq != voiceSeq) return; if (idx < voiceReady.length) { voiceFiles[idx] = null; voiceReady[idx] = true; playNextVoice(seq); }
                if (idx == 0) web.evaluateJavascript("window.onVoiceError && window.onVoiceError('" + esc(m.length() > 140 ? m.substring(0, 140) : m) + "');", null); });
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Toca o próximo pedaço, se já chegou; chamado quando um pedaço chega e quando o anterior termina. */
    private void playNextVoice(final int seq) {
        if (seq != voiceSeq || voicePlaying) return;
        final android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
        while (voiceNext < voiceFiles.length && voiceReady[voiceNext] && voiceFiles[voiceNext] == null) voiceNext++;   // pedaço que falhou: pula
        if (voiceNext >= voiceFiles.length) { if (am != null) am.abandonAudioFocus(null); return; }
        if (!voiceReady[voiceNext]) return;
        final File f = voiceFiles[voiceNext++];
        try {
            if (voicePlayer != null) { voicePlayer.release(); voicePlayer = null; }
            final android.media.MediaPlayer mp = new android.media.MediaPlayer();
            mp.setAudioAttributes(new android.media.AudioAttributes.Builder()
                    .setUsage(android.media.AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
                    .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build());
            mp.setDataSource(f.getAbsolutePath());
            mp.prepare();
            // abaixa a música enquanto ela fala e devolve o volume ao terminar
            if (am != null) am.requestAudioFocus(null, android.media.AudioManager.STREAM_MUSIC, android.media.AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            mp.setOnCompletionListener(p -> { try { p.release(); } catch (Throwable ignore) { } if (voicePlayer == p) voicePlayer = null; voicePlaying = false; playNextVoice(seq); });
            voicePlayer = mp; voicePlaying = true;
            mp.start();
        } catch (Throwable t) {
            voicePlaying = false;
            web.evaluateJavascript("window.onVoiceError && window.onVoiceError('não consegui tocar o áudio');", null);
        }
    }

    private void acReport(AcControl.Result r) {
        try {
            final String js = "window.onAcResult && window.onAcResult(" + new JSONObject().put("sent", r.sent).put("ok", r.obeyed).put("detail", r.detail) + ");";
            ui.post(() -> web.evaluateJavascript(js, null));
        } catch (Throwable ignore) { }
    }

    /** Procura câmeras por outros caminhos além da lista normal do Android. Só abre e fecha; não grava nada. */
    @SuppressWarnings("deprecation")
    private String cameraProbe() {
        final StringBuilder sb = new StringBuilder();
        try { sb.append("Câmeras pelo caminho antigo: ").append(android.hardware.Camera.getNumberOfCameras()).append('\n'); }
        catch (Throwable t) { sb.append("Câmeras pelo caminho antigo: erro ").append(t.getClass().getSimpleName()).append('\n'); }
        try {
            final android.hardware.camera2.CameraManager cm = (android.hardware.camera2.CameraManager) getSystemService(CAMERA_SERVICE);
            final String[] res = new String[10];
            final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(10);
            for (int i = 0; i < 10; i++) {
                final int n = i;
                try {
                    cm.openCamera(String.valueOf(i), new android.hardware.camera2.CameraDevice.StateCallback() {
                        @Override public void onOpened(android.hardware.camera2.CameraDevice c) { res[n] = "ABRIU"; try { c.close(); } catch (Throwable ignore) { } latch.countDown(); }
                        @Override public void onDisconnected(android.hardware.camera2.CameraDevice c) { if (res[n] == null) res[n] = "desconectou"; try { c.close(); } catch (Throwable ignore) { } latch.countDown(); }
                        @Override public void onError(android.hardware.camera2.CameraDevice c, int e) { res[n] = "erro " + e; try { c.close(); } catch (Throwable ignore) { } latch.countDown(); }
                    }, ui);
                } catch (IllegalArgumentException e) { res[n] = "não existe"; latch.countDown(); }
                catch (SecurityException e) { res[n] = "sem permissão"; latch.countDown(); }
                catch (Throwable t) { res[n] = t.getClass().getSimpleName(); latch.countDown(); }
            }
            latch.await(2500, java.util.concurrent.TimeUnit.MILLISECONDS);
            sb.append("Abrir câmera à força, de 0 a 9: ");
            for (int i = 0; i < 10; i++) sb.append(i).append('=').append(res[i] == null ? "sem resposta" : res[i]).append(i < 9 ? ", " : "\n");
        } catch (Throwable t) { sb.append("Abrir câmera à força: erro ").append(t.getClass().getSimpleName()).append('\n'); }
        try {
            String[] dev = new File("/dev").list();
            StringBuilder v = new StringBuilder();
            if (dev != null) for (String d : dev) if (d.startsWith("video")) v.append(d).append(new File("/dev/" + d).canRead() ? "(lê) " : "(fechado) ");
            sb.append("Entradas de vídeo do sistema: ").append(dev == null ? "lista fechada" : v.length() == 0 ? "nenhuma visível" : v.toString()).append('\n');
        } catch (Throwable t) { sb.append("Entradas de vídeo: erro ").append(t.getClass().getSimpleName()).append('\n'); }
        return sb.toString();
    }

    /** O caminho que os apps de câmera para BYD usam: a classe de câmera 360 da própria BYD e o ADB local. Só lista; não abre nada. */
    private String avmProbe() {
        StringBuilder sb = new StringBuilder();
        // 1) procura as classes de câmera da BYD nos arquivos do sistema
        List<String> found = new ArrayList<>();
        try {
            for (String d : new String[]{"/system/framework", "/system_ext/framework", "/vendor/framework", "/product/framework"}) {
                File[] files = new File(d).listFiles();
                if (files == null) continue;
                for (File f : files) {
                    if (!f.getName().toLowerCase(Locale.ROOT).endsWith(".jar")) continue;
                    try {
                        @SuppressWarnings("deprecation") dalvik.system.DexFile dex = new dalvik.system.DexFile(f.getAbsolutePath());
                        for (java.util.Enumeration<String> en = dex.entries(); en.hasMoreElements(); ) {
                            String c = en.nextElement(), low = c.toLowerCase(Locale.ROOT);
                            if ((low.contains("avmcamera") || low.contains("bmmcamera") || low.contains("apaviewpoint")) && !c.contains("$") && found.size() < 14) found.add(c + " [" + f.getName() + "]");
                        }
                        dex.close();
                    } catch (Throwable ignore) { }
                }
            }
        } catch (Throwable ignore) { }
        sb.append("CÂMERA 360 DA BYD, classes: ").append(found.isEmpty() ? "nenhuma nos arquivos do sistema" : android.text.TextUtils.join("; ", found)).append('\n');
        // 2) a classe principal carrega dentro do app? quais funções tem?
        for (String name : new String[]{"com.byd.avmcamera.AVMCamera", "android.hardware.AVMCamera", "android.hardware.BmmCamera"}) {
            try {
                Class<?> c = Class.forName(name);
                StringBuilder m = new StringBuilder();
                for (java.lang.reflect.Constructor<?> k : c.getDeclaredConstructors()) m.append("novo(").append(k.getParameterTypes().length).append(") ");
                for (java.lang.reflect.Method x : c.getDeclaredMethods()) {
                    if (!java.lang.reflect.Modifier.isPublic(x.getModifiers()) || x.getName().contains("$")) continue;
                    m.append(x.getName()).append('(');
                    Class<?>[] pt = x.getParameterTypes();
                    for (int i = 0; i < pt.length; i++) m.append(i > 0 ? "," : "").append(pt[i].getSimpleName());
                    m.append(") ");
                    if (m.length() > 900) { m.append("…"); break; }
                }
                sb.append(name).append(": CARREGA · ").append(m).append('\n');
            } catch (ClassNotFoundException e) { sb.append(name).append(": não existe\n"); }
            catch (Throwable t) { sb.append(name).append(": erro ").append(t.getClass().getSimpleName()).append('\n'); }
        }
        // 3) ADB local, que é por onde esses apps ganham acesso
        try {
            String on = Settings.Global.getString(getContentResolver(), "adb_enabled"), port = "?";
            try { port = String.valueOf(Class.forName("android.os.SystemProperties").getMethod("get", String.class, String.class).invoke(null, "service.adb.tcp.port", "")); } catch (Throwable ignore) { }
            boolean open = false;
            try (java.net.Socket sk = new java.net.Socket()) { sk.connect(new java.net.InetSocketAddress("127.0.0.1", 5555), 400); open = true; } catch (Throwable ignore) { }
            sb.append("ADB: ligado ").append("1".equals(on) ? "sim" : "não (" + on + ")").append(" · porta de rede ").append(port.isEmpty() ? "nenhuma" : port).append(" · atende em 5555 ").append(open ? "SIM" : "não").append('\n');
        } catch (Throwable t) { sb.append("ADB: erro ").append(t.getClass().getSimpleName()).append('\n'); }
        return sb.toString();
    }

    private void askClaudeKey() {
        final android.widget.EditText in = new android.widget.EditText(this);
        in.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_VARIATION_PASSWORD);
        in.setHint("sk-ant-...");
        new AlertDialog.Builder(this)
                .setTitle("Chave da API do Claude")
                .setMessage("Cole a chave criada em platform.claude.com. Ela fica guardada só neste aparelho.")
                .setView(in)
                .setPositiveButton("Salvar", (d, w) -> {
                    String k = in.getText().toString().trim();
                    if (!k.isEmpty()) prefs.edit().putString("claudeKey", k).apply();
                    web.evaluateJavascript("window.onAssistantKey && window.onAssistantKey();", null);
                })
                .setNeutralButton("Remover", (d, w) -> {
                    prefs.edit().remove("claudeKey").apply();
                    web.evaluateJavascript("window.onAssistantKey && window.onAssistantKey();", null);
                })
                .setNegativeButton("Cancelar", null)
                .show();
    }

    private void assistantReply(String text) {
        ui.post(() -> web.evaluateJavascript(
                "window.onAssistantReply && window.onAssistantReply(" + JSONObject.quote(text) + ");", null));
    }

    /** Uma pergunta, uma resposta curta. O assistente só informa: daqui não sai nenhum comando para o carro. */
    private void claudeAsk(String key, String question, String context) {
        HttpURLConnection c = null;
        try {
            JSONObject body = new JSONObject();
            body.put("model", "claude-haiku-5-5");
            body.put("max_tokens", 220);
            body.put("system", "Você é o assistente de bordo do MINI VISION, no BYD Dolphin Mini do motorista. "
                    + "Responda em português do Brasil, em no máximo duas frases curtas: ele está dirigindo e a resposta será falada. "
                    + "Você só informa. Não controla o carro e nunca diga que fez alguma ação nele. "
                    + "Se a resposta não estiver nos dados, diga que não sabe. Sem listas e sem formatação. "
                    + "Estado atual do carro e do trajeto (JSON): " + (context == null ? "{}" : context));
            JSONArray msgs = new JSONArray();
            msgs.put(new JSONObject().put("role", "user").put("content", question));
            body.put("messages", msgs);

            c = (HttpURLConnection) new URL("https://api.anthropic.com/v1/messages").openConnection();
            c.setConnectTimeout(8000);
            c.setReadTimeout(20000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("content-type", "application/json");
            c.setRequestProperty("x-api-key", key);
            c.setRequestProperty("anthropic-version", "2023-06-01");
            try (OutputStream os = c.getOutputStream()) {
                os.write(body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            }
            int code = c.getResponseCode();
            InputStream is = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
            ByteArrayOutputStream bo = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while (is != null && (n = is.read(buf)) > 0) bo.write(buf, 0, n);
            if (code == 401 || code == 403) { assistantReply("A chave do Claude não foi aceita. Confira em Sistema."); return; }
            if (code < 200 || code >= 300) { assistantReply("O Claude não respondeu agora. Tente de novo em instantes."); return; }
            JSONArray content = new JSONObject(bo.toString("UTF-8")).optJSONArray("content");
            String text = "";
            for (int i = 0; content != null && i < content.length(); i++) {
                JSONObject part = content.optJSONObject(i);
                if (part != null && "text".equals(part.optString("type"))) { text = part.optString("text"); break; }
            }
            assistantReply(text.isEmpty() ? "Não consegui uma resposta agora." : text.trim());
        } catch (Throwable t) {
            assistantReply("Sem conexão com o Claude agora.");
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /** Ferramentas que o assistente pode pedir. São só do aplicativo (música, apps, rota): nenhuma toca no carro. */
    private static final String ASSISTANT_TOOLS = "["
            + "{\"name\":\"controlar_musica\",\"description\":\"Controla a música que está tocando no aparelho (Spotify e outros).\","
            + "\"input_schema\":{\"type\":\"object\",\"properties\":{\"acao\":{\"type\":\"string\",\"enum\":[\"tocar\",\"pausar\",\"proxima\",\"anterior\"]}},\"required\":[\"acao\"]}},"
            + "{\"name\":\"abrir_app\",\"description\":\"Abre um aplicativo instalado.\","
            + "\"input_schema\":{\"type\":\"object\",\"properties\":{\"app\":{\"type\":\"string\",\"enum\":[\"spotify\",\"maps\",\"waze\",\"youtube\",\"whatsapp\",\"telefone\"]}},\"required\":[\"app\"]}},"
            + "{\"name\":\"navegar_para\",\"description\":\"Traça uma rota no mapa do MINI VISION até um endereço ou lugar. Use o nome do lugar com a cidade quando souber.\","
            + "\"input_schema\":{\"type\":\"object\",\"properties\":{\"destino\":{\"type\":\"string\"}},\"required\":[\"destino\"]}},"
            + "{\"name\":\"encerrar_rota\",\"description\":\"Encerra a rota em andamento.\",\"input_schema\":{\"type\":\"object\",\"properties\":{}}}"
            + "]";

    /** Conversa com memória curta e ferramentas. Se o modelo pedido não estiver disponível, tenta o seguinte. */
    private void claudeChat(String key, String question, String context, String historyJson, String model) {
        String[] chain = { model == null || model.isEmpty() ? "claude-fable-5-2" : model, "claude-sonnet-5-5", "claude-haiku-5-5" };
        for (int attempt = 0; attempt < chain.length; attempt++) {
            if (attempt > 0 && chain[attempt].equals(chain[0])) continue;
            HttpURLConnection c = null;
            try {
                JSONObject body = new JSONObject();
                body.put("model", chain[attempt]);
                body.put("max_tokens", 260);
                body.put("system", "Você é o assistente de bordo do MINI VISION, no BYD Dolphin Mini do Evan. "
                        + "Se o JSON trouxer nome_do_assistente, esse é o seu nome: atenda por ele e, se for nome feminino, fale de si no feminino. "
                        + "Converse em português do Brasil, de forma natural e direta. Ele costuma estar dirigindo e a resposta pode ser falada: "
                        + "responda em uma ou duas frases curtas, sem listas e sem formatação, e comece pela resposta em si, sem repetir a pergunta. "
                        + "Você enxerga o estado do carro, onde ele está, a rota e a previsão do tempo no JSON abaixo. "
                        + "Você pode controlar a música, abrir aplicativos e traçar rotas pelas ferramentas; ao usar uma, diga também em uma frase o que fez. "
                        + "Você não controla o carro (ar, travas, vidros, direção) e nunca diga que fez algo nele. "
                        + "Você não tem dados de trânsito ao vivo: se perguntarem, diga isso e ofereça abrir o Maps ou o Waze. "
                        + "Se a resposta não estiver nos dados, diga que não sabe em vez de supor. "
                        + "Estado atual (JSON): " + (context == null ? "{}" : context));
                JSONArray msgs = new JSONArray();
                try {
                    JSONArray h = historyJson == null ? new JSONArray() : new JSONArray(historyJson);
                    for (int i = 0; i < h.length(); i++) {
                        JSONObject m = h.optJSONObject(i);
                        if (m == null) continue;
                        String role = m.optString("role"), text = m.optString("content");
                        if (text.isEmpty() || !("user".equals(role) || "assistant".equals(role))) continue;
                        msgs.put(new JSONObject().put("role", role).put("content", text));
                    }
                } catch (Throwable ignore) { }
                msgs.put(new JSONObject().put("role", "user").put("content", question));
                body.put("messages", msgs);
                body.put("tools", new JSONArray(ASSISTANT_TOOLS));

                c = (HttpURLConnection) new URL("https://api.anthropic.com/v1/messages").openConnection();
                c.setConnectTimeout(8000);
                c.setReadTimeout(45000);
                c.setRequestMethod("POST");
                c.setDoOutput(true);
                c.setRequestProperty("content-type", "application/json");
                c.setRequestProperty("x-api-key", key);
                c.setRequestProperty("anthropic-version", "2023-06-01");
                try (OutputStream os = c.getOutputStream()) {
                    os.write(body.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                }
                int code = c.getResponseCode();
                InputStream is = code >= 200 && code < 300 ? c.getInputStream() : c.getErrorStream();
                ByteArrayOutputStream bo = new ByteArrayOutputStream();
                byte[] buf = new byte[4096];
                int n;
                while (is != null && (n = is.read(buf)) > 0) bo.write(buf, 0, n);
                String raw = bo.toString("UTF-8");
                if (code == 401) { assistantReply("A chave do Claude não foi aceita. Confira em Sistema."); return; }
                if (code == 404 || code == 403 || (code == 400 && raw.contains("model"))) continue;   // modelo indisponível: tenta o próximo
                if (code == 400 && raw.contains("credit")) { assistantReply("O saldo da API do Claude acabou. Veja o Console."); return; }
                if (code == 429 || code == 529) { if (attempt + 1 < chain.length) continue; assistantReply("O Claude está ocupado agora. Tente de novo em instantes."); return; }
                if (code < 200 || code >= 300) { assistantReply("O Claude não respondeu agora. Tente de novo em instantes."); return; }
                JSONArray content = new JSONObject(raw).optJSONArray("content");
                StringBuilder text = new StringBuilder();
                JSONArray tools = new JSONArray();
                for (int i = 0; content != null && i < content.length(); i++) {
                    JSONObject part = content.optJSONObject(i);
                    if (part == null) continue;
                    if ("text".equals(part.optString("type"))) text.append(part.optString("text")).append(' ');
                    else if ("tool_use".equals(part.optString("type")))
                        tools.put(new JSONObject().put("name", part.optString("name")).put("input", part.optJSONObject("input")));
                }
                final String js = "window.onAssistantResult && window.onAssistantResult("
                        + new JSONObject().put("text", text.toString().trim()).put("tools", tools).put("model", chain[attempt]).toString() + ");";
                ui.post(() -> web.evaluateJavascript(js, null));
                return;
            } catch (Throwable t) {
                assistantReply("Sem conexão com o Claude agora.");
                return;
            } finally {
                if (c != null) c.disconnect();
            }
        }
        assistantReply("Nenhum modelo do Claude respondeu agora.");
    }

    private final class Bridge {

        @android.webkit.JavascriptInterface
        public boolean askAssistant2(String question, String context, String historyJson, String model) {
            final String key = prefs.getString("claudeKey", "");
            if (key.isEmpty() || question == null || question.trim().isEmpty()) return false;
            new Thread(() -> claudeChat(key, question, context, historyJson, model), "claude").start();
            return true;
        }

        /** Vozes em português instaladas no aparelho, para o dono escolher em Sistema. */
        @android.webkit.JavascriptInterface
        public String listVoices() {
            JSONArray out = new JSONArray();
            try {
                if (!ttsReady) return "[]";
                android.speech.tts.Voice cur = tts.getVoice();
                for (android.speech.tts.Voice v : tts.getVoices()) {
                    Locale l = v.getLocale();
                    if (l == null || !"pt".equals(l.getLanguage()) || !"BR".equals(l.getCountry())) continue;
                    if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) continue;
                    out.put(new JSONObject().put("name", v.getName()).put("online", v.isNetworkConnectionRequired())
                            .put("quality", v.getQuality()).put("on", cur != null && cur.getName().equals(v.getName())));
                }
            } catch (Throwable ignore) { }
            return out.toString();
        }

        @android.webkit.JavascriptInterface
        public void setVoice(String name) {
            try {
                for (android.speech.tts.Voice v : tts.getVoices()) {
                    if (!v.getName().equals(name)) continue;
                    tts.setVoice(v);
                    prefs.edit().putString("ttsVoice", name).apply();
                    tts.speak("Oi, Evan. Esta é a minha voz.", TextToSpeech.QUEUE_FLUSH, null, "sample");
                    break;
                }
            } catch (Throwable ignore) { }
        }

        @android.webkit.JavascriptInterface
        public void mediaPlay() { ui.post(() -> mediaControl("play")); }

        @android.webkit.JavascriptInterface
        public void mediaPause() { ui.post(() -> mediaControl("pause")); }

        @android.webkit.JavascriptInterface
        public boolean realtimeToken(final String context, final String name) {
            final String key = prefs.getString("openaiKey", "");
            if (key.isEmpty()) return false;
            new Thread(() -> {
                String out;
                try { out = new JSONObject().put("value", realtimeSecret(key, context, name)).toString(); }
                catch (Throwable t) { try { out = new JSONObject().put("error", t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage()).toString(); } catch (Throwable t2) { out = "{}"; } }
                final String js = "window.onRealtimeToken && window.onRealtimeToken(" + out + ");";
                ui.post(() -> web.evaluateJavascript(js, null));
            }, "tempo-real").start();
            return true;
        }

        @android.webkit.JavascriptInterface
        public String keyInfo() {   // só o final de cada chave, para conferir celular e carro sem expor a chave
            try {
                String ck = prefs.getString("claudeKey", ""), ok = prefs.getString("openaiKey", "");
                return new JSONObject().put("claude", ck.isEmpty() ? "" : "…" + ck.substring(Math.max(0, ck.length() - 4)))
                        .put("openai", ok.isEmpty() ? "" : "…" + ok.substring(Math.max(0, ok.length() - 4))).toString();
            } catch (Throwable t) { return "{}"; }
        }

        /** Testa as duas chaves de verdade (um pedido mínimo a cada serviço) e devolve o resultado em palavras. */
        @android.webkit.JavascriptInterface
        public void testKeys() {
            new Thread(() -> {
                final String c = keyProbe("https://api.anthropic.com/v1/messages", prefs.getString("claudeKey", ""), true);
                final String o = keyProbe("https://api.openai.com/v1/audio/speech", prefs.getString("openaiKey", ""), false);
                ui.post(() -> { try { web.evaluateJavascript("window.onKeyTest && window.onKeyTest(" + new JSONObject().put("claude", c).put("openai", o) + ");", null); } catch (Throwable ignore) { } });
            }, "teste-chaves").start();
        }

        @android.webkit.JavascriptInterface
        public boolean hasAssistantKey() { return !prefs.getString("claudeKey", "").isEmpty(); }

        @android.webkit.JavascriptInterface
        public void setAssistantKey() { ui.post(PanelActivity.this::askClaudeKey); }

        /** Devolve false quando não há chave: a tela então responde sozinha, só com os dados do carro. */
        @android.webkit.JavascriptInterface
        public boolean askAssistant(String question, String context) {
            final String key = prefs.getString("claudeKey", "");
            if (key.isEmpty() || question == null || question.trim().isEmpty()) return false;
            new Thread(() -> claudeAsk(key, question, context), "claude").start();
            return true;
        }

        @android.webkit.JavascriptInterface
        public void openDiagnostic() {
            startActivity(new Intent(PanelActivity.this, DiagnosticActivity.class));
        }

        /** Situação de cada liberação, para a tela mostrar com clareza. */
        /** Última posição conhecida (do sistema ou a última que o app viu), para traçar rota antes de o GPS pegar sinal. "lat,lon,idadeEmMinutos" ou "". */
        @android.webkit.JavascriptInterface
        public void setReturnSeconds(int s) { prefs.edit().putInt("backMusicSec", Math.max(8, Math.min(120, s))).apply(); }

        @android.webkit.JavascriptInterface
        public int getReturnSeconds() { return prefs.getInt("backMusicSec", 20); }

        @android.webkit.JavascriptInterface
        public String autoInfo() {   // última vez que o app se abriu sozinho, e por qual aviso da central
            return prefs.getString("autoLast", "");
        }

        /** Liga ou desliga o MINI VISION como opção de tela inicial da central e abre a escolha do sistema. */
        @android.webkit.JavascriptInterface
        public boolean setHome(final boolean on) {
            try {
                getPackageManager().setComponentEnabledSetting(new android.content.ComponentName(PanelActivity.this, "br.evan.minivision.HomeAlias"),
                        on ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                prefs.edit().putBoolean("homeOn", on).apply();
                if (on) ui.postDelayed(() -> {
                    try { startActivity(new Intent(android.provider.Settings.ACTION_HOME_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
                    catch (Throwable t1) { try { startActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Throwable ignore) { } }
                }, 600);
                return true;
            } catch (Throwable t) { return false; }
        }

        @android.webkit.JavascriptInterface
        public boolean isHome() {
            try {
                android.content.pm.ResolveInfo ri = getPackageManager().resolveActivity(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), PackageManager.MATCH_DEFAULT_ONLY);
                return ri != null && ri.activityInfo != null && getPackageName().equals(ri.activityInfo.packageName);
            } catch (Throwable t) { return false; }
        }

        @android.webkit.JavascriptInterface
        public boolean homeOn() { return prefs.getBoolean("homeOn", false); }

        @android.webkit.JavascriptInterface
        public String gpsStatus() { try { return gpsStatusText(); } catch (Throwable t) { return "erro"; } }

        @android.webkit.JavascriptInterface
        public String lastPos() {
            try {
                Location best = null;
                if (checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    LocationManager lm = (LocationManager) getSystemService(LOCATION_SERVICE);
                    for (String prov : new String[]{LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER, LocationManager.PASSIVE_PROVIDER}) {
                        try { Location l = lm.getLastKnownLocation(prov); if (l != null && (best == null || l.getTime() > best.getTime())) best = l; } catch (Throwable ignore) { }
                    }
                }
                if (best != null) return best.getLatitude() + "," + best.getLongitude() + "," + Math.max(0, (System.currentTimeMillis() - best.getTime()) / 60000);
                int la = prefs.getInt("lastLat", 0), lo = prefs.getInt("lastLon", 0);
                if (la != 0 || lo != 0) return (la / 1e6) + "," + (lo / 1e6) + ",-1";
            } catch (Throwable ignore) { }
            return "";
        }

        @android.webkit.JavascriptInterface
        public String permStatus() {
            try {
                return new JSONObject()
                        .put("gps", checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)
                        .put("camera", checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
                        .put("mic", checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED)
                        .put("musica", notifAccess())
                        .put("carro", reader != null && reader.isReady()).toString();
            } catch (Throwable t) { return "{}"; }
        }

        /** Um relatório curto, para caber numa foto: tudo que falta saber sobre câmeras, Spotify e ar. */
        @android.webkit.JavascriptInterface
        public String report() {
            StringBuilder sb = new StringBuilder();
            try {
                sb.append("Android ").append(android.os.Build.VERSION.RELEASE).append(" · ").append(android.os.Build.MANUFACTURER).append(' ').append(android.os.Build.MODEL).append('\n');
                sb.append("Abriu sozinho pela última vez: ").append(prefs.getString("autoLast", "nunca")).append("\n");
                sb.append("Última tecla recebida (volante): ").append(lastKey).append("\n");
                sb.append("GPS: ").append(gpsStatusText()).append("\n");
                sb.append("Liberações: GPS ").append(checkSelfPermission(android.Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ? "sim" : "NÃO")
                        .append(" · câmera ").append(checkSelfPermission(android.Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED ? "sim" : "NÃO")
                        .append(" · microfone ").append(checkSelfPermission(android.Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED ? "sim" : "NÃO")
                        .append(" · música ").append(notifAccess() ? "sim" : "NÃO").append('\n');
            } catch (Throwable t) { sb.append("Liberações: erro ").append(t).append('\n'); }
            try {
                android.hardware.camera2.CameraManager cm = (android.hardware.camera2.CameraManager) getSystemService(CAMERA_SERVICE);
                String[] ids = cm.getCameraIdList();
                sb.append("CÂMERAS que o app enxerga: ").append(ids.length).append(' ').append(java.util.Arrays.toString(ids)).append('\n');
            } catch (Throwable t) { sb.append("CÂMERAS: erro ").append(t.getClass().getSimpleName()).append(' ').append(t.getMessage()).append('\n'); }
            sb.append(cameraProbe());
            sb.append(avmProbe());
            try {
                PackageManager pm = getPackageManager();
                sb.append("SPOTIFY: abre pelo ícone ").append(pm.getLaunchIntentForPackage("com.spotify.music") != null ? "sim" : "NÃO");
                try { sb.append(" · instalado versão ").append(pm.getPackageInfo("com.spotify.music", 0).versionName); } catch (Throwable t) { sb.append(" · pacote com.spotify.music NÃO encontrado"); }
                sb.append('\n').append("Apps de música/mapa: ");
                int n = 0;
                for (android.content.pm.ApplicationInfo ai : pm.getInstalledApplications(0)) {
                    String label = String.valueOf(pm.getApplicationLabel(ai)), low = (label + " " + ai.packageName).toLowerCase(Locale.ROOT);
                    if (low.contains("spotify") || low.contains("music") || low.contains("música") || low.contains("maps") || low.contains("waze") || low.contains("youtube") || low.contains("radio") || low.contains("media")) {
                        sb.append(label).append(" (").append(ai.packageName).append("), "); n++;
                    }
                }
                if (n == 0) sb.append("nenhum visível");
                sb.append('\n');
            } catch (Throwable t) { sb.append("Apps: erro ").append(t.getClass().getSimpleName()).append('\n'); }
            try {
                AcControl ac = new AcControl(reader == null ? null : reader.acDevice());
                sb.append("COMANDOS DO AR: ");
                if (!ac.available()) sb.append("aparelho de ar não encontrado");
                else for (String c : ac.commands()) sb.append(c).append("; ");
                sb.append('\n');
            } catch (Throwable t) { sb.append("Ar: erro ").append(t.getClass().getSimpleName()).append('\n'); }
            return sb.toString();
        }

        /** "Exibir sobre outros apps": é o que o Android 10 exige para um app se abrir sozinho. */
        @android.webkit.JavascriptInterface
        public boolean canOverlay() { try { return Settings.canDrawOverlays(PanelActivity.this); } catch (Throwable t) { return false; } }

        @android.webkit.JavascriptInterface
        public void askOverlay() {
            try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getPackageName()))); }
            catch (Throwable t) { try { startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION)); } catch (Throwable ignore) { } }
        }

        @android.webkit.JavascriptInterface
        public void askPerms() { ui.post(PanelActivity.this::askRuntimePerms); }

        @android.webkit.JavascriptInterface
        public void openAppPerms() {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Throwable ignore) { }
        }

        @android.webkit.JavascriptInterface
        public void openCameraTest() {
            startActivity(new Intent(PanelActivity.this, DiagnosticActivity.class).putExtra("mode", "cameras"));
        }

        /** Apps de mídia/navegação que a central tem, para o rodapé e para o diagnóstico (nome|pacote por linha). */
        @android.webkit.JavascriptInterface
        public String listApps() {
            StringBuilder sb = new StringBuilder();
            try {
                Intent q = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
                for (android.content.pm.ResolveInfo r : getPackageManager().queryIntentActivities(q, 0)) {
                    sb.append(String.valueOf(r.loadLabel(getPackageManager())).replace('|', ' ').replace('\n', ' ')).append('|').append(r.activityInfo.packageName).append('\n');
                }
            } catch (Throwable ignore) { }
            return sb.toString();
        }

        @android.webkit.JavascriptInterface
        public void openSettings() {
            startActivity(new Intent(PanelActivity.this, SettingsActivity.class));
        }

        @android.webkit.JavascriptInterface
        public int devices() {
            return reader.deviceCount();
        }

        /** Volta para a tela antiga só nesta sessão; ao reabrir o app, a nova estrutura carrega de novo. */
        @android.webkit.JavascriptInterface
        public void oldPanel() {
            ui.post(() -> web.loadUrl("https://appassets.androidplatform.net/assets/panel/index.html"));
        }

        @android.webkit.JavascriptInterface
        public boolean getBool(String key, boolean def) {
            return prefs.getBoolean(key, def);
        }

        @android.webkit.JavascriptInterface
        public boolean setBool(String key, boolean v) {
            if (!"sideCam".equals(key) && !"sideCamSwap".equals(key) && !"autoStart".equals(key) && !"detectOn".equals(key) && !"backMusic".equals(key) && !"rearWithSide".equals(key) && !"rearMirror".equals(key) && !"doorWatch".equals(key)) return false;   // só estes ajustes
            if ("autoStart".equals(key)) { if (v) KeepService.start(PanelActivity.this); else stopService(new Intent(PanelActivity.this, KeepService.class)); }
            prefs.edit().putBoolean(key, v).apply();
            return true;
        }

        @android.webkit.JavascriptInterface
        public int getInt(String key, int def) {
            return prefs.getInt(key, def);
        }

        @android.webkit.JavascriptInterface
        public void mediaToggle() { ui.post(() -> mediaControl("toggle")); }

        @android.webkit.JavascriptInterface
        public void mediaNext() { ui.post(() -> mediaControl("next")); }

        @android.webkit.JavascriptInterface
        public void mediaPrev() { ui.post(() -> mediaControl("prev")); }

        @android.webkit.JavascriptInterface
        public boolean openSpotify() {
            // na central da BYD o Spotify que abre é a edição própria dela; o pacote comum não tem tela inicial lá
            boolean ok = openApp("com.vivid.music.byd") || openApp("com.spotify.music");
            // abre já tocando: se o sistema deixa controlar a música, manda tocar logo depois de abrir
            if (ok) ui.postDelayed(() -> mediaControl("play"), 1800);
            if (ok && prefs.getBoolean("backMusic", true)) scheduleReturn(prefs.getInt("backMusicSec", 20));
            return ok;
        }

        /** O app está instalado e pode ser aberto? A barra de baixo só mostra os que existem. */
        @android.webkit.JavascriptInterface
        public boolean hasApp(String pkg) {
            try {
                if (pkg == null) return false;
                if (getPackageManager().getLaunchIntentForPackage(pkg) != null) return true;
                // sem ícone de tela inicial: só serve se declarar alguma tela principal
                return !getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).setPackage(pkg), 0).isEmpty();
            } catch (Throwable t) { return false; }
        }

        @android.webkit.JavascriptInterface
        public boolean canDial() {
            try { return new Intent(Intent.ACTION_DIAL).resolveActivity(getPackageManager()) != null; } catch (Throwable t) { return false; }
        }

        @android.webkit.JavascriptInterface
        public boolean openApp(String pkg) {
            try {
                Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
                if (i == null) {   // sem ícone de tela inicial: abre a primeira tela principal que o app declarar
                    java.util.List<android.content.pm.ResolveInfo> l = getPackageManager().queryIntentActivities(new Intent(Intent.ACTION_MAIN).setPackage(pkg), 0);
                    if (!l.isEmpty()) i = new Intent(Intent.ACTION_MAIN).setClassName(pkg, l.get(0).activityInfo.name);
                }
                if (i != null) {
                    i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(i);
                    return true;
                }
            } catch (Throwable ignored) {
            }
            return false;
        }

        @android.webkit.JavascriptInterface
        public void navigateTo(double lat, double lon, String label) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW,
                        android.net.Uri.parse("google.navigation:q=" + lat + "," + lon + "&mode=d"));
                i.setPackage(getPackageManager().getLaunchIntentForPackage("com.google.android.apps.maps") != null ? "com.google.android.apps.maps" : "app.morphe.android.apps.maps");
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
            } catch (Throwable t) {
                try {
                    Intent g = new Intent(Intent.ACTION_VIEW,
                            android.net.Uri.parse("geo:" + lat + "," + lon + "?q=" + lat + "," + lon
                                    + "(" + (label == null ? "Destino" : android.net.Uri.encode(label)) + ")"));
                    g.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(g);
                } catch (Throwable ignored) {
                }
            }
        }

        @android.webkit.JavascriptInterface
        public void checkUpdate() { checkForUpdate(true); }

        @android.webkit.JavascriptInterface
        public void startVoice() { ui.post(PanelActivity.this::startVoice); }

        /** Na ré, baixa o volume da música do aparelho pela metade; ao sair, devolve o volume de antes. Não é comando do carro. */
        @android.webkit.JavascriptInterface
        public boolean duckMusic(final boolean on) {
            try {
                android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                if (am == null) return false;
                int cur = am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC);
                if (on) {
                    if (duckedFrom >= 0 || cur <= 1) return true;
                    duckedFrom = cur;
                    am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, Math.max(1, cur / 2), 0);
                } else if (duckedFrom >= 0) {
                    // só devolve se ninguém mexeu no volume enquanto estava baixo
                    if (cur == Math.max(1, duckedFrom / 2)) am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, duckedFrom, 0);
                    duckedFrom = -1;
                }
                return true;
            } catch (Throwable t) { return false; }
        }

        // ---------- Ar-condicionado: os únicos comandos que o app envia ao carro (ligar, desligar, ventilação) ----------
        // Só por toque do motorista ou pedido falado. Testados no carro do Evan em 19/12, em P.
        @android.webkit.JavascriptInterface
        public boolean acFan(final int delta) {
            if (reader == null || !reader.isReady() || (delta != 1 && delta != -1)) return false;
            bg.post(() -> acReport(new AcControl(reader.acDevice()).fan(delta)));
            return true;
        }

        /** O que já foi confirmado no carro pelo teste do Diagnóstico: só isso ganha botão. */
        @android.webkit.JavascriptInterface
        public String acCaps() {
            try { return new JSONObject().put("power", prefs.getBoolean("acPowerOk", false)).put("comp", prefs.getBoolean("acCompOk", false)).put("temp", prefs.getInt("acTempFmt", -1) >= 0).toString(); }
            catch (Throwable t) { return "{}"; }
        }

        @android.webkit.JavascriptInterface
        public boolean acComp(final boolean on) {
            if (reader == null || !reader.isReady() || !prefs.getBoolean("acCompOk", false)) return false;
            bg.post(() -> acReport(new AcControl(reader.acDevice()).compressor(on)));
            return true;
        }

        @android.webkit.JavascriptInterface
        public boolean acTemp(final int delta) {
            final int fmt = prefs.getInt("acTempFmt", -1);
            if (reader == null || !reader.isReady() || fmt < 0 || (delta != 1 && delta != -1)) return false;
            bg.post(() -> acReport(new AcControl(reader.acDevice()).temperature(delta, fmt)));
            return true;
        }

        // ---------- Ajustes da tela guardados no aparelho (nome da assistente, preferências), para não se perderem ----------
        @android.webkit.JavascriptInterface
        public String storeAll() {
            try {
                JSONObject o = new JSONObject();
                for (Map.Entry<String, ?> e : getSharedPreferences("minivision_tela", MODE_PRIVATE).getAll().entrySet())
                    if (e.getValue() instanceof String) o.put(e.getKey(), e.getValue());
                return o.toString();
            } catch (Throwable t) { return "{}"; }
        }

        @android.webkit.JavascriptInterface
        public void storeSet(String k, String v) {
            if (k == null || !k.startsWith("mv") || k.length() > 40) return;
            SharedPreferences.Editor ed = getSharedPreferences("minivision_tela", MODE_PRIVATE).edit();
            if (v == null) ed.remove(k); else if (v.length() < 20000) ed.putString(k, v);
            ed.apply();
        }

        @android.webkit.JavascriptInterface
        public boolean acPower(final boolean on) {
            if (reader == null || !reader.isReady()) return false;
            bg.post(() -> acReport(new AcControl(reader.acDevice()).power(on)));
            return true;
        }

        @android.webkit.JavascriptInterface
        public void sideCamTest(final String side) { ui.post(() -> { final char s2 = "R".equals(side) ? 'R' : 'L'; camTestUntil = System.currentTimeMillis() + 6000; camWant = s2; camOffAt = camTestUntil; sideCamApply(s2);
            ui.postDelayed(() -> { if (System.currentTimeMillis() >= camTestUntil) { camWant = 0; sideCamApply((char) 0); } }, 6200); }); }

        @android.webkit.JavascriptInterface
        public int detectMs() { return (int) lastDetMs; }

        @android.webkit.JavascriptInterface
        public void sendKeys() { ui.post(PanelActivity.this::sendKeysToCar); }

        @android.webkit.JavascriptInterface
        public void receiveKeys() { ui.post(PanelActivity.this::receiveKeys); }

        @android.webkit.JavascriptInterface
        public boolean hasVoiceKey() { return !prefs.getString("openaiKey", "").isEmpty(); }

        @android.webkit.JavascriptInterface
        public void setVoiceKey() { ui.post(PanelActivity.this::askVoiceKey); }

        @android.webkit.JavascriptInterface
        public String getCloudVoice() { return prefs.getString("openaiVoice", "marin"); }

        @android.webkit.JavascriptInterface
        public void setCloudVoice(String name) {
            if (name == null || !name.matches("[a-z]{3,12}")) return;
            prefs.edit().putString("openaiVoice", name).apply();
            String k = prefs.getString("openaiKey", "");
            if (!k.isEmpty()) cloudSpeak(k, "Oi! Esta é a minha voz. Que tal?");
        }

        @android.webkit.JavascriptInterface
        public void stopSpeak() { ui.post(() -> { stopCloudVoice(); try { if (ttsReady) tts.stop(); } catch (Throwable ignore) { } }); }

        @android.webkit.JavascriptInterface
        public void speak(String text) {
            final String vk = prefs.getString("openaiKey", "");
            if (!vk.isEmpty() && text != null && !text.trim().isEmpty()) { cloudSpeak(vk, text); return; }
            if (ttsReady && prefs.getBoolean("voice", true) && text != null) {
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "cmd");
            }
        }

        @android.webkit.JavascriptInterface
        public boolean dial() {
            try {
                startActivity(new Intent(Intent.ACTION_DIAL).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
                return true;
            } catch (Throwable ignored) {
                return false;
            }
        }

        @android.webkit.JavascriptInterface
        public void openNotifAccess() {
            try {
                startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS));
            } catch (Throwable t) {
                startActivity(new Intent(Settings.ACTION_SETTINGS));
            }
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (camBox != null) { camWant = 0; detectActive = false; sideCamApply((char) 0); }   // saiu da tela: solta a câmera
    }

    @Override
    protected void onDestroy() {
        stopKeyServer();
        stopCloudVoice();
        running = false;
        if (bgThread != null) bgThread.quitSafely();
        if (tts != null) {
            tts.shutdown();
        }
        if (speech != null) {
            speech.destroy();
        }
        if (web != null) {
            web.loadUrl("about:blank");
            web.destroy();
        }
        super.onDestroy();
    }
}
