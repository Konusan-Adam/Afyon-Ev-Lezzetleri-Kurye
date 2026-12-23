package com.afyonevlezzetleri.kurye;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.File;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TimeZone;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

public class DinleyiciServisi extends Service {

    public static volatile boolean uygulamaOnPlanda = false;

    private static final String LOG_ETIKETI = "AfyonKuryeServis";

    public static final String EYLEM_ZIL_CAL = "com.afyonevlezzetleri.kurye.EYLEM_ZIL_CAL";
    public static final String EYLEM_ZIL_SUSTUR = "com.afyonevlezzetleri.kurye.EYLEM_ZIL_SUSTUR";
    public static final String EYLEM_OTURUM_GUNCELLENDI = "com.afyonevlezzetleri.kurye.EYLEM_OTURUM_GUNCELLENDI";
    public static final String EYLEM_SERVIS_YENIDEN_BASLAT = "com.afyonevlezzetleri.kurye.EYLEM_SERVIS_YENIDEN_BASLAT";
    public static final String EKSTRA_BASLIK = "baslik";
    public static final String EKSTRA_MESAJ = "mesaj";
    public static final String EKSTRA_KESINTISIZ = "kesintisiz";
    public static final String EKSTRA_SURE_SN = "sure_sn";

    private static final String MARIADB_API_TABAN_URL = "https://api.afyonevlezzetleri.com.tr/api.php";
    private static final String VARSAYILAN_PHP_API_ANAHTARI = "5v2rJMA9-afyonevlezzetleri-5v2rJMA9";

    private static final String ESKI_GOREV_KANAL_ID = "afyon_kurye_gorev_kanali";
    private static final String GOREV_KANAL_ID = "afyon_kurye_gorev_kanali_sessiz_v2";
    private static final String ALARM_KANAL_ID = "afyon_kurye_siparis_alarmi";
    private static final int ON_PLAN_BILDIRIM_ID = 3001;
    private static final int ALARM_BILDIRIM_ID = 3002;
    private static final int YENIDEN_BASLAT_ISTEK_KODU = 3099;

    private PowerManager.WakeLock kismiKilit;
    private ScheduledExecutorService zamanlayici;
    private LocationManager konumYoneticisi;
    private LocationListener konumDinleyici;
    private volatile Location sonKonum;
    private volatile boolean konumTakibiAktif = false;
    private volatile boolean konumServisTipiAktif = false;
    private volatile boolean gpsKayitliMi = false;
    private volatile boolean agKayitliMi = false;
    private long sonKonumGonderimZamaniMs = 0L;
    private long sonProfilSinyalZamaniMs = 0L;
    private volatile Boolean sonGonderilenGpsAcikMi = null;
    private volatile String sonGonderilenKonumIzni = "";
    private final Set<String> bilinenSiparisler = new HashSet<>();
    private final Set<String> bilinenIptaller = new HashSet<>();
    private final Map<String, String> sonZamanHaritasi = new HashMap<>();
    private final Handler anaIsParcacigi = new Handler(Looper.getMainLooper());
    private MediaPlayer aktifCalar;
    private String phpApiAnahtari = VARSAYILAN_PHP_API_ANAHTARI;
    private volatile String sonGorevBildirimMetni = "";

    @Override
    public void onCreate() {
        super.onCreate();
        bildirimKanallariniOlustur();
        apiAnahtariniOku();

        PowerManager gucYonetimi = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (gucYonetimi != null) {
            kismiKilit = gucYonetimi.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "AfyonKurye::DinleyiciKilidi");
            kismiKilit.setReferenceCounted(false);
            kismiKilit.acquire(15 * 60 * 1000L);
        }

