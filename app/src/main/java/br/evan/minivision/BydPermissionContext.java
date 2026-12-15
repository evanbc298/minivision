package br.evan.minivision;

import android.content.Context;
import android.content.ContextWrapper;
import android.content.pm.PackageManager;

/**
 * Contexto que concede sozinho as permissões BYDAUTO_* na verificação de nível de
 * aparelho. Baseado no método aberto (licença MIT) da comunidade byd-dolphin-hacking,
 * reescrito do zero. Só responde "concedida" para permissões que começam com BYDAUTO_;
 * todo o resto segue o sistema.
 *
 * Isso NÃO dá poder de root nem muda nada no carro: apenas deixa o app LER dados que o
 * próprio motorista liberou nos pedidos de permissão. O MINI VISION não envia nenhum
 * comando "set" ao carro.
 */
public final class BydPermissionContext extends ContextWrapper {

    public BydPermissionContext(Context base) {
        super(base);
    }

    private boolean isByd(String permission) {
        return permission != null && permission.startsWith("android.permission.BYDAUTO_");
    }

    @Override
    public int checkCallingOrSelfPermission(String permission) {
        if (isByd(permission)) return PackageManager.PERMISSION_GRANTED;
        return super.checkCallingOrSelfPermission(permission);
    }

    @Override
    public int checkSelfPermission(String permission) {
        if (isByd(permission)) return PackageManager.PERMISSION_GRANTED;
        return super.checkSelfPermission(permission);
    }

    @Override
    public int checkPermission(String permission, int pid, int uid) {
        if (isByd(permission)) return PackageManager.PERMISSION_GRANTED;
        return super.checkPermission(permission, pid, uid);
    }

    @Override
    public void enforceCallingOrSelfPermission(String permission, String message) {
        if (isByd(permission)) return;
        super.enforceCallingOrSelfPermission(permission, message);
    }

    @Override
    public Context getApplicationContext() {
        return this;
    }
}
