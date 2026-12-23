package com.afyonevlezzetleri.kurye;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.util.Base64;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends Activity {

    public static final String TERCIH_ADI = "AfyonKuryeTercihler";
    public static final String ANAHTAR_KURYE_ID = "kurye_id";
    public static final String ANAHTAR_KURYE_ADI = "kurye_adi";
    public static final String ANAHTAR_KURYE_TELEFON = "kurye_telefon";
    public static final String ANAHTAR_ARAC_TIPI = "arac_tipi";
    public static final String ANAHTAR_PLAKA = "plaka";
    public static final String ANAHTAR_AKTIF_SIPARIS_ID = "aktif_siparis_id";
    public static final String ANAHTAR_ROL = "kullanici_rol";
    public static final String ANAHTAR_GOREVDE = "kurye_gorevde";
    public static final String ANAHTAR_MOLADA = "kurye_molada";
    public static final String ANAHTAR_ZIL_KIMLIK = "zil_kimlik";
    public static final String ANAHTAR_ZIL_SES_SEVIYESI = "zil_ses_seviyesi";
    public static final String OZEL_ZIL_DOSYASI = "ozel_zil_sesi.audio";

    private static final int IZIN_ISTEK_KODU = 1042;
    private static final int PIL_IZIN_ISTEK_KODU = 1043;
    private static final int TAM_EKRAN_IZIN_ISTEK_KODU = 1044;
    private static final int ARKA_PLAN_KONUM_IZIN_KODU = 1045;
    private static final int DOSYA_SECIM_ISTEK_KODU = 1046;
    private static final String UYGULAMA_YEREL_KONAK = "appassets.androidplatform.net";
    private static final String BASLANGIC_ADRESI = "https://appassets.androidplatform.net/index.html";

    private static boolean arkaPlanKonumIzniIstendiBuOturum = false;
    private static boolean pilOptimizasyonuIstendiBuOturum = false;
    private static boolean tamEkranIzniIstendiBuOturum = false;

    private WebView webGorunumu;
    private ValueCallback<Uri[]> dosyaSecimGeriBildirimi;
    private Uri kameraFotoUri;
    private File kameraFotoDosyasi;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle kayitliDurum) {
        super.onCreate(kayitliDurum);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                    | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        webGorunumu = new WebView(this);
        webGorunumu.setBackgroundColor(Color.parseColor("#0C020E"));

        WebSettings ayarlar = webGorunumu.getSettings();
        ayarlar.setJavaScriptEnabled(true);
        ayarlar.setDomStorageEnabled(true);
        ayarlar.setDatabaseEnabled(true);
        ayarlar.setGeolocationEnabled(true);
        ayarlar.setAllowFileAccess(true);
        ayarlar.setAllowContentAccess(true);
        ayarlar.setMediaPlaybackRequiresUserGesture(false);
        ayarlar.setCacheMode(WebSettings.LOAD_DEFAULT);

        webGorunumu.addJavascriptInterface(new KuryeAndroidKopru(this), "AfyonKuryeAndroid");

        webGorunumu.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView gorunum, WebResourceRequest istek) {
                Uri uri = istek.getUrl();
                if (uri != null && UYGULAMA_YEREL_KONAK.equalsIgnoreCase(uri.getHost())) {
                    String yol = uri.getPath();
                    if (yol == null || yol.equals("/") || yol.isEmpty()) {
                        yol = "/index.html";
                    }
                    String temizYol = yol.startsWith("/") ? yol.substring(1) : yol;
                    try {
                        InputStream girdi = getAssets().open("www/" + temizYol);
                        return new WebResourceResponse(mimeTuruBelirle(temizYol), "UTF-8", girdi);
                    } catch (IOException hata) {
                        try {
                            InputStream yedek = getAssets().open("www/index.html");
                            return new WebResourceResponse("text/html", "UTF-8", yedek);
                        } catch (IOException ignored) {
                            return null;
                        }
                    }
                }
                return super.shouldInterceptRequest(gorunum, istek);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView gorunum, WebResourceRequest istek) {
                Uri uri = istek.getUrl();
                if (uri == null) return false;
                String semasi = uri.getScheme() != null ? uri.getScheme().toLowerCase() : "";
                if ("tel".equals(semasi) || "mailto".equals(semasi) || "geo".equals(semasi)) {
                    Intent disIntent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(disIntent);
                    return true;
                }
                if (("http".equals(semasi) || "https".equals(semasi))
                    && !UYGULAMA_YEREL_KONAK.equalsIgnoreCase(uri.getHost())) {
                    Intent disIntent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(disIntent);
                    return true;
                }
                return false;
            }
        });

        webGorunumu.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onGeolocationPermissionsShowPrompt(
                String kaynak,
                GeolocationPermissions.Callback geriBildirim
            ) {
                boolean guvenliKaynak = kaynak != null
                    && ("https://" + UYGULAMA_YEREL_KONAK).equalsIgnoreCase(kaynak.replaceAll("/$", ""));
                geriBildirim.invoke(kaynak, guvenliKaynak, false);
            }

            @Override
            public void onPermissionRequest(final PermissionRequest istek) {
                runOnUiThread(() -> {
                    Uri kaynak = istek.getOrigin();
                    if (kaynak != null && UYGULAMA_YEREL_KONAK.equalsIgnoreCase(kaynak.getHost())) {
                        istek.grant(istek.getResources());
                    } else {
                        istek.deny();
                    }
                });
            }

            @Override
            public boolean onShowFileChooser(
                WebView gorunum,
                ValueCallback<Uri[]> dosyaYoluGeriBildirimi,
                FileChooserParams dosyaSecimParametreleri
            ) {
                if (dosyaSecimGeriBildirimi != null) {
                    dosyaSecimGeriBildirimi.onReceiveValue(null);
                    dosyaSecimGeriBildirimi = null;
                }
                dosyaSecimGeriBildirimi = dosyaYoluGeriBildirimi;
                kameraFotoUri = null;
                kameraFotoDosyasi = null;

                boolean gorselSecimi = false;
                boolean sesSecimi = false;
                String[] kabulTurleri = dosyaSecimParametreleri != null
                    ? dosyaSecimParametreleri.getAcceptTypes()
                    : null;

                if (kabulTurleri != null) {
                    for (String tur : kabulTurleri) {
                        if (tur == null) continue;
                        String kucuk = tur.trim().toLowerCase();
                        if (kucuk.startsWith("image/") || kucuk.equals("*/*")) {
                            gorselSecimi = true;
                        }
                        if (kucuk.startsWith("audio/")
                            || kucuk.contains(".mp3")
                            || kucuk.contains(".wav")
                            || kucuk.contains(".ogg")) {
                            sesSecimi = true;
                        }
                    }
                } else {
                    gorselSecimi = true;
                }

                Intent icerikIntent = new Intent(Intent.ACTION_GET_CONTENT);
                icerikIntent.addCategory(Intent.CATEGORY_OPENABLE);
                if (sesSecimi && !gorselSecimi) {
                    icerikIntent.setType("audio/*");
                } else if (gorselSecimi) {
                    icerikIntent.setType("image/*");
                } else {
                    icerikIntent.setType("*/*");
                }

                List<Intent> ekstraIntentler = new ArrayList<>();
                if (gorselSecimi && checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
                    try {
                        File geciciFoto = File.createTempFile("kurye_belge_", ".jpg", getCacheDir());
                        Uri fotoUri = ApkDosyaSaglayici.uriOlustur(MainActivity.this, geciciFoto);
                        Intent kameraIntent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                        kameraIntent.putExtra(MediaStore.EXTRA_OUTPUT, fotoUri);
                        kameraIntent.addFlags(
                            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        );
                        if (kameraIntent.resolveActivity(getPackageManager()) != null) {
                            kameraFotoDosyasi = geciciFoto;
                            kameraFotoUri = fotoUri;
                            ekstraIntentler.add(kameraIntent);
                        } else {
                            geciciFoto.delete();
                        }
                    } catch (Exception ignored) {
                    }
                }

                Intent seciciIntent = new Intent(Intent.ACTION_CHOOSER);
                seciciIntent.putExtra(Intent.EXTRA_INTENT, icerikIntent);
                seciciIntent.putExtra(
                    Intent.EXTRA_TITLE,
                    sesSecimi && !gorselSecimi ? "Ses Dosyası Seç" : "Belge Görseli Seç veya Çek"
                );
                if (!ekstraIntentler.isEmpty()) {
                    seciciIntent.putExtra(
                        Intent.EXTRA_INITIAL_INTENTS,
                        ekstraIntentler.toArray(new Intent[0])
                    );
                }

                try {
                    startActivityForResult(seciciIntent, DOSYA_SECIM_ISTEK_KODU);
                    return true;
                } catch (Exception hata) {
                    if (dosyaSecimGeriBildirimi != null) {
                        dosyaSecimGeriBildirimi.onReceiveValue(null);
                        dosyaSecimGeriBildirimi = null;
                    }
                    kameraFotoUri = null;
                    kameraFotoDosyasi = null;
                    Toast.makeText(
                        MainActivity.this,
                        "Dosya seçici açılamadı. Lütfen cihaz izinlerini kontrol edin.",
                        Toast.LENGTH_LONG
                    ).show();
                    return false;
                }
            }
        });

        setContentView(webGorunumu);

        gerekliIzinleriIste();
        SharedPreferences baslangicTercihler = getSharedPreferences(TERCIH_ADI, MODE_PRIVATE);
        String kayitliKuryeId = baslangicTercihler.getString(ANAHTAR_KURYE_ID, "");
        boolean kayitliGorevde = baslangicTercihler.getBoolean(ANAHTAR_GOREVDE, true);
        if (kayitliKuryeId != null && !kayitliKuryeId.trim().isEmpty() && kayitliGorevde) {
            dinleyiciServisiBaslat();
        }
        webGorunumu.loadUrl(BASLANGIC_ADRESI);
    }

    @Override
    protected void onResume() {
        super.onResume();
        DinleyiciServisi.uygulamaOnPlanda = true;
        servisDurumunuBildir(false);
    }

    @Override
    protected void onPause() {
        DinleyiciServisi.uygulamaOnPlanda = false;
        servisDurumunuBildir(true);
        super.onPause();
    }

    @Override
    protected void onStop() {
        super.onStop();
        if (!DinleyiciServisi.uygulamaOnPlanda) {
            servisDurumunuBildir(true);
        }
    }

    @Override
    protected void onDestroy() {
        if (!isChangingConfigurations()) {
            DinleyiciServisi.uygulamaOnPlanda = false;
            servisDurumunuBildir(true);
        }
        super.onDestroy();
    }

    private void servisDurumunuBildir(boolean arkaPlanda) {
        try {
            SharedPreferences tercihler = getSharedPreferences(TERCIH_ADI, MODE_PRIVATE);
            String kuryeId = tercihler.getString(ANAHTAR_KURYE_ID, "");
            boolean gorevde = tercihler.getBoolean(ANAHTAR_GOREVDE, true);
            if (kuryeId == null || kuryeId.trim().isEmpty() || !gorevde) {
                return;
            }
            Intent servisIntent = new Intent(this, DinleyiciServisi.class);
            servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
            if (!arkaPlanda && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(servisIntent);
            } else {
                try {
                    startService(servisIntent);
                } catch (Exception hata) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(servisIntent);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onBackPressed() {
        if (webGorunumu != null && webGorunumu.canGoBack()) {
            webGorunumu.goBack();
            return;
        }
        SharedPreferences tercihler = getSharedPreferences(TERCIH_ADI, MODE_PRIVATE);
        String kuryeId = tercihler.getString(ANAHTAR_KURYE_ID, "");
        boolean gorevde = tercihler.getBoolean(ANAHTAR_GOREVDE, true);
        if (kuryeId != null && !kuryeId.trim().isEmpty() && gorevde) {
            moveTaskToBack(true);
            return;
        }
        super.onBackPressed();
    }

    private String mimeTuruBelirle(String dosyaYolu) {
        String kucuk = dosyaYolu.toLowerCase();
        if (kucuk.endsWith(".html")) return "text/html";
        if (kucuk.endsWith(".js") || kucuk.endsWith(".mjs")) return "application/javascript";
        if (kucuk.endsWith(".css")) return "text/css";
        if (kucuk.endsWith(".json")) return "application/json";
        if (kucuk.endsWith(".png")) return "image/png";
        if (kucuk.endsWith(".jpg") || kucuk.endsWith(".jpeg")) return "image/jpeg";
        if (kucuk.endsWith(".svg")) return "image/svg+xml";
        if (kucuk.endsWith(".wav")) return "audio/wav";
        if (kucuk.endsWith(".mp3")) return "audio/mpeg";
        if (kucuk.endsWith(".ogg")) return "audio/ogg";
        if (kucuk.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private void gerekliIzinleriIste() {
        List<String> istenecekler = new ArrayList<>();
        if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            istenecekler.add(Manifest.permission.ACCESS_FINE_LOCATION);
        }
        if (checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            istenecekler.add(Manifest.permission.ACCESS_COARSE_LOCATION);
        }
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            istenecekler.add(Manifest.permission.CAMERA);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) {
                istenecekler.add("android.permission.POST_NOTIFICATIONS");
            }
        }
        if (!istenecekler.isEmpty()) {
            requestPermissions(istenecekler.toArray(new String[0]), IZIN_ISTEK_KODU);
        } else {
            siradakiSistemIzniniKontrolEt();
        }
    }

    @Override
    public void onRequestPermissionsResult(int istekKodu, String[] izinler, int[] sonuclar) {
        super.onRequestPermissionsResult(istekKodu, izinler, sonuclar);
        if (istekKodu == IZIN_ISTEK_KODU || istekKodu == ARKA_PLAN_KONUM_IZIN_KODU) {
            SharedPreferences tercihler = getSharedPreferences(TERCIH_ADI, MODE_PRIVATE);
            String kuryeId = tercihler.getString(ANAHTAR_KURYE_ID, "");
            boolean gorevde = tercihler.getBoolean(ANAHTAR_GOREVDE, true);
            if (kuryeId != null && !kuryeId.trim().isEmpty() && gorevde) {
                try {
                    Intent servisIntent = new Intent(this, DinleyiciServisi.class);
                    servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        startForegroundService(servisIntent);
                    } else {
                        startService(servisIntent);
                    }
                } catch (Exception ignored) {
                }
            }
            siradakiSistemIzniniKontrolEt();
        }
    }

    @Override
    protected void onActivityResult(int istekKodu, int sonucKodu, Intent veri) {
        super.onActivityResult(istekKodu, sonucKodu, veri);
        if (istekKodu == DOSYA_SECIM_ISTEK_KODU) {
            if (dosyaSecimGeriBildirimi == null) {
                return;
            }
            Uri[] sonuclar = null;
            try {
                if (sonucKodu == Activity.RESULT_OK) {
                    if (veri != null) {
                        ClipData cokluVeri = veri.getClipData();
                        String tekVeri = veri.getDataString();
                        Uri tekUri = veri.getData();
                        if (cokluVeri != null && cokluVeri.getItemCount() > 0) {
                            sonuclar = new Uri[cokluVeri.getItemCount()];
                            for (int i = 0; i < cokluVeri.getItemCount(); i++) {
                                sonuclar[i] = cokluVeri.getItemAt(i).getUri();
                            }
                        } else if (tekVeri != null && !tekVeri.trim().isEmpty()) {
                            sonuclar = new Uri[]{Uri.parse(tekVeri)};
                        } else if (tekUri != null) {
                            sonuclar = new Uri[]{tekUri};
                        }
                    }
                    if ((sonuclar == null || sonuclar.length == 0)
                        && kameraFotoUri != null
                        && kameraFotoDosyasi != null
                        && kameraFotoDosyasi.exists()
                        && kameraFotoDosyasi.length() > 0) {
                        sonuclar = new Uri[]{kameraFotoUri};
                    }
                }
            } catch (Exception ignored) {
                sonuclar = null;
            } finally {
                dosyaSecimGeriBildirimi.onReceiveValue(sonuclar);
                dosyaSecimGeriBildirimi = null;
                kameraFotoUri = null;
                kameraFotoDosyasi = null;
            }
            return;
        }
        if (istekKodu == PIL_IZIN_ISTEK_KODU) {
            siradakiSistemIzniniKontrolEt();
        }
    }

    private boolean onPlanKonumIzniVarMi() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
            || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private boolean arkaPlanKonumIzniGercektenVarMi() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return onPlanKonumIzniVarMi();
        }
        return checkSelfPermission("android.permission.ACCESS_BACKGROUND_LOCATION") == PackageManager.PERMISSION_GRANTED;
    }

    @SuppressLint("BatteryLife")
    private void siradakiSistemIzniniKontrolEt() {
        // Android 10+ kuralı: ACCESS_BACKGROUND_LOCATION ön plan konum izni alındıktan sonra AYRI istenmelidir.
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
            && onPlanKonumIzniVarMi()
            && !arkaPlanKonumIzniGercektenVarMi()
            && !arkaPlanKonumIzniIstendiBuOturum) {
            arkaPlanKonumIzniIstendiBuOturum = true;
            Toast.makeText(
                this,
                "Arka planda kesintisiz konum takibi için 'Her zaman izin ver' seçeneğini seçin.",
                Toast.LENGTH_LONG
            ).show();
            try {
                requestPermissions(
                    new String[]{"android.permission.ACCESS_BACKGROUND_LOCATION"},
                    ARKA_PLAN_KONUM_IZIN_KODU
                );
                return;
            } catch (Exception ignored) {
            }
        }

        if (!pilOptimizasyonuIstendiBuOturum) {
            PowerManager gucYonetimi = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (gucYonetimi != null && !gucYonetimi.isIgnoringBatteryOptimizations(getPackageName())) {
                pilOptimizasyonuIstendiBuOturum = true;
                try {
                    Intent pilIntent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                    pilIntent.setData(Uri.parse("package:" + getPackageName()));
                    startActivityForResult(pilIntent, PIL_IZIN_ISTEK_KODU);
                    return;
                } catch (Exception ignored) {
                    // Cihaz pil optimizasyonu ekranını desteklemiyorsa bir sonraki adıma geç
                }
            } else {
                pilOptimizasyonuIstendiBuOturum = true;
            }
        }

        if (Build.VERSION.SDK_INT >= 34 && !tamEkranIzniIstendiBuOturum) {
            NotificationManager bildirimYoneticisi = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (bildirimYoneticisi != null && !bildirimYoneticisi.canUseFullScreenIntent()) {
                tamEkranIzniIstendiBuOturum = true;
                try {
                    Intent tamEkranIntent = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                    tamEkranIntent.setData(Uri.parse("package:" + getPackageName()));
                    startActivityForResult(tamEkranIntent, TAM_EKRAN_IZIN_ISTEK_KODU);
                } catch (Exception ignored) {
                }
            } else {
                tamEkranIzniIstendiBuOturum = true;
            }
        }
    }

    private void dinleyiciServisiBaslat() {
        Intent servisIntent = new Intent(this, DinleyiciServisi.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(servisIntent);
        } else {
            startService(servisIntent);
        }
    }

    public static class KuryeAndroidKopru {
        private final MainActivity aktivite;

        public KuryeAndroidKopru(MainActivity aktivite) {
            this.aktivite = aktivite;
        }

        @JavascriptInterface
        public void oturumAyarla(String kuryeId, String kuryeAdi, String rol) {
            String temizId = kuryeId != null ? kuryeId.trim() : "";
            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .putString(ANAHTAR_KURYE_ID, temizId)
                .putString(ANAHTAR_KURYE_ADI, kuryeAdi != null ? kuryeAdi : "Kurye")
                .putString(ANAHTAR_ROL, rol != null ? rol : "kurye")
                .apply();

            if (temizId.isEmpty() || !tercihler.getBoolean(ANAHTAR_GOREVDE, true)) {
                aktivite.stopService(new Intent(aktivite, DinleyiciServisi.class));
                return;
            }

            Intent servisIntent = new Intent(aktivite, DinleyiciServisi.class);
            servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                aktivite.startForegroundService(servisIntent);
            } else {
                aktivite.startService(servisIntent);
            }
        }

        @JavascriptInterface
        public void konumProfiliAyarla(String telefon, String aracTipi, String plaka, String aktifSiparisId) {
            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .putString(ANAHTAR_KURYE_TELEFON, telefon != null ? telefon.trim() : "")
                .putString(ANAHTAR_ARAC_TIPI, (aracTipi != null && !aracTipi.trim().isEmpty()) ? aracTipi.trim() : "Motosiklet")
                .putString(ANAHTAR_PLAKA, plaka != null ? plaka.trim() : "")
                .putString(ANAHTAR_AKTIF_SIPARIS_ID, aktifSiparisId != null ? aktifSiparisId.trim() : "")
                .apply();
        }

        @JavascriptInterface
        public void konumIzniIste() {
            aktivite.runOnUiThread(() -> {
                arkaPlanKonumIzniIstendiBuOturum = false;
                aktivite.gerekliIzinleriIste();
            });
        }

        @JavascriptInterface
        public String konumDurumuOku() {
            boolean izinVar = aktivite.onPlanKonumIzniVarMi();
            boolean servisAcik = false;
            try {
                LocationManager yonetici = (LocationManager) aktivite.getSystemService(Context.LOCATION_SERVICE);
                if (yonetici != null) {
                    boolean gps = yonetici.isProviderEnabled(LocationManager.GPS_PROVIDER);
                    boolean ag = yonetici.isProviderEnabled(LocationManager.NETWORK_PROVIDER);
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        servisAcik = yonetici.isLocationEnabled() && (gps || ag);
                    } else {
                        servisAcik = gps || ag;
                    }
                }
            } catch (Exception ignored) {
                servisAcik = false;
            }
            boolean gpsAcikMi = izinVar && servisAcik;
            String konumIzni = !izinVar ? "reddedildi" : (!servisAcik ? "kapali" : "verildi");
            String durumMesaji = !izinVar
                ? "İzin reddedildi"
                : (!servisAcik ? "Konum servisi kapalı" : "");
            return "{\"gps_acik_mi\":" + gpsAcikMi
                + ",\"konum_izni\":\"" + konumIzni
                + "\",\"gps_durum_mesaji\":\"" + durumMesaji + "\"}";
        }

        @JavascriptInterface
        public boolean arkaPlanKonumIzniVarMi() {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
                return aktivite.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                    || aktivite.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
            }
            return aktivite.checkSelfPermission("android.permission.ACCESS_BACKGROUND_LOCATION") == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void arkaPlanKonumIzniIste() {
            aktivite.runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    try {
                        Intent intent = new Intent(
                            Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.parse("package:" + aktivite.getPackageName())
                        );
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        aktivite.startActivity(intent);
                    } catch (Exception ignored) {
                    }
                }
            });
        }

        @JavascriptInterface
        public void gorevDurumuAyarla(boolean gorevde) {
            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .putBoolean(ANAHTAR_GOREVDE, gorevde)
                .apply();

            String kuryeId = tercihler.getString(ANAHTAR_KURYE_ID, "");
            if (!gorevde || kuryeId == null || kuryeId.trim().isEmpty()) {
                aktivite.stopService(new Intent(aktivite, DinleyiciServisi.class));
                return;
            }

            Intent servisIntent = new Intent(aktivite, DinleyiciServisi.class);
            servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                aktivite.startForegroundService(servisIntent);
            } else {
                aktivite.startService(servisIntent);
            }
        }

        @JavascriptInterface
        public void molaDurumuAyarla(boolean moladaMi) {
            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .putBoolean(ANAHTAR_MOLADA, moladaMi)
                .putBoolean(ANAHTAR_GOREVDE, true)
                .apply();

            String kuryeId = tercihler.getString(ANAHTAR_KURYE_ID, "");
            if (kuryeId == null || kuryeId.trim().isEmpty()) {
                return;
            }

            Intent servisIntent = new Intent(aktivite, DinleyiciServisi.class);
            servisIntent.setAction(DinleyiciServisi.EYLEM_OTURUM_GUNCELLENDI);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                aktivite.startForegroundService(servisIntent);
            } else {
                aktivite.startService(servisIntent);
            }
        }

        @JavascriptInterface
        public void oturumKapat() {
            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .remove(ANAHTAR_KURYE_ID)
                .remove(ANAHTAR_KURYE_ADI)
                .remove(ANAHTAR_KURYE_TELEFON)
                .remove(ANAHTAR_ARAC_TIPI)
                .remove(ANAHTAR_PLAKA)
                .remove(ANAHTAR_AKTIF_SIPARIS_ID)
                .remove(ANAHTAR_ROL)
                .remove(ANAHTAR_GOREVDE)
                .remove(ANAHTAR_MOLADA)
                .apply();

            Intent servisIntent = new Intent(aktivite, DinleyiciServisi.class);
            aktivite.stopService(servisIntent);
        }

        @JavascriptInterface
        public void zilAyarla(String seciliKimlik, double sesSeviyesi, String ozelSesVeriUrl) {
            float guvenliSes = (float) Math.max(0.2, Math.min(1.0, sesSeviyesi));
            String temizKimlik = (seciliKimlik != null && !seciliKimlik.trim().isEmpty())
                ? seciliKimlik.trim()
                : "korna_klasik";

            SharedPreferences tercihler = aktivite.getSharedPreferences(TERCIH_ADI, Context.MODE_PRIVATE);
            tercihler.edit()
                .putString(ANAHTAR_ZIL_KIMLIK, temizKimlik)
                .putFloat(ANAHTAR_ZIL_SES_SEVIYESI, guvenliSes)
                .apply();

            File ozelDosya = new File(aktivite.getFilesDir(), OZEL_ZIL_DOSYASI);
            if (ozelSesVeriUrl != null && !ozelSesVeriUrl.trim().isEmpty()) {
                try {
                    String base64Icerik = ozelSesVeriUrl.trim();
                    int virgulIndeks = base64Icerik.indexOf(',');
                    if (virgulIndeks >= 0) {
                        base64Icerik = base64Icerik.substring(virgulIndeks + 1);
                    }
                    byte[] sesBaytlari = Base64.decode(base64Icerik, Base64.DEFAULT);
                    try (FileOutputStream cikti = new FileOutputStream(ozelDosya)) {
                        cikti.write(sesBaytlari);
                        cikti.flush();
                    }
                } catch (Exception ignored) {
                }
            } else if (!"ozel".equals(temizKimlik) && ozelDosya.exists()) {
                ozelDosya.delete();
            }
        }

        @JavascriptInterface
        public void zilCal(String baslik, String detay, boolean kesintisiz, int sureSn) {
            Intent alarmIntent = new Intent(aktivite, DinleyiciServisi.class);
            alarmIntent.setAction(DinleyiciServisi.EYLEM_ZIL_CAL);
            alarmIntent.putExtra(DinleyiciServisi.EKSTRA_BASLIK, baslik != null ? baslik : "Yeni Kurye Görevi");
            alarmIntent.putExtra(DinleyiciServisi.EKSTRA_MESAJ, detay != null ? detay : "Teslime hazır yeni paket bekliyor.");
            alarmIntent.putExtra(DinleyiciServisi.EKSTRA_KESINTISIZ, kesintisiz);
            alarmIntent.putExtra(DinleyiciServisi.EKSTRA_SURE_SN, Math.max(3, Math.min(sureSn, 60)));
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                aktivite.startForegroundService(alarmIntent);
            } else {
                aktivite.startService(alarmIntent);
            }
        }

        @JavascriptInterface
        public void zilSustur() {
            Intent susturIntent = new Intent(aktivite, DinleyiciServisi.class);
            susturIntent.setAction(DinleyiciServisi.EYLEM_ZIL_SUSTUR);
            aktivite.startService(susturIntent);
        }

        @JavascriptInterface
        public boolean pilMuafiyetiVarMi() {
            PowerManager gucYonetimi = (PowerManager) aktivite.getSystemService(Context.POWER_SERVICE);
            if (gucYonetimi == null) return false;
            return gucYonetimi.isIgnoringBatteryOptimizations(aktivite.getPackageName());
        }

        @JavascriptInterface
        @SuppressLint("BatteryLife")
        public void pilOptimizasyonuIste() {
            if (pilMuafiyetiVarMi()) return;
            try {
                Intent intent = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
                intent.setData(Uri.parse("package:" + aktivite.getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                aktivite.startActivity(intent);
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public String uygulamaSurumu() {
            try {
                PackageInfo bilgi = aktivite.getPackageManager().getPackageInfo(aktivite.getPackageName(), 0);
                long surumKodu = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P
                    ? bilgi.getLongVersionCode()
                    : bilgi.versionCode;
                String surumAdi = bilgi.versionName != null ? bilgi.versionName : "1.0.0";
                return "{\"paketAdi\":\"" + aktivite.getPackageName()
                    + "\",\"surumAdi\":\"" + surumAdi
                    + "\",\"surumKodu\":" + surumKodu + "}";
            } catch (Exception e) {
                return "{\"paketAdi\":\"com.afyonevlezzetleri.kurye\",\"surumAdi\":\"1.0.0\",\"surumKodu\":102}";
            }
        }

        @JavascriptInterface
        public void apkGuncelleIndirVeKur(final String indirmeUrl) {
            if (indirmeUrl == null || !indirmeUrl.startsWith("https://")) {
                return;
            }
            new Thread(() -> {
                HttpURLConnection baglanti = null;
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        && !aktivite.getPackageManager().canRequestPackageInstalls()) {
                        aktivite.runOnUiThread(() -> Toast.makeText(
                            aktivite,
                            "Güncelleme kurmak için Afyon Kurye uygulamasına izin verin.",
                            Toast.LENGTH_LONG
                        ).show());
                        Intent izinIntent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + aktivite.getPackageName())
                        );
                        izinIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        aktivite.startActivity(izinIntent);
                        return;
                    }

                    URL aktifUrl = new URL(indirmeUrl);
                    for (int yonlendirme = 0; yonlendirme < 10; yonlendirme++) {
                        baglanti = (HttpURLConnection) aktifUrl.openConnection();
                        baglanti.setConnectTimeout(15000);
                        baglanti.setReadTimeout(60000);
                        baglanti.setInstanceFollowRedirects(false);
                        baglanti.setRequestProperty("User-Agent", "AfyonKurye-Android");
                        baglanti.connect();

                        int durumKodu = baglanti.getResponseCode();
                        if (durumKodu == HttpURLConnection.HTTP_MOVED_PERM
                            || durumKodu == HttpURLConnection.HTTP_MOVED_TEMP
                            || durumKodu == HttpURLConnection.HTTP_SEE_OTHER
                            || durumKodu == 307
                            || durumKodu == 308) {
                            String konum = baglanti.getHeaderField("Location");
                            baglanti.disconnect();
                            baglanti = null;
                            if (konum == null || konum.trim().isEmpty()) {
                                break;
                            }
                            URL sonrakiUrl = new URL(aktifUrl, konum.trim());
                            if (!"https".equalsIgnoreCase(sonrakiUrl.getProtocol())) {
                                break;
                            }
                            aktifUrl = sonrakiUrl;
                            continue;
                        }
                        break;
                    }

                    if (baglanti == null || baglanti.getResponseCode() != HttpURLConnection.HTTP_OK) {
                        Intent tarayiciIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(indirmeUrl));
                        tarayiciIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        aktivite.startActivity(tarayiciIntent);
                        return;
                    }

                    File hedefDosya = new File(aktivite.getCacheDir(), "afyon-kurye-guncelleme.apk");
                    try (InputStream girdi = new BufferedInputStream(baglanti.getInputStream());
                         FileOutputStream cikti = new FileOutputStream(hedefDosya)) {
                        byte[] tampon = new byte[8192];
                        int okunan;
                        while ((okunan = girdi.read(tampon)) != -1) {
                            cikti.write(tampon, 0, okunan);
                        }
                        cikti.flush();
                    }

                    Uri icerikUri = ApkDosyaSaglayici.uriOlustur(aktivite, hedefDosya);
                    Intent kurulumIntent = new Intent(Intent.ACTION_VIEW);
                    kurulumIntent.setDataAndType(icerikUri, "application/vnd.android.package-archive");
                    kurulumIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    aktivite.startActivity(kurulumIntent);
                } catch (Exception hata) {
                    try {
                        Intent tarayiciIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(indirmeUrl));
                        tarayiciIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        aktivite.startActivity(tarayiciIntent);
                    } catch (Exception ignored) {
                    }
                } finally {
                    if (baglanti != null) {
                        baglanti.disconnect();
                    }
                }
            }, "AfyonApkGuncelleme").start();
        }
    }
}
