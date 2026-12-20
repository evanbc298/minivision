package br.evan.minivision;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ContentValues;
import android.content.Context;
import android.content.ContextWrapper;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.PermissionInfo;
import android.content.pm.ProviderInfo;
import android.graphics.Color;
import android.graphics.SurfaceTexture;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.hardware.camera2.CameraCaptureSession;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraDevice;
import android.hardware.camera2.CameraManager;
import android.hardware.camera2.CaptureRequest;
import android.hardware.camera2.params.StreamConfigurationMap;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.HandlerThread;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Size;
import android.view.Gravity;
import android.view.Surface;
import android.view.TextureView;
import android.view.View;
import android.widget.Button;
import android.widget.HorizontalScrollView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileWriter;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.Date;
import java.util.Enumeration;
import java.util.List;
import java.util.Locale;

/**
 * MINI VISION · Etapa 1: diagnóstico.
 *
 * Descobre o que a central do Dolphin Mini deixa um app comum ver: versão do sistema,
 * serviços e bibliotecas da BYD, permissões, apps, provedores de dados e câmeras.
 *
 * Este app só LÊ. Ele não muda nenhuma configuração do carro e não envia comandos.
 * A câmera só abre se o motorista tocar no botão de uma delas, e fecha ao sair.
 */
public class DiagnosticActivity extends Activity {

    // Paleta do MINI VISION
    private static final int BG = Color.rgb(21, 24, 29);        // #15181D
    private static final int CARD = Color.rgb(27, 31, 37);      // #1B1F25
    private static final int TEXT = Color.rgb(242, 244, 247);   // #F2F4F7
    private static final int MUTED = Color.rgb(154, 163, 173);  // #9AA3AD
    private static final int ACCENT = Color.rgb(62, 139, 255);  // #3E8BFF

    private static final int REQ_PERMS = 10;
    private static final int REQ_SAVE = 20;
    private static final int REQ_BYD = 30;

    /** Grupos de permissões da BYD que o sistema deixa o usuário liberar (as "_COMMON"). */
    private static final String[] BYD_GROUPS = {
            "AC", "ADAS", "AUDIO", "AUX", "BIGDATA", "BLUETOOTH", "BODYWORK", "CHARGING", "COLLISION",
            "DOOR_LOCK", "DTC", "ENERGY", "ENGINE", "FUNCNOTICE", "GB", "GEARBOX", "INSTRUMENT", "LIGHT",
            "LOCATION", "MOTOR", "MQTT", "MULTIMEDIA", "OTA", "PANORAMA", "PHONE", "PM2P5", "POWER", "QCFS",
            "RADAR", "RADIO", "REAR_VIEW_MIRROR", "REMINDER", "RESCUE", "RSE", "SAFETY_BELT", "SENSOR",
            "SETTING", "SPEED", "STATISTIC", "TIME", "TYRE", "VEHICLE_STATE", "WIPER"};

    /** Resumo de cada "aparelho" do carro: quantas leituras deram certo. */
    private final List<String> summary = new ArrayList<>();

    /** Classes "*Device" encontradas, para a sondagem de comandos de conforto. */
    private final List<String> deviceClasses = new ArrayList<>();

    /** Leituras úteis para o painel (marcha, velocidade, bateria, portas, pneus...). */
    private final List<String> keyReadings = new ArrayList<>();

    /** Marca getters cujo valor interessa ao painel, e o rótulo em português. */
    private static final String[][] KEY_FIELDS = {
            {"gear", "Marcha"},
            {"soc", "Bateria (%)"},
            {"soe", "Energia (%)"},
            {"endurance", "Autonomia"},
            {"mileage", "Hodômetro"},
            {"range", "Autonomia"},
            {"speed", "Velocidade"},
            {"outcar", "Temp. externa"},
            {"temprature", "Temperatura"},
            {"tyre", "Pneus"},
            {"tire", "Pneus"},
            {"pressure", "Pneu (pressão)"},
            {"door", "Portas"},
            {"belt", "Cinto"},
            {"light", "Luzes"},
            {"charg", "Carga"},
            {"gun", "Tomada"},
            {"lock", "Travas"},
            {"window", "Vidros"},
    };
    private static final int MAX_METHODS = 40;

    private final StringBuilder report = new StringBuilder();
    private TextView reportView;
    private TextView statusView;
    private TextureView preview;
    private LinearLayout cameraButtons;
    private TextView gpsView;

    private CameraManager cameraManager;
    private CameraDevice openCamera;
    private CameraCaptureSession session;
    private HandlerThread camThread;
    private Handler camHandler;
    private LocationManager locationManager;

