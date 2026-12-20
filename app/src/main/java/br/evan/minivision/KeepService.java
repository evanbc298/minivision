package br.evan.minivision;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.IBinder;

/**
 * Fica acordado em segundo plano só para uma coisa: quando a tela da central acende (o carro foi ligado),
 * trazer o MINI VISION para a frente. Não lê nem comanda nada.
 */
public class KeepService extends Service {
    private BroadcastReceiver wake;
    private static long lastOpen = 0;

    static void start(Context ctx) {
        try {
            Intent i = new Intent(ctx, KeepService.class);
            if (android.os.Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i); else ctx.startService(i);
        } catch (Throwable ignore) { }
    }

    static void openPanel(Context ctx) { openPanel(ctx, ""); }

    static void openPanel(Context ctx, String why) {
        long now = System.currentTimeMillis();
        if (now - lastOpen < 4000) return;
        lastOpen = now;
        try { ctx.getSharedPreferences("minivision", Context.MODE_PRIVATE).edit().putString("autoLast", new java.text.SimpleDateFormat("dd/MM HH:mm:ss", java.util.Locale.US).format(new java.util.Date()) + " · " + why).apply(); } catch (Throwable ignore) { }
        try {
            ctx.startActivity(new Intent(ctx, PanelActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP));
        } catch (Throwable ignore) { }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (android.os.Build.VERSION.SDK_INT >= 26) {
                NotificationChannel ch = new NotificationChannel("manter", "Abrir ao ligar o carro", NotificationManager.IMPORTANCE_MIN);
                nm.createNotificationChannel(ch);
            }
            Notification.Builder b = android.os.Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "manter") : new Notification.Builder(this);
            startForeground(7, b.setContentTitle("MINI VISION").setContentText("Pronto para abrir ao ligar o carro")
                    .setSmallIcon(android.R.drawable.ic_menu_compass).build());
        } catch (Throwable ignore) { }
        wake = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                if (getSharedPreferences("minivision", MODE_PRIVATE).getBoolean("autoStart", true)) openPanel(c, String.valueOf(i.getAction()));
            }
        };
        IntentFilter f = new IntentFilter(Intent.ACTION_SCREEN_ON);
        f.addAction(Intent.ACTION_USER_PRESENT);
        f.addAction("com.byd.action.ACC_ON");
        f.addAction("com.byd.action.IGN_ON");
        f.addAction("com.byd.accmode.ACC_MODE_CHANGED");
        f.addAction(Intent.ACTION_POWER_CONNECTED);
        registerReceiver(wake, f);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }

    @Override
    public void onDestroy() {
        try { if (wake != null) unregisterReceiver(wake); } catch (Throwable ignore) { }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
