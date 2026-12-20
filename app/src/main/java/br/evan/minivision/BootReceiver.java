package br.evan.minivision;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Quando a central liga (ou o app é atualizado), sobe o serviço que abre o MINI VISION sozinho. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!ctx.getSharedPreferences("minivision", Context.MODE_PRIVATE).getBoolean("autoStart", true)) return;
        KeepService.start(ctx);
        KeepService.openPanel(ctx, String.valueOf(intent.getAction()));
    }
}