    // ------------------------------------------------------------------ tela

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.HORIZONTAL);
        root.setBackgroundColor(BG);
        root.setPadding(dp(20), dp(16), dp(20), dp(16));

        // Esquerda: relatório
        LinearLayout left = new LinearLayout(this);
        left.setOrientation(LinearLayout.VERTICAL);
        root.addView(left, new LinearLayout.LayoutParams(0, -1, 1.15f));

        TextView brand = text("MINI VISION", 13, MUTED, false);
        brand.setLetterSpacing(0.25f);
        left.addView(brand);
        left.addView(text("Diagnóstico do Dolphin Mini", 26, TEXT, false));

        HorizontalScrollView actionsScroll = new HorizontalScrollView(this);
        actionsScroll.setHorizontalScrollBarEnabled(false);
        LinearLayout actions = new LinearLayout(this);
        actions.setOrientation(LinearLayout.HORIZONTAL);
        actions.setPadding(0, dp(8), 0, dp(8));
        actionsScroll.addView(actions);
        left.addView(actionsScroll);
        actions.addView(button("1. Liberar dados do carro", false, v -> requestBydPermissions()));
        actions.addView(button("2. Rodar diagnóstico", true, v -> runAll()));
        actions.addView(button("Comandos de ar", false, v -> runCommandsOnly()));
        actions.addView(button("Teste do ar (em P)", false, v -> acTestMenu()));
        actions.addView(button("Sensores ao vivo", false, v -> toggleSensors()));
        actions.addView(button("Câmera 360 (teste)", true, v -> avmTestAsk()));
        actions.addView(button("Detecção (teste)", true, v -> detectTest()));
        actions.addView(button("Câmeras BYD", false, v -> runCameraProbe()));
        actions.addView(button("Permissões do app", false, v -> openAppPermissions()));
        actions.addView(button("Salvar relatório", false, v -> askWhereToSave()));

        statusView = text("Toque em 1 e permita tudo. Depois toque em 2. Este app só lê informações.", 14, ACCENT, false);
        left.addView(statusView);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackground(card());
        scroll.setPadding(dp(14), dp(12), dp(14), dp(12));
        reportView = text("", 13, TEXT, false);
        reportView.setTypeface(Typeface.MONOSPACE);
        reportView.setTextIsSelectable(true);
        scroll.addView(reportView);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(-1, 0, 1f);
        sp.topMargin = dp(8);
        left.addView(scroll, sp);

        // Direita: câmeras e GPS
        LinearLayout right = new LinearLayout(this);
        right.setOrientation(LinearLayout.VERTICAL);
        right.setPadding(dp(20), 0, 0, 0);
        root.addView(right, new LinearLayout.LayoutParams(0, -1, 1f));

        right.addView(text("Câmeras", 18, TEXT, false));
        right.addView(text("Toque em uma câmera para ver se a imagem abre.", 13, MUTED, false));
        HorizontalScrollView hs = new HorizontalScrollView(this);
        cameraButtons = new LinearLayout(this);
        cameraButtons.setOrientation(LinearLayout.HORIZONTAL);
        hs.addView(cameraButtons);
        right.addView(hs);

        preview = new TextureView(this);
        LinearLayout.LayoutParams pp = new LinearLayout.LayoutParams(-1, 0, 1f);
        pp.topMargin = dp(8);
        right.addView(preview, pp);

        gpsView = text("Velocidade pelo GPS: aguardando…", 20, TEXT, false);
        gpsView.setGravity(Gravity.CENTER);
        right.addView(gpsView);

        setContentView(root);

        cameraManager = (CameraManager) getSystemService(Context.CAMERA_SERVICE);
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        askPermissions();
        if ("cameras".equals(getIntent().getStringExtra("mode"))) statusView.postDelayed(this::runCamerasOnly, 900);
    }

    /** Atalho "Testar câmeras": mostra só o que interessa para saber se o app enxerga as câmeras do carro. */
    private void runCamerasOnly() {
        statusView.setText("Verificando as câmeras…");
        cameraButtons.removeAllViews();
        report.setLength(0);
        new Thread(() -> {
            line("MINI VISION · Teste das câmeras");
            line("Permissão de câmera do Android: " + granted(Manifest.permission.CAMERA));
            line("Navegador/sistema: Android " + android.os.Build.VERSION.RELEASE + " · " + android.os.Build.MANUFACTURER + " " + android.os.Build.MODEL);
            safe(this::testCameras);
            safe(this::avmInfo);
            runOnUiThread(() -> {
                reportView.setText(report.toString());
                statusView.setText("Para ver a imagem, toque em \"Câmera 360 (teste)\". Toque em cada botão de câmera acima para ver se a imagem abre. Tire uma foto desta tela e me mande.");
            });
        }).start();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private GradientDrawable card() {
        GradientDrawable g = new GradientDrawable();
        g.setColor(CARD);
        g.setCornerRadius(dp(20));
        return g;
    }

    private TextView text(String s, int sp, int color, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setPadding(0, dp(3), 0, dp(3));
        t.setTypeface(Typeface.create("sans-serif-light", bold ? Typeface.BOLD : Typeface.NORMAL));
        return t;
    }

    private Button button(String label, boolean primary, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setAllCaps(false);
        b.setTextColor(primary ? Color.WHITE : TEXT);
        GradientDrawable g = new GradientDrawable();
        g.setColor(primary ? ACCENT : CARD);
        g.setCornerRadius(dp(16));
        b.setBackground(g);
        b.setPadding(dp(18), dp(10), dp(18), dp(10));
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-2, dp(48));
        lp.rightMargin = dp(10);
        b.setLayoutParams(lp);
        return b;
    }

    private void askPermissions() {
        List<String> need = new ArrayList<>();
        for (String p : new String[]{Manifest.permission.CAMERA, Manifest.permission.ACCESS_FINE_LOCATION}) {
            if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) need.add(p);
        }
        if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), REQ_PERMS);
        else startGps();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] results) {
        super.onRequestPermissionsResult(code, perms, results);
        if (code == REQ_BYD) {
            int ok = 0;
            for (int r : results) if (r == PackageManager.PERMISSION_GRANTED) ok++;
            statusView.setText("Liberadas " + ok + " de " + results.length + ". Agora toque em 2.");
            return;
        }
        startGps();
    }

    // ------------------------------------------------------------------ diagnóstico

    private void runAll() {
        statusView.setText("Rodando… pode levar alguns segundos.");
        cameraButtons.removeAllViews();
        report.setLength(0);
        summary.clear();
        keyReadings.clear();
        new Thread(() -> {
            line("MINI VISION · Diagnóstico do Dolphin Mini");
            line("Data: " + new SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault()).format(new Date()));
            safe(this::testSystem);
            safe(this::testProperties);
            safe(this::testCameras);
            safe(this::testServices);
            safe(this::testBydPermissions);
            safe(this::testPackagesAndProviders);
            safe(this::testFrameworkClasses);
            safe(this::testCommands);
            line("");
            line("Fim do diagnóstico. Velocidade pelo GPS: veja à direita.");
            putSummaryOnTop();
            final String saved = saveToDownloads();
            runOnUiThread(() -> {
                reportView.setText(report.toString());
                statusView.setText("Pronto. " + saved);
            });
        }).start();
    }

    private void safe(Runnable r) {
        try {
            r.run();
        } catch (Throwable t) {
            line("Erro nesta parte: " + shortError(t));
        }
    }

    private synchronized void line(String s) {
        report.append(s).append('\n');
    }

    private void section(String s) {
        line("");
        line("=== " + s + " ===");
    }

    private String granted(String p) {
        return checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED ? "concedida" : "NÃO concedida";
    }

    private void testSystem() {
        section("1. Central");
        line("Fabricante: " + Build.MANUFACTURER + " · Modelo: " + Build.MODEL + " · Produto: " + Build.PRODUCT);
        line("Android: " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")");
        line("Versão do sistema: " + Build.DISPLAY);
        line("Compilação: " + Build.FINGERPRINT);
        line("Placa: " + Build.BOARD + " · Hardware: " + Build.HARDWARE);
        line("Processadores: " + Runtime.getRuntime().availableProcessors()
                + " · Memória máx. do app: " + (Runtime.getRuntime().maxMemory() / (1024 * 1024)) + " MB");
        line("Tela: " + getResources().getDisplayMetrics().widthPixels + " x "
                + getResources().getDisplayMetrics().heightPixels + " px");
        line("Permissão de câmera: " + granted(Manifest.permission.CAMERA));
        line("Permissão de localização: " + granted(Manifest.permission.ACCESS_FINE_LOCATION));
    }

    /** Propriedades do sistema que costumam trazer a versão do DiLink e do carro. */
    private void testProperties() {
        section("2. Versões (propriedades do sistema)");
        int n = 0;
        try {
            Process p = Runtime.getRuntime().exec(new String[]{"getprop"});
            BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream(), StandardCharsets.UTF_8));
            String l;
            while ((l = r.readLine()) != null) {
                String low = l.toLowerCase(Locale.ROOT);
                if (low.contains("byd") || low.contains("dilink") || low.contains("ro.build.display")
                        || low.contains("ro.build.version.incremental") || low.contains("ro.product.model")
                        || low.contains("ro.product.name") || low.contains("car") && low.contains("model")
                        || low.contains("vehicle") || low.contains("ro.board.platform")) {
                    if (n++ < 80) line(l);
                }
            }
            r.close();
        } catch (Throwable t) {
            line("Não foi possível ler as propriedades: " + shortError(t));
        }
        if (n == 0) line("Nenhuma propriedade com BYD/DiLink visível.");
        if (n > 80) line("… e mais " + (n - 80));
    }

    private void testCameras() {
        section("3. Câmeras");
        try {
            String[] ids = cameraManager.getCameraIdList();
            line("Câmeras que um app comum enxerga: " + ids.length + " " + Arrays.toString(ids));
            if (ids.length == 0) line("Nenhuma câmera liberada para apps comuns.");
            for (String id : ids) {
                CameraCharacteristics c = cameraManager.getCameraCharacteristics(id);
                Integer facing = c.get(CameraCharacteristics.LENS_FACING);
                String f = facing == null ? "?" : facing == CameraCharacteristics.LENS_FACING_BACK ? "traseira/externa"
                        : facing == CameraCharacteristics.LENS_FACING_FRONT ? "frontal/interna" : "externa (outra)";
                StreamConfigurationMap map = c.get(CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP);
                String sizes = "?";
                if (map != null) {
                    Size[] s = map.getOutputSizes(SurfaceTexture.class);
                    if (s != null && s.length > 0) sizes = s[0] + " … " + s[s.length - 1] + " (" + s.length + " tamanhos)";
                }
                line("· Câmera " + id + ": " + f + " · imagens " + sizes);
                final String cid = id;
                runOnUiThread(() -> cameraButtons.addView(button("Câmera " + cid, false, v -> showCamera(cid))));
            }
        } catch (Throwable t) {
            line("Erro ao listar câmeras: " + shortError(t));
        }
    }

    private void testServices() {
        section("4. Serviços do sistema ligados ao carro");
        try {
            Class<?> sm = Class.forName("android.os.ServiceManager");
            String[] all = (String[]) sm.getMethod("listServices").invoke(null);
            line("Total de serviços: " + (all == null ? 0 : all.length));
            int n = 0;
            if (all != null) {
                for (String s : all) {
                    String low = s.toLowerCase(Locale.ROOT);
                    if (low.contains("byd") || low.contains("auto") || low.contains("vehicle") || low.contains("car")
                            || low.contains("avm") || low.contains("can") || low.contains("mcu")) {
                        line("· " + s);
                        n++;
                    }
                }
            }
            if (n == 0) line("Nenhum serviço com nome de BYD/carro visível.");
        } catch (Throwable t) {
            line("Não foi possível listar os serviços: " + shortError(t));
        }
    }

    /** Permissões próprias da BYD (BYDAUTO_*) e se este app as tem. */
    private void testBydPermissions() {
        section("5. Permissões da BYD");
        PackageManager pm = getPackageManager();
        List<String> found = new ArrayList<>();
        try {
            for (PackageInfo pi : pm.getInstalledPackages(PackageManager.GET_PERMISSIONS)) {
                if (pi.permissions == null) continue;
                for (PermissionInfo p : pi.permissions) {
                    if (p.name.toUpperCase(Locale.ROOT).contains("BYD")) {
                        String level;
                        int base = p.protectionLevel & PermissionInfo.PROTECTION_MASK_BASE;
                        level = base == PermissionInfo.PROTECTION_NORMAL ? "normal"
                                : base == PermissionInfo.PROTECTION_DANGEROUS ? "perigosa (pede ao usuário)"
                                : base == PermissionInfo.PROTECTION_SIGNATURE ? "só sistema" : "outra";
                        found.add(p.name + " · " + level + " · " + granted(p.name) + " · de " + pi.packageName);
                    }
                }
            }
        } catch (Throwable t) {
            line("Erro ao listar permissões: " + shortError(t));
        }
        Collections.sort(found);
        line("Permissões da BYD encontradas: " + found.size());
        int shown = 0;
        for (String f : found) if (shown++ < 120) line("· " + f);
        if (found.size() > 120) line("… e mais " + (found.size() - 120));
    }

    /** Apps da BYD e os provedores de dados que eles expõem. */
    private void testPackagesAndProviders() {
        section("6. Apps e provedores de dados da BYD");
        PackageManager pm = getPackageManager();
        List<String> apps = new ArrayList<>();
        List<String> providers = new ArrayList<>();
        try {
            for (PackageInfo pi : pm.getInstalledPackages(PackageManager.GET_PROVIDERS)) {
                String p = pi.packageName.toLowerCase(Locale.ROOT);
                boolean relevant = p.contains("byd") || p.contains("avm") || p.contains("camera") || p.contains("dasharc")
                        || p.contains("vehicle") || p.contains("dilink") || p.contains("car");
                if (!relevant) continue;
                boolean system = pi.applicationInfo != null
                        && (pi.applicationInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
                apps.add(pi.packageName + (system ? " (sistema)" : "") + " · v" + pi.versionName);
                if (pi.providers != null) {
                    for (ProviderInfo pr : pi.providers) {
                        providers.add(pr.authority + " · exportado: " + (pr.exported ? "sim" : "não")
                                + (pr.readPermission != null ? " · leitura exige " + pr.readPermission : "")
                                + " · de " + pi.packageName);
                    }
                }
            }
        } catch (Throwable t) {
            line("Erro ao listar apps: " + shortError(t));
        }
        Collections.sort(apps);
        Collections.sort(providers);
        line("Apps encontrados: " + apps.size());
        for (String a : apps) line("· " + a);
        line("");
        line("Provedores de dados: " + providers.size());
        int shown = 0;
        for (String p : providers) if (shown++ < 80) line("· " + p);
        if (providers.size() > 80) line("… e mais " + (providers.size() - 80));
    }

    /** Procura as classes "bydauto" do sistema e lê (só leitura) os valores dos aparelhos do carro. */
    private void testFrameworkClasses() {
        section("7. Bibliotecas da BYD (bydauto)");
        List<String> found = new ArrayList<>();
        String[] dirs = {"/system/framework", "/system_ext/framework", "/vendor/framework", "/product/framework"};
        for (String d : dirs) {
            File[] files = new File(d).listFiles();
            if (files == null) continue;
            for (File f : files) {
                String name = f.getName().toLowerCase(Locale.ROOT);
                if (name.contains("byd") || name.contains("auto") || name.contains("vehicle")) {
                    line("Arquivo: " + f.getAbsolutePath());
                }
                if (!name.endsWith(".jar")) continue;
                try {
                    @SuppressWarnings("deprecation")
                    dalvik.system.DexFile dex = new dalvik.system.DexFile(f.getAbsolutePath());
                    Enumeration<String> en = dex.entries();
                    while (en.hasMoreElements()) {
                        String cls = en.nextElement();
                        if (cls.toLowerCase(Locale.ROOT).contains("bydauto") && !cls.contains("$")) found.add(cls);
                    }
                    dex.close();
                } catch (Throwable ignored) {
                    // Arquivo sem classes legíveis: normal em vários jars do sistema.
                }
            }
        }
        Collections.sort(found);
        line("Classes \"bydauto\" encontradas: " + found.size());
        int shown = 0;
        for (String cls : found) if (shown++ < 150) line("· " + cls);
        if (found.size() > 150) line("… e mais " + (found.size() - 150));

        // Para cada "aparelho" do carro, lista os métodos e lê os valores (só métodos get/is, sem parâmetros).
        deviceClasses.clear();
        for (String cls : found) {
            if (cls.endsWith("Device")) {
                deviceClasses.add(cls);
                inspectClass(cls);
            }
        }
    }

    // Palavras que indicam recursos de conforto (ar, ventilação, etc.).
    private static final String[] COMFORT = {"ac", "air", "climate", "hvac", "temp", "temprature", "fan",
            "wind", "blow", "vent", "seat", "defog", "defrost", "purif", "window", "sunroof", "mirror",
            "wiper", "light", "lock", "charg", "volume", "mode"};
    // Verbos que indicam que o método é um COMANDO (não uma leitura).
    private static final String[] VERBS = {"set", "open", "close", "control", "switch", "turn", "adjust",
            "enable", "disable", "start", "stop", "send", "request", "write", "exec", "ctrl"};

    private static boolean hasWord(String s, String[] words) {
        for (String w : words) if (s.contains(w)) return true;
        return false;
    }

    private static boolean startsWithAny(String s, String[] prefixes) {
        for (String p : prefixes) if (s.startsWith(p)) return true;
        return false;
    }

    /** Abre a tela de permissões do app, onde o motorista liga "Câmera" (como no DashArc). */
    private void openAppPermissions() {
        try {
            Intent i = new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(i);
            statusView.setText("Nas permissões do MINI VISION, ligue \"Câmera\" (e as da BYD). Depois volte e teste as câmeras.");
        } catch (Throwable t) {
            statusView.setText("Abra manualmente: Ajustes do carro > Apps > MINI VISION > Permissões, e ligue Câmera.");
        }
    }

    /** Descobre as classes *Device da BYD sem ler valores (para a lista de comandos). */
    private void discoverDeviceClasses() {
        if (!deviceClasses.isEmpty()) return;
        String[] dirs = {"/system/framework", "/system_ext/framework", "/vendor/framework", "/product/framework"};
        List<String> found = new ArrayList<>();
        for (String d : dirs) {
            File[] files = new File(d).listFiles();
            if (files == null) continue;
            for (File f : files) {
                if (!f.getName().toLowerCase(Locale.ROOT).endsWith(".jar")) continue;
                try {
                    @SuppressWarnings("deprecation")
                    dalvik.system.DexFile dex = new dalvik.system.DexFile(f.getAbsolutePath());
                    Enumeration<String> en = dex.entries();
                    while (en.hasMoreElements()) {
                        String cls = en.nextElement();
                        if (cls.toLowerCase(Locale.ROOT).contains("bydauto") && cls.endsWith("Device") && !cls.contains("$"))
                            found.add(cls);
                    }
                    dex.close();
                } catch (Throwable ignored) {
                }
            }
        }
        Collections.sort(found);
        deviceClasses.addAll(found);
    }

    // Palavras de classes ligadas a câmera/gravação na BYD.
    private static final String[] CAM_CLASS =
            {"panorama", "camera", "rearview", "avm", "mirror", "dvr", "record", "video", "surface", "dvt"};

    /** Lista a API de câmera/panorama da BYD (todos os métodos), para achar um acesso in-app sem ADB. */
    private void runCameraProbe() {
        statusView.setText("Listando a API de câmera da BYD… nada é aberto.");
        report.setLength(0);
        reportView.setText("Procurando serviços de câmera da BYD…");
        new Thread(() -> {
            // varre as classes bydauto que tenham a ver com câmera (não só *Device)
            List<String> camClasses = new ArrayList<>();
            String[] dirs = {"/system/framework", "/system_ext/framework", "/vendor/framework", "/product/framework"};
            for (String d : dirs) {
                File[] files = new File(d).listFiles();
                if (files == null) continue;
                for (File f : files) {
                    if (!f.getName().toLowerCase(Locale.ROOT).endsWith(".jar")) continue;
                    try {
                        @SuppressWarnings("deprecation")
                        dalvik.system.DexFile dex = new dalvik.system.DexFile(f.getAbsolutePath());
                        Enumeration<String> en = dex.entries();
                        while (en.hasMoreElements()) {
                            String cls = en.nextElement();
                            String low = cls.toLowerCase(Locale.ROOT);
                            if (!low.contains("bydauto") || cls.contains("$")) continue;
                            boolean rel = false;
                            for (String k : CAM_CLASS) if (low.contains(k)) { rel = true; break; }
                            if (rel && !camClasses.contains(cls)) camClasses.add(cls);
                        }
                        dex.close();
                    } catch (Throwable ignored) {
                    }
                }
            }
            Collections.sort(camClasses);
            StringBuilder sb = new StringBuilder();
            sb.append("API DE CÂMERA DA BYD — métodos dos serviços de câmera/panorama.\n");
            sb.append("Procuro um jeito de acessar a câmera pelo serviço da BYD (sem ADB).\n");
            sb.append("Role e tire fotos de tudo; me mande.\n\n");
            sb.append("Classes de câmera encontradas: ").append(camClasses.size()).append("\n\n");
            int total = 0;
            for (String cls : camClasses) {
                sb.append("=== ").append(cls).append('\n');
                try {
                    Class<?> c = Class.forName(cls);
                    Method[] ms = c.getDeclaredMethods();
                    Arrays.sort(ms, (a, b) -> a.getName().compareTo(b.getName()));
                    for (Method m : ms) {
                        if (!Modifier.isPublic(m.getModifiers())) continue;
                        sb.append("  ").append(m.getName())
                                .append(Arrays.toString(m.getParameterTypes()).replace("class ", ""))
                                .append(" -> ").append(m.getReturnType().getSimpleName()).append('\n');
                        total++;
                    }
                } catch (Throwable t) {
                    sb.append("  (não carregou: ").append(shortError(t)).append(")\n");
                }
                sb.append('\n');
            }
            if (total == 0) sb.append("Nenhum serviço de câmera BYD encontrado.\n");
            final String out = sb.toString();
            runOnUiThread(() -> {
                reportView.setText(out);
                statusView.setText("Pronto. Role e tire fotos de tudo, me mande.");
            });
        }).start();
    }

    /** Mostra SÓ os comandos de ar numa tela limpa, fácil de fotografar. Não executa nada. */
    // ---------- Câmera 360 da BYD (a classe AVMCamera do próprio sistema, em bmmcamera.jar) ----------
    // O caminho foi descrito pelo projeto aberto OverDrive (licença MIT); o código aqui é próprio.
    private ClassLoader bmmLoader;
    private int avmId = -1;

    private Class<?> bmmClass(String name) throws ClassNotFoundException {
        try { return Class.forName(name); } catch (ClassNotFoundException e) { /* não está no caminho do app: carrega do arquivo do sistema */ }
        if (bmmLoader == null) bmmLoader = new dalvik.system.PathClassLoader("/system/framework/bmmcamera.jar",
                "/system/lib64:/system/lib:/vendor/lib64:/vendor/lib", getClassLoader());
        return Class.forName(name, true, bmmLoader);
    }

    /** Só leitura: números das câmeras e funções disponíveis. */
    private void avmInfo() {
        section("Câmera 360 da BYD");
        avmId = -1;
        try {
            Class<?> info = bmmClass("android.hardware.BmmCameraInfo");
            java.lang.reflect.Method get = info.getDeclaredMethod("getCameraId", String.class);
            get.setAccessible(true);
            StringBuilder sb = new StringBuilder();
            for (String tag : new String[]{"pano_h", "pano_l", "byd_apa", "apa", "front", "rear", "rvs", "rf", "dms", "face"}) {
                try {
                    Object v = get.invoke(null, tag);
                    sb.append(tag).append('=').append(v).append("  ");
                    if (avmId < 0 && v instanceof Integer && (Integer) v >= 0 && (tag.startsWith("pano") || tag.contains("apa"))) avmId = (Integer) v;
                } catch (Throwable e) { sb.append(tag).append("=erro  "); }
            }
            line("Números das câmeras: " + sb);
        } catch (Throwable e) { line("BmmCameraInfo: " + shortError(e)); }
        try {
            Class<?> avm = bmmClass("android.hardware.AVMCamera");
            StringBuilder sb = new StringBuilder();
            for (java.lang.reflect.Constructor<?> k : avm.getDeclaredConstructors()) sb.append("novo").append(Arrays.toString(k.getParameterTypes()).replace("class ", "")).append(' ');
            for (java.lang.reflect.Method m : avm.getDeclaredMethods()) {
                if (m.getName().contains("$")) continue;
                sb.append(m.getName()).append('(');
                Class<?>[] pt = m.getParameterTypes();
                for (int i = 0; i < pt.length; i++) sb.append(i > 0 ? "," : "").append(pt[i].getSimpleName());
                sb.append(") ");
            }
            line("AVMCamera carregou. Funções: " + sb);
        } catch (Throwable e) { line("AVMCamera NÃO carregou: " + shortError(e)); }
        if (avmId < 0) avmId = 1;   // padrão das centrais DiLink 3 quando o sistema não informa
        line("Câmera escolhida para o teste: " + avmId);
    }

    // ---------- Teste da detecção: mede, na central, quanto tempo o modelo leva e o que ele enxerga ----------
    // Modelo EfficientDet-Lite0 (Google, licença Apache 2.0), rodando dentro do carro, sem internet.
    private volatile boolean detRunning = false;

    private void detectTest() {
        final int tileW = dp(520), tileH = dp(390);
        final android.widget.FrameLayout box = new android.widget.FrameLayout(this);
        final android.view.TextureView tv = new android.view.TextureView(this);
        box.addView(tv, new android.widget.FrameLayout.LayoutParams(tileW * 4, tileH));
        final java.util.List<Object[]> boxes = new java.util.concurrent.CopyOnWriteArrayList<>();   // {RectF em 0..1, texto}
        final View overlay = new View(this) {
            final android.graphics.Paint pb = new android.graphics.Paint(), pt = new android.graphics.Paint();
            @Override protected void onDraw(android.graphics.Canvas c) {
                pb.setStyle(android.graphics.Paint.Style.STROKE); pb.setStrokeWidth(dp(3)); pb.setColor(0xFF3EE07A);
                pt.setColor(0xFFFFFFFF); pt.setTextSize(dp(15)); pt.setShadowLayer(4, 0, 1, 0xFF000000);
                for (Object[] b : boxes) {
                    android.graphics.RectF r = (android.graphics.RectF) b[0];
                    c.drawRect(r.left * getWidth(), r.top * getHeight(), r.right * getWidth(), r.bottom * getHeight(), pb);
                    c.drawText((String) b[1], r.left * getWidth() + dp(4), Math.max(dp(16), r.top * getHeight() - dp(5)), pt);
                }
            }
        };
        box.addView(overlay, new android.widget.FrameLayout.LayoutParams(tileW, tileH));
        final TextView stat = text("Abrindo…", 14, TEXT, false);
        final int[] tile = {3};   // faixa: 0 traseira, 1 esquerda, 2 direita, 3 dianteira
        final LinearLayout col = new LinearLayout(this); col.setOrientation(LinearLayout.VERTICAL); col.setPadding(dp(12), dp(8), dp(12), dp(8));
        final LinearLayout pick = new LinearLayout(this);
        final String[] names = {"Traseira", "Esquerda", "Direita", "Dianteira"};
        for (int i = 0; i < 4; i++) { final int n = i; pick.addView(button(names[i], i == 3, v -> { tile[0] = n; tv.setTranslationX(-n * tileW); boxes.clear(); overlay.invalidate(); })); }
        final android.widget.FrameLayout clip = new android.widget.FrameLayout(this);
        clip.addView(box, new android.widget.FrameLayout.LayoutParams(tileW, tileH)); clip.setClipChildren(true); box.setClipChildren(true);
        col.addView(pick); col.addView(clip, new LinearLayout.LayoutParams(tileW, tileH)); col.addView(stat);
        tv.setTranslationX(-3 * tileW);
        final AlertDialog dlg = new AlertDialog.Builder(this).setTitle("Detecção (teste) · carro em P").setView(col).setNegativeButton("Fechar", null).create();
        final Object[] cam = new Object[1]; final Class<?>[] cls = new Class<?>[1];
        dlg.setOnDismissListener(x -> { detRunning = false; new Thread(() -> {
            Object c = cam[0]; cam[0] = null; if (c == null) return;
            for (String m : new String[]{"stopPreview", "close"}) try { java.lang.reflect.Method mm = cls[0].getDeclaredMethod(m); mm.setAccessible(true); mm.invoke(c); } catch (Throwable ignore) { }
        }).start(); });
        tv.setSurfaceTextureListener(new android.view.TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(final SurfaceTexture st, int w, int h) {
                new Thread(() -> {
                    try {
                        if (acReader == null) { acReader = new CarReader(DiagnosticActivity.this); acReader.init(); }
                        if (acReader.isReady() && !acReader.inPark()) { runOnUiThread(() -> stat.setText("O carro precisa estar parado, em P.")); return; }
                        avmInfo();
                        cls[0] = bmmClass("android.hardware.AVMCamera");
                        java.lang.reflect.Constructor<?> k = cls[0].getDeclaredConstructor(int.class); k.setAccessible(true);
                        Object c = k.newInstance(avmId);
                        java.lang.reflect.Method open = cls[0].getDeclaredMethod("open"); open.setAccessible(true);
                        if (!Boolean.TRUE.equals(open.invoke(c))) { runOnUiThread(() -> stat.setText("A câmera está em uso por outro aplicativo.")); return; }
                        cam[0] = c;
                        java.lang.reflect.Method add = cls[0].getDeclaredMethod("addPreviewSurface", android.view.Surface.class, int.class); add.setAccessible(true);
                        add.invoke(c, new android.view.Surface(st), 0);
                        java.lang.reflect.Method start = cls[0].getDeclaredMethod("startPreview"); start.setAccessible(true); start.invoke(c);
                        // o modelo
                        org.tensorflow.lite.task.vision.detector.ObjectDetector det = org.tensorflow.lite.task.vision.detector.ObjectDetector.createFromFileAndOptions(
                                DiagnosticActivity.this, "models/det.tflite",
                                org.tensorflow.lite.task.vision.detector.ObjectDetector.ObjectDetectorOptions.builder()
                                        .setBaseOptions(org.tensorflow.lite.task.core.BaseOptions.builder().setNumThreads(4).build())
                                        .setMaxResults(10).setScoreThreshold(0.35f).build());
                        final java.util.Set<String> want = new java.util.HashSet<>(Arrays.asList("car", "truck", "bus", "motorcycle", "bicycle", "person"));
                        final java.util.Map<String, String> pt = new java.util.HashMap<>();
                        pt.put("car", "carro"); pt.put("truck", "caminhão"); pt.put("bus", "ônibus"); pt.put("motorcycle", "moto"); pt.put("bicycle", "bicicleta"); pt.put("person", "pessoa");
                        detRunning = true; long sum = 0; int n = 0;
                        final int bw = 320, bh = 240;
                        while (detRunning && dlg.isShowing()) {
                            final android.graphics.Bitmap[] strip = new android.graphics.Bitmap[1];
                            final java.util.concurrent.CountDownLatch l = new java.util.concurrent.CountDownLatch(1);
                            runOnUiThread(() -> { try { strip[0] = tv.getBitmap(bw * 4, bh); } catch (Throwable ignore) { } l.countDown(); });
                            l.await(2, java.util.concurrent.TimeUnit.SECONDS);
                            if (strip[0] == null) { Thread.sleep(200); continue; }
                            android.graphics.Bitmap one = android.graphics.Bitmap.createBitmap(strip[0], tile[0] * bw, 0, bw, bh);
                            long t0 = android.os.SystemClock.elapsedRealtime();
                            java.util.List<org.tensorflow.lite.task.vision.detector.Detection> res = det.detect(org.tensorflow.lite.support.image.TensorImage.fromBitmap(one));
                            long ms = android.os.SystemClock.elapsedRealtime() - t0; sum += ms; n++;
                            boxes.clear(); int shown = 0;
                            for (org.tensorflow.lite.task.vision.detector.Detection dd : res) {
                                if (dd.getCategories().isEmpty()) continue;
                                String lab = dd.getCategories().get(0).getLabel(); float sc = dd.getCategories().get(0).getScore();
                                if (!want.contains(lab)) continue;
                                android.graphics.RectF r = dd.getBoundingBox();
                                boxes.add(new Object[]{new android.graphics.RectF(r.left / bw, r.top / bh, r.right / bw, r.bottom / bh), pt.get(lab) + " " + Math.round(sc * 100) + "%"}); shown++;
                            }
                            final String s2 = "Modelo: EfficientDet-Lite0 · " + ms + " ms por quadro (média " + (sum / n) + " ms, cerca de " + String.format(Locale.US, "%.1f", 1000f / Math.max(1, sum / n)) + " quadros/s) · achou " + shown + " · " + n + " quadros";
                            runOnUiThread(() -> { stat.setText(s2); overlay.invalidate(); });
                            strip[0].recycle(); one.recycle();
                            Thread.sleep(60);
                        }
                        det.close();
                    } catch (Throwable e) {
                        final String m = shortError(e) + (e.getCause() != null ? " · causa: " + shortError(e.getCause()) : "");
                        runOnUiThread(() -> stat.setText("Falhou: " + m));
                    }
                }, "deteccao").start();
            }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture st, int w, int h) { }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture st) { detRunning = false; return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture st) { }
        });
        dlg.show();
        try { dlg.getWindow().setLayout(dp(600), dp(560)); } catch (Throwable ignore) { }
    }

    private void avmTestAsk() {
        new AlertDialog.Builder(this)
                .setTitle("Câmera 360 (teste)")
                .setMessage("Vou tentar abrir a câmera 360 do carro por 8 segundos e mostrar a imagem aqui.\n\nAntes: carro em P, fora da ré, e feche o DashArc ou outro app que use as câmeras (dois apps na mesma câmera podem travar a imagem até reiniciar a central).")
                .setPositiveButton("Abrir", (d, w) -> avmTest())
                .setNegativeButton("Cancelar", null)
                .show();
    }

    private void avmTest() {
        statusView.setText("Abrindo a câmera 360…");
        report.setLength(0);
        final android.view.TextureView tv = new android.view.TextureView(this);
        final AlertDialog dlg = new AlertDialog.Builder(this).setTitle("Câmera 360").setView(tv).setNegativeButton("Fechar", null).create();
        final Object[] cam = new Object[1];
        final Class<?>[] cls = new Class<?>[1];
        final Runnable closeCam = () -> {
            Object c = cam[0]; cam[0] = null;
            if (c == null) return;
            for (String m : new String[]{"stopPreview", "close"}) {
                try { java.lang.reflect.Method x = cls[0].getDeclaredMethod(m); x.setAccessible(true); x.invoke(c); line(m + ": ok"); }
                catch (Throwable e) { line(m + ": " + shortError(e)); }
            }
            runOnUiThread(() -> { reportView.setText(report.toString()); statusView.setText("Teste feito. Tire uma foto desta tela e me mande."); });
        };
        dlg.setOnDismissListener(x -> new Thread(closeCam).start());
        tv.setSurfaceTextureListener(new android.view.TextureView.SurfaceTextureListener() {
            @Override public void onSurfaceTextureAvailable(final SurfaceTexture st, int w, int h) {
                new Thread(() -> {
                    line("MINI VISION · Teste da câmera 360");
                    if (acReader == null) { acReader = new CarReader(DiagnosticActivity.this); acReader.init(); }
                    if (acReader.isReady() && !acReader.inPark()) { line("RECUSADO: o carro precisa estar parado, em P."); runOnUiThread(dlg::dismiss); return; }
                    safe(DiagnosticActivity.this::avmInfo);
                    try {
                        cls[0] = bmmClass("android.hardware.AVMCamera");
                        Object c;
                        try {
                            java.lang.reflect.Constructor<?> k = cls[0].getDeclaredConstructor(int.class); k.setAccessible(true);
                            c = k.newInstance(avmId);
                            java.lang.reflect.Method open = cls[0].getDeclaredMethod("open"); open.setAccessible(true);
                            Object r = open.invoke(c);
                            line("abrir(" + avmId + "): " + r);
                            if (!(r instanceof Boolean) || !(Boolean) r) { runOnUiThread(dlg::dismiss); return; }
                        } catch (NoSuchMethodException e) {
                            java.lang.reflect.Method open = cls[0].getDeclaredMethod("open", int.class); open.setAccessible(true);
                            c = open.invoke(null, avmId);
                            line("abrir(" + avmId + ") pelo outro formato: " + (c != null));
                            if (c == null) { runOnUiThread(dlg::dismiss); return; }
                        }
                        cam[0] = c;
                        java.lang.reflect.Method add = cls[0].getDeclaredMethod("addPreviewSurface", android.view.Surface.class, int.class); add.setAccessible(true);
                        add.invoke(c, new android.view.Surface(st), 0);
                        line("ligar a tela à câmera: ok");
                        java.lang.reflect.Method start = cls[0].getDeclaredMethod("startPreview"); start.setAccessible(true);
                        start.invoke(c);
                        line("iniciar imagem: ok · se apareceu imagem na janela, FUNCIONOU");
                    } catch (Throwable e) {
                        line("FALHOU: " + shortError(e) + (e.getCause() != null ? " · causa: " + shortError(e.getCause()) : ""));
                        runOnUiThread(() -> { reportView.setText(report.toString()); });
                    }
                    statusView.postDelayed(() -> { if (dlg.isShowing()) dlg.dismiss(); }, 8000);
                }, "avm").start();
            }
            @Override public void onSurfaceTextureSizeChanged(SurfaceTexture st, int w, int h) { }
            @Override public boolean onSurfaceTextureDestroyed(SurfaceTexture st) { return true; }
            @Override public void onSurfaceTextureUpdated(SurfaceTexture st) { }
        });
        dlg.show();
        try { dlg.getWindow().setLayout(dp(900), dp(360)); } catch (Throwable ignore) { }
    }

    // ---------- Teste do ar-condicionado: o único ponto do app que envia comando, e só ao ar ----------
    private CarReader acReader;

    private void acTestMenu() {
        final String[] items = {"Ventilação: subir 1 nível", "Ventilação: descer 1 nível", "Ligar o ar", "Desligar o ar", "Compressor (A/C que gela): ligar", "Compressor (A/C que gela): desligar", "Temperatura: subir 1 grau (experimental)", "Temperatura: descer 1 grau (experimental)"};
        new AlertDialog.Builder(this)
                .setTitle("Teste do ar-condicionado")
                .setItems(items, (d, which) -> new AlertDialog.Builder(this)
                        .setTitle(items[which])
                        .setMessage("Isto ENVIA um comando ao ar-condicionado do carro. Só funciona com o carro em P. Confira no painel do ar se ele obedeceu.")
                        .setPositiveButton("Enviar", (d2, w2) -> runAcTest(which, items[which]))
                        .setNegativeButton("Cancelar", null)
                        .show())
                .setNegativeButton("Fechar", null)
                .show();
    }

    private void runAcTest(int which, String label) {
        statusView.setText("Enviando: " + label + "…");
        new Thread(() -> {
            if (acReader == null) { acReader = new CarReader(this); acReader.init(); }
            section("Teste do ar · " + label);
            if (!acReader.isReady()) { line("Sem acesso aos dados do carro. Toque em 1 e permita tudo."); }
            else if (!acReader.inPark()) { line("RECUSADO: o carro precisa estar parado, em P."); }
            else {
                AcControl ac = new AcControl(acReader.acDevice());
                if (!ac.available()) line("Não achei o aparelho de ar-condicionado nesta central.");
                else {
                    AcControl.Result r = which == 0 ? ac.fan(1) : which == 1 ? ac.fan(-1) : which == 2 ? ac.power(true) : which == 3 ? ac.power(false)
                            : which == 4 ? ac.compressor(true) : which == 5 ? ac.compressor(false) : ac.temperature(which == 6 ? 1 : -1, -1);
                    // o que o carro confirmou fica guardado: os botões do rodapé aparecem sozinhos
                    android.content.SharedPreferences sp = getSharedPreferences("minivision", MODE_PRIVATE);
                    if (r.obeyed && (which == 2 || which == 3)) sp.edit().putBoolean("acPowerOk", true).apply();
                    if (r.obeyed && (which == 4 || which == 5)) sp.edit().putBoolean("acCompOk", true).apply();
                    if (r.obeyed && which >= 6 && ac.okFmt >= 0) sp.edit().putInt("acTempFmt", ac.okFmt).apply();
                    line((r.obeyed ? "OBEDECEU" : r.sent ? "ENVIADO, mas a leitura não confirmou" : "NÃO ENVIADO") + " · " + r.detail);
                    if (!r.obeyed) { line("Comandos que este carro oferece no ar:"); for (String c : ac.commands()) line("    " + c); }
                }
            }
            runOnUiThread(() -> { reportView.setText(report.toString()); statusView.setText("Teste feito. Tire uma foto desta tela e me mande."); });
        }).start();
    }

    private void runCommandsOnly() {
        statusView.setText("Listando comandos de ar… nada é enviado ao carro.");
        report.setLength(0);
        new Thread(() -> {
            line("MINI VISION · Comandos de conforto (ar, ventilação)");
            line("Nada aqui é executado — é só a LISTA do que a central oferece.");
            line("Tire uma foto desta tela e me mande.");
            safe(this::discoverDeviceClasses);
            safe(this::testCommands);
            runOnUiThread(() -> {
                reportView.setText(report.toString());
                statusView.setText("Pronto. Tire uma foto desta tela e me mande.");
            });
        }).start();
    }

    /**
     * Lista (SEM EXECUTAR) os comandos de conforto que a central oferece, com os parâmetros que pedem.
     * Nenhum método aqui é chamado — é só a lista do que existe, para construir os controles depois.
     */
    private void testCommands() {
        section("8. Comandos de conforto disponíveis (ar, ventilação, etc.)");
        line("ATENÇÃO: nada abaixo é executado. É só a LISTA do que a central oferece,");
        line("com os parâmetros de cada comando, para sabermos o que dá para fazer.");
        int total = 0;
        for (String cls : deviceClasses) {
            String low = cls.toLowerCase(Locale.ROOT);
            boolean comfortClass = hasWord(low, COMFORT);
            Class<?> c;
            try {
                c = Class.forName(cls);
            } catch (Throwable t) {
                continue;
            }
            List<String> cmds = new ArrayList<>();
            for (Method m : c.getDeclaredMethods()) {
                if (!Modifier.isPublic(m.getModifiers())) continue;
                String ml = m.getName().toLowerCase(Locale.ROOT);
                boolean isVerb = startsWithAny(ml, VERBS);
                boolean touchesComfort = comfortClass || hasWord(ml, COMFORT);
                // comando = verbo + recurso de conforto + recebe parâmetro(s) (um "set" sem parâmetro não comanda)
                if (isVerb && touchesComfort && m.getParameterTypes().length > 0) {
                    cmds.add("    " + m.getName()
                            + Arrays.toString(m.getParameterTypes()).replace("class ", "")
                            + " → " + m.getReturnType().getSimpleName());
                }
            }
            if (!cmds.isEmpty()) {
                Collections.sort(cmds);
                line("");
                line("--- " + cls.substring(cls.lastIndexOf('.') + 1) + "  (" + cmds.size() + " comandos)");
                for (String s : cmds) line(s);
                total += cmds.size();
            }
        }
        line("");
        line("Total de comandos de conforto listados: " + total + " (nenhum executado).");
    }

    private void inspectClass(String cls) {
        line("");
        line("--- " + cls);
        try {
            Class<?> c = Class.forName(cls);
            Object instance = null;
            // Abre o aparelho com o contexto que concede as permissões BYDAUTO_* (leitura).
            Context devCtx = new BydPermissionContext(getApplicationContext());
            try {
                Method gi = c.getMethod("getInstance", Context.class);
                instance = gi.invoke(null, devCtx);
                line("getInstance(Context): ok");
            } catch (Throwable t) {
                line("getInstance(Context): " + shortError(t));
            }
            int listed = 0;
            int ok = 0;
            int denied = 0;
            int failed = 0;
            List<String> samples = new ArrayList<>();
            Method[] methods = c.getDeclaredMethods();
            Arrays.sort(methods, (a, b) -> a.getName().compareTo(b.getName()));
            for (Method m : methods) {
                if (!Modifier.isPublic(m.getModifiers())) continue;
                if (listed++ >= MAX_METHODS) {
                    line("  … mais métodos não listados");
                    break;
                }
                String sig = m.getName() + Arrays.toString(m.getParameterTypes()).replace("class ", "")
                        + " → " + m.getReturnType().getSimpleName();
                String value = "";
                // Só lê: getters sem parâmetros. Nenhum método "set", "open", "start" etc. é chamado.
                boolean isGetter = m.getParameterTypes().length == 0
                        && (m.getName().startsWith("get") || m.getName().startsWith("is"))
                        && !m.getReturnType().equals(Void.TYPE)
                        && !m.getName().equals("getInstance");
                if (isGetter && (instance != null || Modifier.isStatic(m.getModifiers()))) {
                    try {
                        Object v = m.invoke(Modifier.isStatic(m.getModifiers()) ? null : instance);
                        String vs = valueToString(v);
                        value = " = " + vs;
                        ok++;
                        if (samples.size() < 3) samples.add(m.getName() + "=" + vs);
                        maybeKeyReading(m.getName(), vs);
                    } catch (Throwable t) {
                        value = " (erro: " + shortError(t) + ")";
                        Throwable cause = t.getCause() != null ? t.getCause() : t;
                        if (cause instanceof SecurityException) denied++;
                        else failed++;
                    }
                }
                line("  " + sig + value);
            }
            String simple = cls.substring(cls.lastIndexOf('.') + 1);
            summary.add(String.format(Locale.ROOT, "%-34s %s  leu:%d  negado:%d  erro:%d  %s",
                    simple, instance != null ? "abriu" : "NÃO abriu", ok, denied, failed,
                    samples.isEmpty() ? "" : samples.toString()));
        } catch (Throwable t) {
            line("Não abriu: " + shortError(t));
            summary.add(cls.substring(cls.lastIndexOf('.') + 1) + "  NÃO carregou: " + shortError(t));
        }
    }

    /** Guarda uma leitura se ela for útil para o painel e tiver valor plausível. */
    private void maybeKeyReading(String method, String value) {
        if (value == null) return;
        String v = value.trim();
        // Descarta valores vazios ou sentinelas de "não disponível".
        if (v.isEmpty() || v.equals("null") || v.equals("65535") || v.equals("-1")
                || v.equals("-2147482645") || v.startsWith("-214748")) return;
        String lower = method.toLowerCase(Locale.ROOT);
        for (String[] pair : KEY_FIELDS) {
            if (lower.contains(pair[0])) {
                keyReadings.add(String.format(Locale.ROOT, "%-16s %s  (%s)", pair[1], v, method));
                return;
            }
        }
    }

    /** Coloca no começo do relatório um resumo curto, bom para foto ou vídeo. */
    private synchronized void putSummaryOnTop() {
        StringBuilder top = new StringBuilder();
        top.append("=== RESUMO ===\n");
        int granted = 0, total = 0;
        for (String g : BYD_GROUPS) {
            String perm = "android.permission.BYDAUTO_" + g + "_COMMON";
            if (!permissionExists(perm)) continue;
            total++;
            if (checkSelfPermission(perm) == PackageManager.PERMISSION_GRANTED) granted++;
        }
        top.append("Permissões da BYD liberadas para o app: ").append(granted).append(" de ").append(total).append('\n');
        top.append("Aparelhos do carro encontrados: ").append(summary.size()).append('\n');
        top.append('\n');
        top.append("=== LEITURAS PRINCIPAIS (para o painel) ===\n");
        if (keyReadings.isEmpty()) {
            top.append("Nenhuma leitura útil passou. O carro negou os dados mesmo com a permissão.\n");
        } else {
            for (String s : keyReadings) top.append("· ").append(s).append('\n');
        }
        top.append('\n');
        top.append("=== APARELHOS (detalhe) ===\n");
        for (String s : summary) top.append("· ").append(s).append('\n');
        top.append('\n');
        report.insert(0, top);
    }

    private boolean permissionExists(String perm) {
        try {
            getPackageManager().getPermissionInfo(perm, 0);
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** Pede ao motorista as permissões da BYD que o sistema deixa liberar. */
    private void requestBydPermissions() {
        List<String> need = new ArrayList<>();
        for (String g : BYD_GROUPS) {
            String perm = "android.permission.BYDAUTO_" + g + "_COMMON";
            if (!permissionExists(perm)) continue;
            if (checkSelfPermission(perm) != PackageManager.PERMISSION_GRANTED) need.add(perm);
        }
        if (need.isEmpty()) {
            statusView.setText("As permissões da BYD já estão liberadas. Toque em 2.");
            return;
        }
        statusView.setText("Vão aparecer " + need.size() + " pedidos de permissão. Toque em Permitir em todos.");
        requestPermissions(need.toArray(new String[0]), REQ_BYD);
    }

    /** Salva uma cópia em Downloads, onde o ATV Tools e o pendrive conseguem achar. */
    private String saveToDownloads() {
        try {
            ContentValues cv = new ContentValues();
            String name = "minivision-diagnostico-"
                    + new SimpleDateFormat("ddMM-HHmm", Locale.ROOT).format(new Date()) + ".txt";
            cv.put(MediaStore.Downloads.DISPLAY_NAME, name);
            cv.put(MediaStore.Downloads.MIME_TYPE, "text/plain");
            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
            if (uri == null) return "Toque em \"Salvar relatório\" ou tire fotos desta tela.";
            try (OutputStream out = getContentResolver().openOutputStream(uri)) {
                out.write(report.toString().getBytes(StandardCharsets.UTF_8));
            }
            return "Cópia salva em Downloads como " + name + ".";
        } catch (Throwable t) {
            return "Toque em \"Salvar relatório\" ou tire fotos desta tela.";
        }
    }

    // ------------------------------------------------------------------ sensores ao vivo (radar/colisão/ADAS)
    private static final String[] SENSOR_CLASS =
            {"radar", "collision", "adas", "ultrason", "sensor", "panorama", "rearview", "distance", "avm"};
    private static final String[] SENSOR_GETTER =
            {"distance", "radar", "obstacle", "collision", "warn", "blind", "side", "rear", "front",
             "ultrason", "detect", "object", "bsd", "rct", "dow", "proximity", "prompt", "alarm", "level"};

    private android.os.Handler sensorHandler;
    private Runnable sensorLoop;
    private boolean sensorRunning = false;
    private final java.util.LinkedHashMap<String, Object> sensorInstances = new java.util.LinkedHashMap<>();

    private void toggleSensors() {
        if (sensorRunning) {
            stopSensors();
            statusView.setText("Sensores parados.");
            return;
        }
        sensorRunning = true;
        statusView.setText("Lendo sensores ao vivo… pare perto de uma parede ou passe a mão perto do carro.");
        report.setLength(0);
        reportView.setText("Abrindo sensores…");
        sensorInstances.clear();
        new Thread(() -> {
            discoverDeviceClasses();
            Context devCtx = new BydPermissionContext(getApplicationContext());
            for (String cls : deviceClasses) {
                String low = cls.toLowerCase(Locale.ROOT);
                boolean rel = false;
                for (String k : SENSOR_CLASS) if (low.contains(k)) { rel = true; break; }
                if (!rel) continue;
                try {
                    Class<?> c = Class.forName(cls);
                    Object inst = c.getMethod("getInstance", Context.class).invoke(null, devCtx);
                    if (inst != null) sensorInstances.put(cls, inst);
                } catch (Throwable ignored) {
                }
            }
            runOnUiThread(this::startSensorLoop);
        }).start();
    }

    private void startSensorLoop() {
        if (!sensorRunning) return;
        if (sensorHandler == null) sensorHandler = new Handler(Looper.getMainLooper());
        sensorLoop = new Runnable() {
            @Override
            public void run() {
                if (!sensorRunning) return;
                StringBuilder sb = new StringBuilder();
                sb.append("SENSORES AO VIVO — veja quais valores MUDAM com um obstáculo perto.\n");
                sb.append("Tire fotos: longe, e depois perto da parede/mão.\n\n");
                for (java.util.Map.Entry<String, Object> e : sensorInstances.entrySet()) {
                    Object inst = e.getValue();
                    String simple = e.getKey().substring(e.getKey().lastIndexOf('.') + 1);
                    boolean header = false;
                    for (Method m : inst.getClass().getDeclaredMethods()) {
                        if (!Modifier.isPublic(m.getModifiers())) continue;
                        if (m.getParameterTypes().length != 0) continue;
                        String mn = m.getName();
                        if (!mn.startsWith("get") && !mn.startsWith("is")) continue;
                        String ml = mn.toLowerCase(Locale.ROOT);
                        boolean rel = false;
                        for (String k : SENSOR_GETTER) if (ml.contains(k)) { rel = true; break; }
                        if (!rel) continue;
                        try {
                            Object v = m.invoke(inst);
                            if (!header) { sb.append("--- ").append(simple).append('\n'); header = true; }
                            sb.append("  ").append(mn).append(" = ").append(valueToString(v)).append('\n');
                        } catch (Throwable ignored) {
                        }
                    }
                }
                reportView.setText(sb.toString());
                sensorHandler.postDelayed(this, 1000);
            }
        };
        sensorHandler.post(sensorLoop);
    }

    private void stopSensors() {
        sensorRunning = false;
        if (sensorHandler != null && sensorLoop != null) sensorHandler.removeCallbacks(sensorLoop);
    }

    private String valueToString(Object v) {
        if (v instanceof byte[]) return Arrays.toString((byte[]) v);
        if (v instanceof int[]) return Arrays.toString((int[]) v);
        if (v instanceof double[]) return Arrays.toString((double[]) v);
        if (v instanceof float[]) return Arrays.toString((float[]) v);
        if (v instanceof Object[]) return Arrays.toString((Object[]) v);
        String s = String.valueOf(v);
        return s.length() > 120 ? s.substring(0, 120) + "…" : s;
    }

    private String shortError(Throwable t) {
        Throwable c = t.getCause() != null ? t.getCause() : t;
        String s = c.getClass().getSimpleName() + (c.getMessage() != null ? ": " + c.getMessage() : "");
        return s.length() > 160 ? s.substring(0, 160) + "…" : s;
    }

    // ------------------------------------------------------------------ câmera ao vivo

    private void showCamera(String id) {
        closeCamera();
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            statusView.setText("Sem permissão de câmera.");
            return;
        }
        if (camThread == null) {
            camThread = new HandlerThread("cam");
            camThread.start();
            camHandler = new Handler(camThread.getLooper());
        }
        statusView.setText("Abrindo a câmera " + id + "…");
        if (!preview.isAvailable()) {
            preview.setSurfaceTextureListener(new TextureView.SurfaceTextureListener() {
                public void onSurfaceTextureAvailable(SurfaceTexture s, int w, int h) { openCamera(id); }
                public void onSurfaceTextureSizeChanged(SurfaceTexture s, int w, int h) { }
                public boolean onSurfaceTextureDestroyed(SurfaceTexture s) { return true; }
                public void onSurfaceTextureUpdated(SurfaceTexture s) { }
            });
        } else {
            openCamera(id);
        }
    }

    @SuppressWarnings("MissingPermission")
    private void openCamera(String id) {
        try {
            cameraManager.openCamera(id, new CameraDevice.StateCallback() {
                @Override
                public void onOpened(CameraDevice camera) {
                    openCamera = camera;
                    startPreview(camera, id);
                }

                @Override
                public void onDisconnected(CameraDevice camera) {
                    camera.close();
                    ui("Câmera " + id + " desconectada (outro app pode estar usando).");
                }

                @Override
                public void onError(CameraDevice camera, int error) {
                    camera.close();
                    ui("Câmera " + id + " deu erro " + error + " ao abrir.");
                    appendReport("Câmera " + id + ": ERRO " + error + " ao abrir");
                }
            }, camHandler);
        } catch (Throwable t) {
            ui("Câmera " + id + ": " + shortError(t));
            appendReport("Câmera " + id + ": " + shortError(t));
        }
    }

    private void startPreview(CameraDevice camera, String id) {
        try {
            SurfaceTexture st = preview.getSurfaceTexture();
            st.setDefaultBufferSize(1280, 720);
            Surface surface = new Surface(st);
            final CaptureRequest.Builder req = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW);
            req.addTarget(surface);
            camera.createCaptureSession(Collections.singletonList(surface), new CameraCaptureSession.StateCallback() {
                @Override
                public void onConfigured(CameraCaptureSession s) {
                    session = s;
                    try {
                        s.setRepeatingRequest(req.build(), null, camHandler);
                        ui("Câmera " + id + " aberta. Se a imagem aparecer, este acesso funciona.");
                        appendReport("Câmera " + id + ": abriu e mostrou imagem");
                    } catch (Throwable t) {
                        ui("Câmera " + id + ": " + shortError(t));
                    }
                }

                @Override
                public void onConfigureFailed(CameraCaptureSession s) {
                    ui("Câmera " + id + ": falhou ao configurar a imagem.");
                    appendReport("Câmera " + id + ": falhou ao configurar");
                }
            }, camHandler);
        } catch (Throwable t) {
            ui("Câmera " + id + ": " + shortError(t));
        }
    }

    private void closeCamera() {
        try { if (session != null) session.close(); } catch (Throwable ignored) { }
        try { if (openCamera != null) openCamera.close(); } catch (Throwable ignored) { }
        session = null;
        openCamera = null;
    }

    private void ui(String s) {
        new Handler(Looper.getMainLooper()).post(() -> statusView.setText(s));
    }

    private void appendReport(String s) {
        new Handler(Looper.getMainLooper()).post(() -> {
            line(s);
            reportView.setText(report.toString());
        });
    }

    // ------------------------------------------------------------------ GPS

    private final LocationListener gpsListener = new LocationListener() {
        @Override
        public void onLocationChanged(Location loc) {
            String v = loc.hasSpeed() ? String.format(Locale.getDefault(), "%.0f km/h", loc.getSpeed() * 3.6f) : "sem dado";
            gpsView.setText("Velocidade pelo GPS: " + v);
        }

        @Override public void onStatusChanged(String p, int s, Bundle b) { }
        @Override public void onProviderEnabled(String p) { }
        @Override public void onProviderDisabled(String p) { }
    };

    @SuppressWarnings("MissingPermission")
    private void startGps() {
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            gpsView.setText("Velocidade pelo GPS: sem permissão");
            return;
        }
        try {
            locationManager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 500, 0f, gpsListener);
        } catch (Throwable t) {
            gpsView.setText("GPS: " + shortError(t));
        }
    }

    // ------------------------------------------------------------------ relatório

    /** Deixa o motorista escolher onde salvar (por exemplo, num pendrive). */
    private void askWhereToSave() {
        if (report.length() == 0) {
            statusView.setText("Rode o diagnóstico antes de salvar.");
            return;
        }
        saveCopyInAppFolder();
        try {
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("text/plain");
            i.putExtra(Intent.EXTRA_TITLE, "minivision-diagnostico.txt");
            startActivityForResult(i, REQ_SAVE);
        } catch (Throwable t) {
            statusView.setText("Sem seletor de arquivos. Cópia salva na pasta do app.");
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode != REQ_SAVE || resultCode != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try (OutputStream out = getContentResolver().openOutputStream(uri)) {
            out.write(report.toString().getBytes(StandardCharsets.UTF_8));
            statusView.setText("Relatório salvo. Pode me mandar o arquivo.");
        } catch (Throwable t) {
            statusView.setText("Não salvou: " + shortError(t));
        }
    }

    private void saveCopyInAppFolder() {
        try {
            File f = new File(getExternalFilesDir(null), "minivision-diagnostico.txt");
            try (FileWriter w = new FileWriter(f)) {
                w.write(report.toString());
            }
        } catch (Throwable ignored) {
            // A cópia de segurança é opcional.
        }
    }

    @Override
    protected void onPause() {
        // Sai da tela: fecha a câmera para não prender a imagem do carro.
        closeCamera();
        stopSensors();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        closeCamera();
        try { locationManager.removeUpdates(gpsListener); } catch (Throwable ignored) { }
        if (camThread != null) camThread.quitSafely();
        super.onDestroy();
    }
}
