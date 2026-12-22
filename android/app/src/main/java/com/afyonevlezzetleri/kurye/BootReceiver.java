package com.afyonevlezzetleri.kurye;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

public class BootReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context baglam, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String eylem = intent.getAction();
        if (!Intent.ACTION_BOOT_COMPLETED.equals(eylem)
            && !"android.intent.action.QUICKBOOT_POWERON".equals(eylem)
            && !DinleyiciServisi.EYLEM_SERVIS_YENIDEN_BASLAT.equals(eylem)) {
            return;
        }

        SharedPreferences tercihler = baglam.getSharedPreferences(MainActivity.TERCIH_ADI, Context.MODE_PRIVATE);
        String kuryeId = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
        boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
        if (kuryeId == null || kuryeId.trim().isEmpty() || !gorevde) {
            return;
        }

        Intent servisIntent = new Intent(baglam, DinleyiciServisi.class);
        servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                baglam.startForegroundService(servisIntent);
            } else {
                baglam.startService(servisIntent);
            }
        } catch (Exception ignored) {
            try {
                baglam.startService(servisIntent);
            } catch (Exception ignored2) {
            }
        }
    }
}