        onPlanServisiniBaslat("Afyon Kurye aktif — arka plan takibi ve bildirimler hazır.");
        canliDinlemeyiBaslat();
    }

    private void onPlanServisiniBaslat(String icerikMetni) {
        Notification bildirim = gorevBildirimiOlustur(icerikMetni);
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                int tip = ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC;
                boolean konumIzin = konumIzniVarMi();
                if (konumIzin) {
                    tip |= ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION;
                }
                startForeground(ON_PLAN_BILDIRIM_ID, bildirim, tip);
                konumServisTipiAktif = konumIzin;
            } else {
                startForeground(ON_PLAN_BILDIRIM_ID, bildirim);
                konumServisTipiAktif = konumIzniVarMi();
            }
        } catch (Exception hata) {
            konumServisTipiAktif = false;
            Log.w(LOG_ETIKETI, "LOCATION tipiyle startForeground başarısız, DATA_SYNC deneniyor: " + hata.getMessage());
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    startForeground(ON_PLAN_BILDIRIM_ID, bildirim, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
                } else {
                    startForeground(ON_PLAN_BILDIRIM_ID, bildirim);
                }
            } catch (Exception icHata) {
                Log.w(LOG_ETIKETI, "DATA_SYNC startForeground hatası: " + icHata.getMessage());
            }
        }
    }

    private void bildirimMetniniGuncelle(String icerikMetni) {
        String temizMetin = icerikMetni != null ? icerikMetni : "";
        if (temizMetin.equals(sonGorevBildirimMetni)) {
            return;
        }
        sonGorevBildirimMetni = temizMetin;
        try {
            NotificationManager bildirimYoneticisi = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (bildirimYoneticisi != null) {
                bildirimYoneticisi.notify(ON_PLAN_BILDIRIM_ID, gorevBildirimiOlustur(temizMetin));
            }
        } catch (Exception ignored) {
        }
    }

    private boolean oturumAcikVeGorevdeMi() {
        try {
            SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
            String kuryeId = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
            boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
            return kuryeId != null && !kuryeId.trim().isEmpty() && gorevde;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void yenidenBaslatmaPlanla(long gecikmeMs) {
        if (!oturumAcikVeGorevdeMi()) return;
        try {
            AlarmManager alarmYoneticisi = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
            if (alarmYoneticisi == null) return;
            Intent intent = new Intent(getApplicationContext(), BootReceiver.class);
            intent.setAction(EYLEM_SERVIS_YENIDEN_BASLAT);
            PendingIntent bekleyen = PendingIntent.getBroadcast(
                getApplicationContext(),
                YENIDEN_BASLAT_ISTEK_KODU,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
            );
            long tetikZamani = SystemClock.elapsedRealtime() + Math.max(1500L, gecikmeMs);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmYoneticisi.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, tetikZamani, bekleyen);
            } else {
                alarmYoneticisi.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, tetikZamani, bekleyen);
            }
        } catch (Exception hata) {
            Log.w(LOG_ETIKETI, "Yeniden başlatma alarmı planlanamadı: " + hata.getMessage());
        }
    }

    @Override
    public int onStartCommand(Intent intent, int bayraklar, int baslangicId) {
        if (intent == null) {
            if (!uygulamaOnPlanda && oturumAcikVeGorevdeMi()) {
                if (!konumServisTipiAktif && konumIzniVarMi()) {
                    onPlanServisiniBaslat("Afyon Kurye aktif — arka plan takibi yeniden bağlandı.");
                }
                konumTakibiniBaslat();
            }
            return START_STICKY;
        }

        String eylem = intent.getAction();
        if (EYLEM_ZIL_CAL.equals(eylem)) {
            String baslik = intent.getStringExtra(EKSTRA_BASLIK);
            String mesaj = intent.getStringExtra(EKSTRA_MESAJ);
            boolean kesintisiz = intent.getBooleanExtra(EKSTRA_KESINTISIZ, true);
            int sureSn = intent.getIntExtra(EKSTRA_SURE_SN, 15);
            alarmTetikle(
                baslik != null ? baslik : "Yeni Kurye Görevi!",
                mesaj != null ? mesaj : "Teslime hazır yeni sipariş bekliyor.",
                kesintisiz,
                sureSn,
                true
            );
        } else if (EYLEM_ZIL_SUSTUR.equals(eylem)) {
            alarmiSustur();
        } else if (EYLEM_OTURUM_GUNCELLENDI.equals(eylem) || EYLEM_SERVIS_YENIDEN_BASLAT.equals(eylem)) {
            SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
            String kuryeAdi = tercihler.getString(MainActivity.ANAHTAR_KURYE_ADI, "Kurye");
            String aktifRol = tercihler.getString(MainActivity.ANAHTAR_ROL, "kurye");
            boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
            boolean molada = tercihler.getBoolean(MainActivity.ANAHTAR_MOLADA, false);
            boolean kuryeRolu = kuryeRoluMu(aktifRol);

            String durumMetni = kuryeAdi + (
                !gorevde
                    ? " pasif."
                    : (molada ? " molada — çevrimiçi, görev dışı." : " görevde — arka plan konum & paket takibi açık.")
            );
            if (!konumServisTipiAktif && konumIzniVarMi()) {
                onPlanServisiniBaslat(durumMetni);
            } else if (uygulamaOnPlanda) {
                onPlanServisiniBaslat(durumMetni);
            } else {
                bildirimMetniniGuncelle(durumMetni);
            }

            if (uygulamaOnPlanda) {
                konumTakibiniDurdur();
            } else if (!gorevde) {
                konumTakibiniDurdur();
            } else if (kuryeRolu) {
                sonKonumGonderimZamaniMs = 0L;
                if (molada) {
                    konumTakibiniDurdur();
                } else {
                    konumTakibiniBaslat();
                }
                final String kuryeIdKopya = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
                if (kuryeIdKopya != null && !kuryeIdKopya.trim().isEmpty()
                    && zamanlayici != null && !zamanlayici.isShutdown()) {
                    zamanlayici.execute(() -> {
                        try {
                            SharedPreferences guncelTercih = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
                            kuryeArkaPlanSinyaliGonder(guncelTercih, kuryeIdKopya.trim());
                        } catch (Throwable ignored) {
                        }
                    });
                }
            }
        }
        return START_STICKY;
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        uygulamaOnPlanda = false;
        if (oturumAcikVeGorevdeMi()) {
            sonKonumGonderimZamaniMs = 0L;
            konumTakibiniBaslat();
            yenidenBaslatmaPlanla(2000L);
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        alarmiSustur();
        konumTakibiniDurdur();
        if (zamanlayici != null) {
            zamanlayici.shutdownNow();
        }
        if (kismiKilit != null && kismiKilit.isHeld()) {
            kismiKilit.release();
        }
        if (oturumAcikVeGorevdeMi()) {
            yenidenBaslatmaPlanla(3000L);
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void bildirimKanallariniOlustur() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager yonetici = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (yonetici == null) return;

        try {
            yonetici.deleteNotificationChannel(ESKI_GOREV_KANAL_ID);
        } catch (Exception ignored) {
        }

        NotificationChannel gorevKanali = new NotificationChannel(
            GOREV_KANAL_ID,
            "Kurye Görev Takibi",
            NotificationManager.IMPORTANCE_LOW
        );
        gorevKanali.setDescription("Kurye arka plan dinleme servisi durumu");
        gorevKanali.enableVibration(false);
        gorevKanali.setVibrationPattern(null);
        gorevKanali.setSound(null, null);
        gorevKanali.enableLights(false);
        gorevKanali.setShowBadge(false);
        yonetici.createNotificationChannel(gorevKanali);

        NotificationChannel alarmKanali = new NotificationChannel(
            ALARM_KANAL_ID,
            "Acil Kurye Alarmı",
            NotificationManager.IMPORTANCE_HIGH
        );
        alarmKanali.setDescription("Yeni paket, şube teslimatı veya iptal uyarısı");
        alarmKanali.enableVibration(true);
        alarmKanali.setVibrationPattern(new long[]{0, 450, 200, 450, 200, 600});
        alarmKanali.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        alarmKanali.setSound(null, null);
        yonetici.createNotificationChannel(alarmKanali);
    }

    private Notification gorevBildirimiOlustur(String icerikMetni) {
        sonGorevBildirimMetni = icerikMetni != null ? icerikMetni : "";
        Intent acilisIntent = new Intent(this, MainActivity.class);
        PendingIntent bekleyenIntent = PendingIntent.getActivity(
            this,
            0,
            acilisIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder kurucu = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, GOREV_KANAL_ID)
            : new Notification.Builder(this);

        return kurucu
            .setContentTitle("Afyon Kurye")
            .setContentText(sonGorevBildirimMetni)
            .setSmallIcon(android.R.drawable.ic_popup_sync)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setDefaults(0)
            .setContentIntent(bekleyenIntent)
            .build();
    }

    private synchronized void alarmiSustur() {
        anaIsParcacigi.removeCallbacksAndMessages(null);
        if (aktifCalar != null) {
            try {
                if (aktifCalar.isPlaying()) {
                    aktifCalar.stop();
                }
                aktifCalar.release();
            } catch (Exception ignored) {
            }
            aktifCalar = null;
        }
        NotificationManager yonetici = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (yonetici != null) {
            yonetici.cancel(ALARM_BILDIRIM_ID);
        }
    }

    private void alarmTetikle(String baslik, String mesaj, boolean kesintisiz, int sureSn, boolean zorlaCal) {
        // Ekran açık ve uygulama ön plandaysa (zorunlu test değilse) çift ses olmaması için sesi WebView çalar
        if (uygulamaOnPlanda && !zorlaCal) {
            bildirimGoster(baslik, mesaj);
            return;
        }

        PowerManager gucYonetimi = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (gucYonetimi != null) {
            @SuppressWarnings("deprecation")
            PowerManager.WakeLock ekranKilidi = gucYonetimi.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP,
                "AfyonKurye::AlarmUyandirma"
            );
            ekranKilidi.acquire(12000L);
        }

        Vibrator titresim = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (titresim != null && titresim.hasVibrator()) {
            long[] desen = new long[]{0, 450, 150, 450, 150, 600};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                titresim.vibrate(VibrationEffect.createWaveform(desen, -1));
            } else {
                titresim.vibrate(desen, -1);
            }
        }

        medyaCalarBaslat(kesintisiz, sureSn);
        bildirimGoster(baslik, mesaj);
    }

    private synchronized void medyaCalarBaslat(boolean kesintisiz, int sureSn) {
        alarmiSustur();

        SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
        String seciliKimlik = tercihler.getString(MainActivity.ANAHTAR_ZIL_KIMLIK, "korna_klasik");
        float sesSeviyesi = tercihler.getFloat(MainActivity.ANAHTAR_ZIL_SES_SEVIYESI, 0.9f);

        try {
            MediaPlayer calar = new MediaPlayer();
            calar.setAudioAttributes(
                new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build()
            );

            File ozelDosya = new File(getFilesDir(), MainActivity.OZEL_ZIL_DOSYASI);
            boolean kaynakHazir = false;

            if ("ozel".equals(seciliKimlik) && ozelDosya.exists() && ozelDosya.length() > 0) {
                calar.setDataSource(ozelDosya.getAbsolutePath());
                kaynakHazir = true;
            } else {
                int rawId = getResources().getIdentifier("zil_" + seciliKimlik, "raw", getPackageName());
                if (rawId == 0) {
                    rawId = getResources().getIdentifier("zil_korna_klasik", "raw", getPackageName());
                }
                if (rawId != 0) {
                    Uri rawUri = Uri.parse("android.resource://" + getPackageName() + "/" + rawId);
                    calar.setDataSource(getApplicationContext(), rawUri);
                    kaynakHazir = true;
                }
            }

            if (!kaynakHazir) {
                Uri varsayilanAlarm = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (varsayilanAlarm == null) {
                    varsayilanAlarm = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
                }
                calar.setDataSource(getApplicationContext(), varsayilanAlarm);
            }

            calar.setLooping(kesintisiz);
            calar.setVolume(sesSeviyesi, sesSeviyesi);
            calar.prepare();
            calar.start();
            aktifCalar = calar;

            long durdurmaMs = Math.max(3000L, Math.min(sureSn * 1000L, 60000L));
            anaIsParcacigi.postDelayed(this::alarmiSustur, durdurmaMs);
        } catch (Exception ignored) {
        }
    }

    private void bildirimGoster(String baslik, String mesaj) {
        Intent tamEkranIntent = new Intent(this, MainActivity.class);
        tamEkranIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent tamEkranBekleyen = PendingIntent.getActivity(
            this,
            1,
            tamEkranIntent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        Notification.Builder kurucu = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, ALARM_KANAL_ID)
            : new Notification.Builder(this);

        Notification bildirim = kurucu
            .setContentTitle(baslik)
            .setContentText(mesaj)
            .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
            .setAutoCancel(true)
            .setContentIntent(tamEkranBekleyen)
            .setFullScreenIntent(tamEkranBekleyen, true)
            .build();

        NotificationManager yonetici = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (yonetici != null) {
            yonetici.notify(ALARM_BILDIRIM_ID, bildirim);
        }
    }

    private void apiAnahtariniOku() {
        try (InputStream girdi = getAssets().open("www/apk-meta.json");
             BufferedReader okuyucu = new BufferedReader(new InputStreamReader(girdi, StandardCharsets.UTF_8))) {
            StringBuilder sb = new StringBuilder();
            String satir;
            while ((satir = okuyucu.readLine()) != null) {
                sb.append(satir);
            }
            JSONObject meta = new JSONObject(sb.toString());
            String anahtar = meta.optString("phpApiKey", "").trim();
            if (!anahtar.isEmpty()) {
                phpApiAnahtari = anahtar;
            }
        } catch (Exception ignored) {
        }
    }

    private boolean kuryeRoluMu(String rol) {
        String temiz = rol != null ? rol.trim().toLowerCase(Locale.ROOT) : "kurye";
        if (temiz.isEmpty()) return true;
        return !"mutfak".equals(temiz)
            && !"ev_mutfagi".equals(temiz)
            && !"restoran".equals(temiz)
            && !"asci".equals(temiz)
            && !"sube".equals(temiz)
            && !"gel_al_subesi".equals(temiz)
            && !"sube_yoneticisi".equals(temiz)
            && !"admin".equals(temiz)
            && !"patron".equals(temiz)
            && !"super_admin".equals(temiz);
    }

    private boolean konumIzniVarMi() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean konumSaglayiciAcikMi() {
        try {
            LocationManager yonetici = konumYoneticisi != null
                ? konumYoneticisi
                : (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (yonetici == null) return false;
            boolean gps = yonetici.isProviderEnabled(LocationManager.GPS_PROVIDER);
            boolean ag = yonetici.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return yonetici.isLocationEnabled() && (gps || ag);
            }
            return gps || ag;
        } catch (Exception ignored) {
            return false;
        }
    }

    private void konumDurumDegisiminiHemenBildir() {
        if (zamanlayici == null || zamanlayici.isShutdown()) return;
        zamanlayici.execute(() -> {
            try {
                SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
                String aktifId = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
                boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
                if (aktifId != null && !aktifId.trim().isEmpty() && gorevde) {
                    kuryeArkaPlanSinyaliGonder(tercihler, aktifId.trim());
                }
            } catch (Throwable ignored) {
            }
        });
    }

    private void konumTakibiniBaslat() {
        if (!konumIzniVarMi()) return;

        anaIsParcacigi.post(() -> {
            if (uygulamaOnPlanda) return;
            try {
                konumYoneticisi = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
                if (konumYoneticisi == null) return;

                boolean gpsAktif = konumYoneticisi.isProviderEnabled(LocationManager.GPS_PROVIDER);
                boolean agAktif = konumYoneticisi.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
                if (konumTakibiAktif && (gpsKayitliMi == gpsAktif) && (agKayitliMi == agAktif)) {
                    return;
                }

                if (konumDinleyici != null) {
                    try {
                        konumYoneticisi.removeUpdates(konumDinleyici);
                    } catch (Exception ignored) {
                    }
                }

                konumDinleyici = new LocationListener() {
                    @Override
                    public void onLocationChanged(Location konum) {
                        if (konumGecerliMi(konum)) {
                            sonKonum = konum;
                            if (!uygulamaOnPlanda && zamanlayici != null && !zamanlayici.isShutdown()) {
                                zamanlayici.execute(() -> {
                                    try {
                                        SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
                                        String aktifId = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
                                        boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
                                        boolean molada = tercihler.getBoolean(MainActivity.ANAHTAR_MOLADA, false);
                                        if (aktifId != null && !aktifId.trim().isEmpty() && gorevde && !molada) {
                                            kuryeArkaPlanSinyaliGonder(tercihler, aktifId.trim());
                                        }
                                    } catch (Throwable ignored) {
                                    }
                                });
                            }
                        }
                    }

                    @Override
                    public void onStatusChanged(String saglayici, int durum, Bundle ekler) {
                    }

                    @Override
                    public void onProviderEnabled(String saglayici) {
                        konumTakibiAktif = false;
                        konumTakibiniBaslat();
                        konumDurumDegisiminiHemenBildir();
                    }

                    @Override
                    public void onProviderDisabled(String saglayici) {
                        konumTakibiAktif = false;
                        konumDurumDegisiminiHemenBildir();
                    }
                };

                boolean gpsKayitli = false;
                boolean agKayitli = false;
                boolean herhangiKayitli = false;
                if (gpsAktif) {
                    Location sonGps = konumYoneticisi.getLastKnownLocation(LocationManager.GPS_PROVIDER);
                    if (konumGecerliMi(sonGps) && (sonKonum == null || sonGps.getTime() > sonKonum.getTime())) {
                        sonKonum = sonGps;
                    }
                    konumYoneticisi.requestLocationUpdates(
                        LocationManager.GPS_PROVIDER,
                        5000L,
                        0f,
                        konumDinleyici,
                        Looper.getMainLooper()
                    );
                    gpsKayitli = true;
                    herhangiKayitli = true;
                }

                if (agAktif) {
                    Location sonAg = konumYoneticisi.getLastKnownLocation(LocationManager.NETWORK_PROVIDER);
                    if (konumGecerliMi(sonAg) && (sonKonum == null || sonAg.getTime() > sonKonum.getTime())) {
                        sonKonum = sonAg;
                    }
                    konumYoneticisi.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER,
                        5000L,
                        0f,
                        konumDinleyici,
                        Looper.getMainLooper()
                    );
                    agKayitli = true;
                    herhangiKayitli = true;
                }

                if (konumYoneticisi.isProviderEnabled(LocationManager.PASSIVE_PROVIDER)) {
                    Location sonPasif = konumYoneticisi.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER);
                    if (konumGecerliMi(sonPasif) && (sonKonum == null || sonPasif.getTime() > sonKonum.getTime())) {
                        sonKonum = sonPasif;
                    }
                    konumYoneticisi.requestLocationUpdates(
                        LocationManager.PASSIVE_PROVIDER,
                        3000L,
                        0f,
                        konumDinleyici,
                        Looper.getMainLooper()
                    );
                    herhangiKayitli = true;
                }

                gpsKayitliMi = gpsKayitli;
                agKayitliMi = agKayitli;
                konumTakibiAktif = herhangiKayitli;
            } catch (SecurityException hata) {
                Log.w(LOG_ETIKETI, "Arka plan konum izni hatası: " + hata.getMessage());
                gpsKayitliMi = false;
                agKayitliMi = false;
                konumTakibiAktif = false;
            } catch (Exception hata) {
                Log.w(LOG_ETIKETI, "Konum takibi başlatma hatası: " + hata.getMessage());
                gpsKayitliMi = false;
                agKayitliMi = false;
                konumTakibiAktif = false;
            }
        });
    }

    private void konumTakibiniDurdur() {
        konumTakibiAktif = false;
        gpsKayitliMi = false;
        agKayitliMi = false;
        anaIsParcacigi.post(() -> {
            if (konumYoneticisi != null && konumDinleyici != null) {
                try {
                    konumYoneticisi.removeUpdates(konumDinleyici);
                } catch (Exception ignored) {
                }
                konumDinleyici = null;
            }
        });
    }

    private Location dahaYeniKonumuSec(Location mevcut, Location aday) {
        if (!konumGecerliMi(aday)) return mevcut;
        if (!konumGecerliMi(mevcut)) return aday;
        return aday.getTime() >= mevcut.getTime() ? aday : mevcut;
    }

    private Location guncelKonumGetir() {
        Location enYeni = konumGecerliMi(sonKonum) ? sonKonum : null;
        if (!konumIzniVarMi()) {
            return enYeni;
        }
        try {
            LocationManager yonetici = konumYoneticisi != null
                ? konumYoneticisi
                : (LocationManager) getSystemService(Context.LOCATION_SERVICE);
            if (yonetici == null) return enYeni;

            if (yonetici.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                enYeni = dahaYeniKonumuSec(enYeni, yonetici.getLastKnownLocation(LocationManager.GPS_PROVIDER));
            }
            if (yonetici.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                enYeni = dahaYeniKonumuSec(enYeni, yonetici.getLastKnownLocation(LocationManager.NETWORK_PROVIDER));
            }
            if (yonetici.isProviderEnabled(LocationManager.PASSIVE_PROVIDER)) {
                enYeni = dahaYeniKonumuSec(enYeni, yonetici.getLastKnownLocation(LocationManager.PASSIVE_PROVIDER));
            }
            if (enYeni != null) {
                sonKonum = enYeni;
            }
            return enYeni;
        } catch (SecurityException ignored) {
            return enYeni;
        } catch (Exception ignored) {
            return enYeni;
        }
    }

    private boolean konumGecerliMi(Location konum) {
        if (konum == null) return false;
        double enlem = konum.getLatitude();
        double boylam = konum.getLongitude();
        return !Double.isNaN(enlem)
            && !Double.isNaN(boylam)
            && !Double.isInfinite(enlem)
            && !Double.isInfinite(boylam)
            && enlem != 0.0
            && boylam != 0.0
            && Math.abs(enlem) <= 90.0
            && Math.abs(boylam) <= 180.0;
    }

    private int bataryaYuzdesiOku() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                BatteryManager bm = (BatteryManager) getSystemService(Context.BATTERY_SERVICE);
                if (bm != null) {
                    int yuzde = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                    if (yuzde >= 0 && yuzde <= 100) return yuzde;
                }
            }
            Intent bataryaIntent = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
            if (bataryaIntent != null) {
                int seviye = bataryaIntent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int olcek = bataryaIntent.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (seviye >= 0 && olcek > 0) {
                    return Math.max(0, Math.min(100, (int) Math.round((seviye * 100.0) / olcek)));
                }
            }
        } catch (Exception ignored) {
        }
        return 100;
    }

    private String utcIsoTarih() {
        SimpleDateFormat bicim = new SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US);
        bicim.setTimeZone(TimeZone.getTimeZone("UTC"));
        return bicim.format(new Date());
    }

    private void kuryeArkaPlanSinyaliGonder(SharedPreferences tercihler, String kuryeId) {
        boolean izinVar = konumIzniVarMi();
        boolean servisAcik = konumSaglayiciAcikMi();
        boolean gpsAcikMi = izinVar && servisAcik;
        String konumIzni = !izinVar ? "reddedildi" : (!servisAcik ? "kapali" : "verildi");
        String gpsDurumMesaji = !izinVar
            ? "İzin reddedildi"
            : (!servisAcik ? "Konum servisi kapalı" : "");

        boolean gpsDurumuDegisti = sonGonderilenGpsAcikMi == null
            || sonGonderilenGpsAcikMi.booleanValue() != gpsAcikMi
            || !konumIzni.equals(sonGonderilenKonumIzni);

        long simdiMs = System.currentTimeMillis();
        if (!gpsDurumuDegisti && simdiMs - sonKonumGonderimZamaniMs < 5500L) {
            return;
        }
        sonKonumGonderimZamaniMs = simdiMs;

        try {
            String kuryeAdi = tercihler.getString(MainActivity.ANAHTAR_KURYE_ADI, "Kurye");
            String telefon = tercihler.getString(MainActivity.ANAHTAR_KURYE_TELEFON, "");
            String aracTipi = tercihler.getString(MainActivity.ANAHTAR_ARAC_TIPI, "Motosiklet");
            String plaka = tercihler.getString(MainActivity.ANAHTAR_PLAKA, "");
            String aktifSiparisId = tercihler.getString(MainActivity.ANAHTAR_AKTIF_SIPARIS_ID, "");
            String temizSiparisId = aktifSiparisId != null ? aktifSiparisId.trim() : "";

            boolean yoldaMi = !temizSiparisId.isEmpty();
            boolean molada = !yoldaMi && tercihler.getBoolean(MainActivity.ANAHTAR_MOLADA, false);
            String durum = yoldaMi ? "yolda" : (molada ? "molada" : "bosta");
            String simdiIso = utcIsoTarih();

            JSONObject konumVeri = new JSONObject()
                .put("id", kuryeId)
                .put("kurye_id", kuryeId)
                .put("kurye_adi", (kuryeAdi != null && !kuryeAdi.trim().isEmpty()) ? kuryeAdi.trim() : "Kurye")
                .put("kurye_telefon", telefon != null ? telefon : "")
                .put("arac_tipi", (aracTipi != null && !aracTipi.trim().isEmpty()) ? aracTipi : "Motosiklet")
                .put("plaka", plaka != null ? plaka : "")
                .put("siparis_id", yoldaMi ? temizSiparisId : JSONObject.NULL)
                .put("durum", durum)
                .put("aktif_mi", true)
                .put("cevrimici_mi", true)
                .put("musait_mi", !yoldaMi && !molada)
                .put("molada_mi", molada)
                .put("gorevde_mi", !molada)
                .put("gps_aktif_mi", !molada && gpsAcikMi)
                .put("gps_acik_mi", gpsAcikMi)
                .put("konum_izni", konumIzni)
                .put("gps_durum_mesaji", gpsDurumMesaji)
                .put("tamamlandi_mi", false)
                .put("batarya_yuzde", bataryaYuzdesiOku())
                .put("son_durum_zamani", simdiIso)
                .put("son_sinyal_zamani", simdiIso)
                .put("guncellenme_tarihi", simdiIso)
                .put("guncellenme_zamani", simdiIso);

            boolean konumGonderildi = false;
            if (!molada && gpsAcikMi) {
                Location konum = guncelKonumGetir();
                if (konumGecerliMi(konum)) {
                    float hamHiz = konum.hasSpeed() ? konum.getSpeed() : 0f;
                    int hizKmh = hamHiz > 0f ? Math.round(hamHiz * 3.6f) : 0;
                    int dogrulukM = konum.hasAccuracy() ? Math.max(0, Math.round(konum.getAccuracy())) : 0;
                    konumVeri.put("enlem", konum.getLatitude());
                    konumVeri.put("boylam", konum.getLongitude());
                    konumVeri.put("anlik_hiz_kmh", hizKmh);
                    konumVeri.put("dogruluk_m", dogrulukM);
                    konumGonderildi = true;
                }
            }

            boolean kayitBasarili = belgeKaydetIstegi("kurye_konumlari", kuryeId, konumVeri);
            if (!kayitBasarili) {
                // Ağ hatası olursa bir sonraki 6 sn döngüsünde anında tekrar dene
                sonKonumGonderimZamaniMs = 0L;
                bildirimMetniniGuncelle(
                    (kuryeAdi != null && !kuryeAdi.trim().isEmpty() ? kuryeAdi.trim() : "Kurye")
                        + " • Bağlantı bekleniyor, tekrar deneniyor..."
                );
                return;
            }

            sonGonderilenGpsAcikMi = gpsAcikMi;
            sonGonderilenKonumIzni = konumIzni;

            String durumMetni;
            if (molada) {
                durumMetni = " • Molada (Çevrimiçi)";
            } else if (!izinVar) {
                durumMetni = " • Konum izni reddedildi";
            } else if (!servisAcik) {
                durumMetni = " • GPS kapalı";
            } else if (konumGonderildi) {
                durumMetni = " • Arka plan GPS aktif";
            } else {
                durumMetni = " • Çevrimiçi takip aktif";
            }

            bildirimMetniniGuncelle(
                (kuryeAdi != null && !kuryeAdi.trim().isEmpty() ? kuryeAdi.trim() : "Kurye") + durumMetni
            );

            if (simdiMs - sonProfilSinyalZamaniMs >= 18000L) {
                JSONObject durumVeri = new JSONObject()
                    .put("id", kuryeId)
                    .put("kurye_id", kuryeId)
                    .put("durum", durum)
                    .put("aktif_mi", true)
                    .put("cevrimici_mi", true)
                    .put("musait_mi", !yoldaMi && !molada)
                    .put("molada_mi", molada)
                    .put("gorevde_mi", !molada)
                    .put("siparis_id", yoldaMi ? temizSiparisId : JSONObject.NULL)
                    .put("son_durum_zamani", simdiIso)
                    .put("son_sinyal_zamani", simdiIso)
                    .put("guncellenme_tarihi", simdiIso);
                boolean kOk = belgeKaydetIstegi("kullanicilar", kuryeId, durumVeri);
                boolean rOk = belgeKaydetIstegi("kuryeler", kuryeId, durumVeri);
                if (kOk || rOk) {
                    sonProfilSinyalZamaniMs = simdiMs;
                }
            }
        } catch (Exception hata) {
            sonKonumGonderimZamaniMs = 0L;
            Log.w(LOG_ETIKETI, "Arka plan sinyali hatası: " + hata.getMessage());
        }
    }

    private boolean belgeKaydetIstegi(String koleksiyon, String belgeId, JSONObject veriObj) {
        HttpURLConnection baglanti = null;
        try {
            JSONObject govdeObj = new JSONObject()
                .put("koleksiyon", koleksiyon)
                .put("belge_id", belgeId)
                .put("merge", true)
                .put("veri", veriObj);

            byte[] govdeBayt = govdeObj.toString().getBytes(StandardCharsets.UTF_8);
            baglanti = (HttpURLConnection) new URL(MARIADB_API_TABAN_URL + "?islem=belge_kaydet").openConnection();
            baglanti.setRequestMethod("POST");
            baglanti.setDoOutput(true);
            baglanti.setConnectTimeout(6000);
            baglanti.setReadTimeout(6000);
            baglanti.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
            baglanti.setRequestProperty("X-Api-Key", phpApiAnahtari);
            try (OutputStream cikti = baglanti.getOutputStream()) {
                cikti.write(govdeBayt);
                cikti.flush();
            }
            int kod = baglanti.getResponseCode();
            InputStream akis = (kod >= 200 && kod < 300) ? baglanti.getInputStream() : baglanti.getErrorStream();
            if (akis != null) {
                try (BufferedReader okuyucu = new BufferedReader(new InputStreamReader(akis, StandardCharsets.UTF_8))) {
                    while (okuyucu.readLine() != null) {
                        // Bağlantı havuzunu temiz tutmak için yanıt akışını tüket
                    }
                } catch (Exception ignored) {
                }
            }
            if (kod < 200 || kod >= 300) {
                Log.w(LOG_ETIKETI, "belge_kaydet HTTP hatası (" + koleksiyon + "): " + kod);
                return false;
            }
            return true;
        } catch (Exception hata) {
            Log.w(LOG_ETIKETI, "belge_kaydet ağ hatası (" + koleksiyon + "): " + hata.getMessage());
            return false;
        } finally {
            if (baglanti != null) {
                baglanti.disconnect();
            }
        }
    }

    private void canliDinlemeyiBaslat() {
        zamanlayici = Executors.newSingleThreadScheduledExecutor();
        zamanlayici.scheduleWithFixedDelay(() -> {
            try {
                SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
                String aktifKimlik = tercihler.getString(MainActivity.ANAHTAR_KURYE_ID, "");
                String aktifRol = tercihler.getString(MainActivity.ANAHTAR_ROL, "kurye");
                boolean gorevde = tercihler.getBoolean(MainActivity.ANAHTAR_GOREVDE, true);
                if (aktifKimlik == null || aktifKimlik.trim().isEmpty() || !gorevde) {
                    konumTakibiniDurdur();
                    return;
                }

                // Ön plandayken WebView periyodik api.php sorgulaması ve GPS yayını aktiftir.
                if (uygulamaOnPlanda) {
                    konumTakibiniDurdur();
                    return;
                }

                if (kismiKilit != null) {
                    try {
                        kismiKilit.acquire(15 * 60 * 1000L);
                    } catch (Exception ignored) {
                    }
                }

                String temizKimlik = aktifKimlik.trim();
                String temizRol = aktifRol != null ? aktifRol.trim().toLowerCase(Locale.ROOT) : "kurye";

                if ("mutfak".equals(temizRol)
                    || "ev_mutfagi".equals(temizRol)
                    || "restoran".equals(temizRol)
                    || "asci".equals(temizRol)) {
                    konumTakibiniDurdur();
                    aktifSiparisleriKontrolEt("siparisler", "mutfak_id", temizKimlik, false, temizRol, temizKimlik);
                } else if ("sube".equals(temizRol)
                    || "gel_al_subesi".equals(temizRol)
                    || "sube_yoneticisi".equals(temizRol)) {
                    konumTakibiniDurdur();
                    aktifSiparisleriKontrolEt("sube_siparisleri", "sube_id", temizKimlik, true, temizRol, temizKimlik);
                } else if ("admin".equals(temizRol)
                    || "patron".equals(temizRol)
                    || "super_admin".equals(temizRol)) {
                    konumTakibiniDurdur();
                    aktifSiparisleriKontrolEt("siparisler", null, null, false, temizRol, temizKimlik);
                    aktifSiparisleriKontrolEt("sube_siparisleri", null, null, true, temizRol, temizKimlik);
                } else {
                    boolean molada = tercihler.getBoolean(MainActivity.ANAHTAR_MOLADA, false);
                    if (molada) {
                        konumTakibiniDurdur();
                    } else {
                        konumTakibiniBaslat();
                    }
                    kuryeArkaPlanSinyaliGonder(tercihler, temizKimlik);
                    aktifSiparisleriKontrolEt("siparisler", null, null, false, temizRol, temizKimlik);
                    aktifSiparisleriKontrolEt("sube_siparisleri", null, null, true, temizRol, temizKimlik);
                }
            } catch (Throwable ignored) {
            }
        }, 2, 6, TimeUnit.SECONDS);
    }

    private void aktifSiparisleriKontrolEt(
        String koleksiyonAdi,
        String filtreAlani,
        String filtreDegeri,
        boolean subeSiparisiMi,
        String aktifRol,
        String aktifKullaniciKimligi
    ) {
        HttpURLConnection baglanti = null;
        try {
            StringBuilder urlKurucu = new StringBuilder(MARIADB_API_TABAN_URL)
                .append("?islem=aktif_siparisler_getir")
                .append("&koleksiyon=").append(URLEncoder.encode(koleksiyonAdi, "UTF-8"))
                .append("&maks=60");

            if (filtreAlani != null && filtreDegeri != null && !filtreDegeri.trim().isEmpty()) {
                urlKurucu.append("&")
                    .append(URLEncoder.encode(filtreAlani, "UTF-8"))
                    .append("=")
                    .append(URLEncoder.encode(filtreDegeri.trim(), "UTF-8"));
            }

            String oncekiSonZaman = sonZamanHaritasi.get(koleksiyonAdi);
            if (oncekiSonZaman != null && !oncekiSonZaman.isEmpty()) {
                urlKurucu.append("&son_zaman=").append(URLEncoder.encode(oncekiSonZaman, "UTF-8"));
            }

            baglanti = (HttpURLConnection) new URL(urlKurucu.toString()).openConnection();
            baglanti.setRequestMethod("GET");
            baglanti.setRequestProperty("Accept", "application/json");
            baglanti.setRequestProperty("X-Api-Key", phpApiAnahtari);
            baglanti.setConnectTimeout(8000);
            baglanti.setReadTimeout(8000);

            if (baglanti.getResponseCode() != HttpURLConnection.HTTP_OK) return;

            StringBuilder yanit = new StringBuilder();
            try (BufferedReader okuyucu = new BufferedReader(new InputStreamReader(baglanti.getInputStream(), StandardCharsets.UTF_8))) {
                String satir;
                while ((satir = okuyucu.readLine()) != null) {
                    yanit.append(satir);
                }
            }

            JSONObject yanitObj = new JSONObject(yanit.toString());
            if (!"basarili".equals(yanitObj.optString("durum", ""))) return;

            String sunucuZamani = metinAlaniOku(yanitObj, "sunucu_zamani");
            if (sunucuZamani.isEmpty()) {
                sunucuZamani = metinAlaniOku(yanitObj, "son_zaman");
            }
            if (!sunucuZamani.isEmpty()) {
                sonZamanHaritasi.put(koleksiyonAdi, sunucuZamani);
            }

            // degisiklik_var === false ise hiçbir değişiklik yoktur; gereksiz bildirim veya zil tetikleme
            if (yanitObj.has("degisiklik_var") && !yanitObj.optBoolean("degisiklik_var", true)) {
                return;
            }

            JSONArray veriler = yanitObj.optJSONArray(koleksiyonAdi);
            if (veriler == null) veriler = yanitObj.optJSONArray("veriler");
            if (veriler == null) veriler = yanitObj.optJSONArray("siparisler");
            if (veriler == null) veriler = yanitObj.optJSONArray("data");
            if (veriler == null) return;

            for (int i = 0; i < veriler.length(); i++) {
                JSONObject kayit = veriler.optJSONObject(i);
                if (kayit == null) continue;

                String belgeKimligi = metinAlaniOku(kayit, "id");
                if (belgeKimligi.isEmpty()) belgeKimligi = metinAlaniOku(kayit, "belge_id");
                if (belgeKimligi.isEmpty()) continue;

                String durum = metinAlaniOku(kayit, "durum").toLowerCase(Locale.ROOT);
                String atananKurye = metinAlaniOku(kayit, "kurye_id");
                String kod = metinAlaniOku(kayit, "siparis_kodu");
                if (kod.isEmpty()) kod = "Yeni";

                boolean mutfakRolu = "mutfak".equals(aktifRol)
                    || "ev_mutfagi".equals(aktifRol)
                    || "restoran".equals(aktifRol)
                    || "asci".equals(aktifRol);
                boolean subeRolu = "sube".equals(aktifRol)
                    || "gel_al_subesi".equals(aktifRol)
                    || "sube_yoneticisi".equals(aktifRol);
                boolean adminRolu = "admin".equals(aktifRol)
                    || "patron".equals(aktifRol)
                    || "super_admin".equals(aktifRol);

                if (subeSiparisiMi && !subeRolu && !adminRolu) {
                    String teslimatTipi = metinAlaniOku(kayit, "teslimat_tipi").toLowerCase(Locale.ROOT);
                    if (!teslimatTipi.isEmpty() && !"teslimat".equals(teslimatTipi)) {
                        continue;
                    }
                }

                String eslesenKimlik = (filtreDegeri != null && !filtreDegeri.isEmpty())
                    ? filtreDegeri
                    : aktifKullaniciKimligi;
                String izlemeAnahtari = koleksiyonAdi + ":" + belgeKimligi;
                boolean iptalEdildiMi = "iptal".equals(durum) || "iptal_edildi".equals(durum);
                if (iptalEdildiMi && !bilinenIptaller.contains(izlemeAnahtari)) {
                    boolean banaAit = eslesenKimlik != null && !eslesenKimlik.isEmpty() && eslesenKimlik.equals(atananKurye);
                    if (banaAit || adminRolu) {
                        bilinenIptaller.add(izlemeAnahtari);
                        alarmTetikle("Sipariş İptal Edildi", "#" + kod + " numaralı görev iptal edildi.", false, 6, false);
                    }
                    continue;
                }

                boolean yeniGorevHazir;
                if (mutfakRolu) {
                    yeniGorevHazir = "onay_bekliyor".equals(durum) || "bekliyor".equals(durum) || "yeni".equals(durum);
                } else if (subeRolu) {
                    yeniGorevHazir = "onay_bekliyor".equals(durum) || "yeni".equals(durum) || "hazirlaniyor".equals(durum);
                } else if (adminRolu) {
                    yeniGorevHazir = "onay_bekliyor".equals(durum) || "paketlendi".equals(durum) || "teslime_hazir".equals(durum);
                } else {
                    boolean kuryeyeAtandi = aktifKullaniciKimligi != null
                        && !aktifKullaniciKimligi.isEmpty()
                        && aktifKullaniciKimligi.equals(atananKurye);
                    boolean paketHazir = "paketlendi".equals(durum) || "teslime_hazir".equals(durum);
                    SharedPreferences tercihler = getSharedPreferences(MainActivity.TERCIH_ADI, MODE_PRIVATE);
                    boolean molada = tercihler.getBoolean(MainActivity.ANAHTAR_MOLADA, false);
                    yeniGorevHazir = paketHazir && (kuryeyeAtandi || (!molada && atananKurye.isEmpty()));
                }

                if (yeniGorevHazir && !bilinenSiparisler.contains(izlemeAnahtari)) {
                    bilinenSiparisler.add(izlemeAnahtari);
                    String baslik = (mutfakRolu || subeRolu)
                        ? "Yeni Sipariş Geldi!"
                        : (subeSiparisiMi ? "Yeni Şube Teslimatı Hazır!" : "Yeni Mutfak Paketi Hazır!");
                    String adres = metinAlaniOku(kayit, "teslimat_adresi_metni");
                    String detay = "#" + kod + (adres.isEmpty() ? " onay/teslim bekliyor." : " • " + adres);
                    alarmTetikle(baslik, detay, true, 20, false);
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (baglanti != null) {
                baglanti.disconnect();
            }
        }
    }

    private String metinAlaniOku(JSONObject kayit, String anahtar) {
        if (kayit == null || kayit.isNull(anahtar)) return "";
        return kayit.optString(anahtar, "").trim();
    }
}
