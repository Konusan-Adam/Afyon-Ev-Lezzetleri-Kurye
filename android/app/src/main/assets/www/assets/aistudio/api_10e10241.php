<?php
$istekOrigin = isset($_SERVER['HTTP_ORIGIN']) ? trim((string)$_SERVER['HTTP_ORIGIN']) : '';
if ($istekOrigin !== '') {
    $izinliOriginMi = (bool)preg_match('#^https?://([a-z0-9-]+\.)*(afyonevlezzetleri\.com\.tr|run\.app|localhost)(:\d+)?$#i', $istekOrigin)
        || strcasecmp($istekOrigin, 'https://appassets.androidplatform.net') === 0
        || strcasecmp($istekOrigin, 'https://127.0.0.1') === 0
        || strpos($istekOrigin, 'http://127.0.0.1:') === 0;
    if ($izinliOriginMi) {
        header("Access-Control-Allow-Origin: " . $istekOrigin);
        header("Vary: Origin");
        header("Access-Control-Allow-Methods: GET, POST, OPTIONS");
        header("Access-Control-Allow-Headers: Content-Type, X-Api-Key, Authorization");
        header("Access-Control-Max-Age: 86400");
    }
}
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'OPTIONS') {
    http_response_code(204);
    exit();
}

header("Content-Type: application/json; charset=utf-8");
header("Cache-Control: no-store, no-cache, must-revalidate, max-age=0");

require_once __DIR__ . '/db.php';
require_once __DIR__ . '/fcm_gonder.php';

date_default_timezone_set('Europe/Istanbul');
try {
    $pdo->exec("SET time_zone = '+03:00'");
} catch (Exception $e) {}

function hizSiniriKontrol($islem) {
    $ip = $_SERVER['HTTP_CF_CONNECTING_IP'] ?? $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
    $dosya = sys_get_temp_dir() . '/afy_rl_' . md5($ip);
    $simdi = time();
    $kayit = file_exists($dosya) ? json_decode(@file_get_contents($dosya), true) : null;
    if (!is_array($kayit) || ($simdi - ($kayit['zaman'] ?? 0)) >= 60) {
        $kayit = ['zaman' => $simdi, 'toplam' => 0, 'siparis' => 0, 'yoklama' => 0];
    }
    if ($islem === 'aktif_siparisler_getir') {
        $kayit['yoklama'] = ($kayit['yoklama'] ?? 0) + 1;
    } else {
        $kayit['toplam']++;
    }
    if (in_array($islem, ['siparis_olustur_atomik', 'belge_ekle', 'musteri_kayit_ol', 'sistem_bildirimi_yayinla'], true)) {
        $kayit['siparis']++;
    }
    @file_put_contents($dosya, json_encode($kayit), LOCK_EX);

    if ($kayit['toplam'] > 300 || ($kayit['yoklama'] ?? 0) > 600 || $kayit['siparis'] > 15) {
        http_response_code(429);
        echo json_encode(["durum" => "hata", "mesaj" => "Cok fazla istek gonderildi, lutfen biraz bekleyin"], JSON_UNESCAPED_UNICODE);
        exit();
    }
}

$API_GIZLI_ANAHTARI = getenv('PHP_API_GIZLI_ANAHTARI') ?: '5v2rJMA9-afyonevlezzetleri-5v2rJMA9';
$AKTARIM_ANAHTARI = getenv('PHP_API_AKTARIM_ANAHTARI') ?: 'afyonevlezzetleri-5v2rJMA9';
$KATI_GUVENLIK_MODU = true;

$TABLO_SUTUNLARI = [
    'kategoriler' => ['ad', 'slug', 'ikon', 'aciklama', 'sira'],
    'alt_kategoriler' => ['ust_kategori_id', 'ad', 'sira'],
    'mutfaklar' => ['ad', 'mutfak_adi', 'aciklama', 'adres', 'ilce', 'mahalle', 'min_siparis_tutari', 'teslimat_ucreti', 'puan', 'degerlendirme_sayisi', 'gorsel_url', 'onayli_mi', 'onay_durumu', 'acik_mi', 'askida_mi', 'tip'],
    'yemekler' => ['mutfak_id', 'baslik', 'aciklama', 'fiyat', 'birim', 'gunluk_stok', 'kalan_stok', 'sinirsiz_stok', 'kategori', 'alt_kategori', 'gorsel_url', 'populer', 'puan', 'stokta_var_mi', 'tukendi_mi', 'onayli_mi'],
    'coklu_menuler' => ['mutfak_id', 'mutfak_adi', 'baslik', 'aciklama', 'fiyat_tipi', 'fiyat', 'stokta_var_mi', 'tukendi_mi', 'onayli_mi'],
    'siparisler' => ['siparis_kodu', 'musteri_id', 'mutfak_id', 'kurye_id', 'durum', 'toplam_tutar', 'odeme_yontemi', 'odeme_durumu', 'teslimat_tipi', 'olusturma_tarihi'],
    'sube_siparisleri' => ['siparis_kodu', 'sube_id', 'sube_adi', 'musteri_id', 'musteri_adi', 'musteri_telefon', 'durum', 'toplam_tutar', 'odeme_yontemi', 'odeme_durumu', 'pin_kodu', 'olusturma_tarihi'],
    'kacirilan_siparisler' => ['musteri_id', 'mutfak_id', 'sebep', 'olusturma_tarihi'],
    'gel_al_subeleri' => ['ad', 'adres', 'ilce', 'mahalle', 'telefon', 'acik_mi'],
    'sube_stoklari' => ['sube_id', 'yemek_id', 'ad', 'fiyat', 'stok_adedi', 'satilan_adet', 'kategori', 'hazir_mi', 'tedarikci_id'],
    'kullanicilar' => ['ad_soyad', 'telefon', 'eposta', 'rol', 'isletme_adi', 'sube_id', 'onayli_mi'],
    'sepet_elemanlari' => ['musteri_id', 'yemek_id', 'mutfak_id', 'adet', 'birim_fiyat'],
    'ortak_sepetler' => ['sepet_kodu', 'olusturan_musteri_kimligi', 'durum'],
    'ortak_sepet_elemanlari' => ['ortak_sepet_kimligi', 'yemek_kimligi', 'adet', 'fiyat'],
    'ortak_sepet_katilimcilari' => ['ortak_sepet_kimligi', 'katilimci_adi'],
    'musteri_adresleri' => ['musteri_kimligi', 'baslik', 'mahalle', 'ilce', 'telefon', 'varsayilan_mi'],
    'misafir_kullanicilar' => [],
    'musteri_favorileri' => ['musteri_id', 'hedef_id'],
    'degerlendirmeler' => ['siparis_id', 'mutfak_id', 'puan', 'yorum'],
    'kupon_kullanimlari' => ['musteri_id', 'kupon_kodu'],
    'tedarikci_hakedisleri' => ['sube_id', 'tedarikci_id', 'urun_id', 'toplam_hakedis', 'durum', 'tarih'],
    'hakedis_talepleri' => ['mutfak_id', 'tutar', 'durum'],
    'hakedis_hareketleri' => ['mutfak_id', 'tutar'],
    'faturalar' => ['siparis_id'],
    'paytr_oturumlari' => ['siparis_id', 'durum'],
    'hukuki_onay_loglari' => ['kullanici_id'],
    'canli_trafik' => ['oturumId', 'kaynak'],
    'genel_ayarlar' => [],
    'sistem_ayarlari' => [],
    'reklam_ayarlari' => [],
    'sozlesmeler' => ['konum', 'icerik'],
    'yonetim_guvenlik_kasasi' => ['telefon'],
    'komisyon_ayarlari' => ['tip', 'hedefId', 'oran', 'aktif_mi'],
    'mutfak_afisleri' => ['mutfak_id', 'mutfak_adi', 'baslik', 'aktif_mi', 'onayli_mi'],
    'kampanyalar' => ['baslik', 'aktif_mi'],
    'patron_bildirimleri' => ['tur'],
    'tamamlanan_siparisler' => ['siparis_kodu', 'musteri_id', 'mutfak_id', 'kurye_id', 'durum', 'toplam_tutar', 'odeme_yontemi', 'odeme_durumu', 'teslimat_tipi', 'olusturma_tarihi'],
    'kurye_konumlari' => ['siparis_id', 'kurye_id', 'enlem', 'boylam'],
    'sistem_uyari_bandi' => ['aktif_mi', 'metin'],
    'toplu_siparis_talepleri' => ['talep_kodu', 'musteri_id', 'musteri_adi', 'musteri_telefon', 'urun_id', 'urun_adi', 'kategori', 'olcu_birimi', 'standart_aciklama', 'min_gramaj', 'toplam_miktar', 'kalan_miktar', 'ustlenilen_miktar', 'alinan_miktar', 'birim_fiyat', 'toplam_tutar', 'teslim_tarihi', 'teslim_saati', 'teslimat_mahalle', 'durum', 'odeme_durumu', 'olusturma_tarihi'],
    'toplu_siparis_paylari' => ['talep_id', 'talep_kodu', 'mutfak_id', 'mutfak_adi', 'alinan_miktar', 'birim_fiyat', 'toplam_hakedis', 'olcu_birimi', 'standart_onaylandi_mi', 'durum', 'olusturma_tarihi'],
    'sistem_bildirimleri' => ['baslik', 'mesaj', 'tur', 'oncelik', 'hedef_rol', 'hedef_id', 'gonderen_rol', 'gonderen_adi', 'tiklama_eylemi', 'hedef_url', 'fcm_gonderildi_mi', 'aktif_mi', 'bitis_tarihi', 'olusturma_tarihi'],
    'sistem_bildirim_okumalari' => ['bildirim_id', 'kullanici_id', 'okunma_tarihi'],
    'urun_seo_kayitlari' => ['urun_id', 'mutfak_id', 'slug', 'seo_baslik', 'seo_aciklama', 'og_baslik', 'og_aciklama', 'og_gorsel', 'kanonik_url', 'anahtar_kelimeler', 'sss_json', 'aktif_mi', 'otomatik_durum', 'kilitli_mi', 'puan', 'son_bot_bildirim_tarihi']
];

$HASSAS_KOLEKSIYONLAR = [
    'yonetim_guvenlik_kasasi', 'sistem_ayarlari', 'komisyon_ayarlari',
    'tedarikci_hakedisleri', 'hakedis_talepleri', 'hakedis_hareketleri',
    'faturalar', 'paytr_oturumlari', 'hukuki_onay_loglari'
];

$MUSTERI_YAZABILIR_KOLEKSIYONLAR = [
    'canli_trafik', 'sepet_elemanlari', 'ortak_sepetler', 'ortak_sepet_elemanlari',
    'ortak_sepet_katilimcilari', 'kacirilan_siparisler', 'siparisler', 'sube_siparisleri',
    'musteri_adresleri', 'misafir_kullanicilar', 'musteri_favorileri', 'degerlendirmeler',
    'patron_bildirimleri', 'kupon_kullanimlari', 'toplu_siparis_talepleri', 'sistem_bildirim_okumalari'
];

function yanitVer($veri, $kod = 200) {
    http_response_code($kod);
    echo json_encode($veri, JSON_UNESCAPED_UNICODE);
    exit();
}

function arkaPlandaBildirimCalistir($yanitVeri, callable $islem) {
    $arkaPlanDestegi = function_exists('fastcgi_finish_request');
    if ($arkaPlanDestegi) {
        echo json_encode($yanitVeri, JSON_UNESCAPED_UNICODE);
        fastcgi_finish_request();
    }
    try {
        $islem();
    } catch (Throwable $e) {}

    if (!$arkaPlanDestegi) {
        yanitVer($yanitVeri);
    }
    exit();
}

function yoneticiBildirimFcmGonder($pdo, $baslik, $icerik, $veri = []) {
    try {
        $stmt = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol IN ('admin', 'patron') AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 20");
        while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
            if (!empty($satir['fcm_token'])) {
                fcmBildirimGonder($satir['fcm_token'], $baslik, $icerik, $veri);
            }
        }
    } catch (Exception $e) {}
}

function turkceSlugPhp($metin) {
    $harita = [
        'Ğ' => 'g', 'ğ' => 'g', 'Ü' => 'u', 'ü' => 'u',
        'Ş' => 's', 'ş' => 's', 'İ' => 'i', 'I' => 'i', 'ı' => 'i',
        'Ö' => 'o', 'ö' => 'o', 'Ç' => 'c', 'ç' => 'c',
    ];
    $donusmus = strtr((string)$metin, $harita);
    $donusmus = strtolower($donusmus);
    $donusmus = preg_replace('/[^a-z0-9]+/', '-', $donusmus);
    return trim((string)$donusmus, '-');
}

function bildirimMusteriyeUygunMu($belge) {
    $aktif = $belge['aktif_mi'] ?? true;
    if ($aktif === false || $aktif === 0 || $aktif === '0') return false;
    $hedefRol = strtolower(trim((string)($belge['hedef_rol'] ?? 'tumu')));
    if ($hedefRol !== 'tumu' && $hedefRol !== 'musteri') return false;
    $bitis = trim((string)($belge['bitis_tarihi'] ?? ''));
    if ($bitis !== '') {
        $bitisTs = strtotime($bitis);
        if ($bitisTs !== false && $bitisTs < time()) return false;
    }
    return true;
}

function hedefFcmTokenleriniTopla($pdo, $hedefRol, $hedefId = '') {
    $tokenler = [];
    $ekle = function ($t) use (&$tokenler) {
        $temiz = trim((string)$t);
        if ($temiz !== '') $tokenler[$temiz] = true;
    };

    try {
        if ($hedefId !== '') {
            if ($hedefRol === 'mutfak') {
                $s = $pdo->prepare("SELECT fcm_token FROM `mutfaklar` WHERE id = ? LIMIT 1");
                $s->execute([$hedefId]);
                $ekle($s->fetchColumn());
            } elseif ($hedefRol === 'sube') {
                $s = $pdo->prepare("SELECT fcm_token FROM `gel_al_subeleri` WHERE id = ? LIMIT 1");
                $s->execute([$hedefId]);
                $ekle($s->fetchColumn());
            }
            $s2 = $pdo->prepare("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE (id = ? OR telefon = ? OR isletme_id = ?) AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 10");
            $s2->execute([$hedefId, $hedefId, $hedefId]);
            while ($r = $s2->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
            return array_keys($tokenler);
        }

        if ($hedefRol === 'admin') {
            $s = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol IN ('admin', 'patron') AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 30");
            while ($r = $s->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        } elseif ($hedefRol === 'mutfak') {
            $s1 = $pdo->query("SELECT DISTINCT fcm_token FROM `mutfaklar` WHERE fcm_token IS NOT NULL AND fcm_token != '' LIMIT 200");
            while ($r = $s1->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
            $s2 = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol IN ('ev_mutfagi', 'ticari_restoran', 'mutfak', 'asci') AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 200");
            while ($r = $s2->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        } elseif ($hedefRol === 'sube') {
            $s1 = $pdo->query("SELECT DISTINCT fcm_token FROM `gel_al_subeleri` WHERE fcm_token IS NOT NULL AND fcm_token != '' LIMIT 100");
            while ($r = $s1->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
            $s2 = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol IN ('sube', 'gel_al_sube', 'sube_admin', 'sube_yetkilisi') AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 100");
            while ($r = $s2->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        } elseif ($hedefRol === 'kurye') {
            $s = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol = 'kurye' AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 150");
            while ($r = $s->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        } elseif ($hedefRol === 'musteri') {
            $s = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol = 'musteri' AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 300");
            while ($r = $s->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        } else {
            $s1 = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE fcm_token IS NOT NULL AND fcm_token != '' LIMIT 300");
            while ($r = $s1->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
            $s2 = $pdo->query("SELECT DISTINCT fcm_token FROM `mutfaklar` WHERE fcm_token IS NOT NULL AND fcm_token != '' LIMIT 150");
            while ($r = $s2->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
            $s3 = $pdo->query("SELECT DISTINCT fcm_token FROM `gel_al_subeleri` WHERE fcm_token IS NOT NULL AND fcm_token != '' LIMIT 100");
            while ($r = $s3->fetch(PDO::FETCH_ASSOC)) $ekle($r['fcm_token'] ?? '');
        }
    } catch (Exception $e) {}

    return array_keys($tokenler);
}

function sistemBildirimiOlusturVeFcmAt($pdo, $sutunHaritasi, $alanlar, $fcmGonder = true) {
    try {
        $id = isset($alanlar['id']) && $alanlar['id'] !== ''
            ? (string)$alanlar['id']
            : ('sb_' . str_replace('.', '', uniqid('', true)));
        $hedefRol = strtolower(trim((string)($alanlar['hedef_rol'] ?? 'tumu')));
        $hedefId = trim((string)($alanlar['hedef_id'] ?? ''));
        $baslik = trim((string)($alanlar['baslik'] ?? 'Afyon Ev Lezzetleri'));
        $mesaj = trim((string)($alanlar['mesaj'] ?? ''));
        if ($baslik === '' || $mesaj === '') return null;

        $kayit = [
            'id' => $id,
            'baslik' => $baslik,
            'mesaj' => $mesaj,
            'tur' => (string)($alanlar['tur'] ?? 'sistem'),
            'oncelik' => (string)($alanlar['oncelik'] ?? 'normal'),
            'hedef_rol' => $hedefRol,
            'hedef_id' => $hedefId,
            'gonderen_rol' => (string)($alanlar['gonderen_rol'] ?? 'sistem'),
            'gonderen_adi' => (string)($alanlar['gonderen_adi'] ?? 'Afyon Ev Lezzetleri'),
            'tiklama_eylemi' => (string)($alanlar['tiklama_eylemi'] ?? ''),
            'hedef_url' => (string)($alanlar['hedef_url'] ?? ''),
            'fcm_gonderildi_mi' => $fcmGonder ? 1 : 0,
            'aktif_mi' => 1,
            'bitis_tarihi' => (string)($alanlar['bitis_tarihi'] ?? ''),
            'olusturma_tarihi' => (string)($alanlar['olusturma_tarihi'] ?? date('c')),
        ];
        tabloyaKaydet($pdo, 'sistem_bildirimleri', $id, $kayit, $sutunHaritasi);

        if ($fcmGonder) {
            $tokenler = hedefFcmTokenleriniTopla($pdo, $hedefRol, $hedefId);
            foreach ($tokenler as $token) {
                fcmBildirimGonder($token, $baslik, $mesaj, [
                    'bildirim_id' => $id,
                    'tur' => $kayit['tur'],
                    'hedef_rol' => $hedefRol,
                ]);
            }
        }
        return $id;
    } catch (Exception $e) {
        return null;
    }
}

function gecerliKoleksiyonMu($ad, $tablolar) {
    return is_string($ad) && array_key_exists($ad, $tablolar);
}

function gecerliBelgeIdMu($id) {
    return is_string($id) && strlen($id) > 0 && strlen($id) <= 200;
}

function gelenApiAnahtariAl() {
    $adaySunucu = ['HTTP_X_API_KEY', 'REDIRECT_HTTP_X_API_KEY'];
    foreach ($adaySunucu as $anahtar) {
        if (!empty($_SERVER[$anahtar])) {
            return trim((string)$_SERVER[$anahtar]);
        }
    }
    $adayAuth = ['HTTP_AUTHORIZATION', 'REDIRECT_HTTP_AUTHORIZATION'];
    foreach ($adayAuth as $anahtar) {
        if (!empty($_SERVER[$anahtar])) {
            $auth = trim((string)$_SERVER[$anahtar]);
            if (stripos($auth, 'Bearer ') === 0) {
                return trim(substr($auth, 7));
            }
        }
    }
    $basliklar = null;
    if (function_exists('getallheaders')) {
        $basliklar = @getallheaders();
    } elseif (function_exists('apache_request_headers')) {
        $basliklar = @apache_request_headers();
    }
    if (is_array($basliklar)) {
        foreach ($basliklar as $k => $v) {
            $kl = strtolower((string)$k);
            if ($kl === 'x-api-key' && trim((string)$v) !== '') {
                return trim((string)$v);
            }
            if ($kl === 'authorization') {
                $auth = trim((string)$v);
                if (stripos($auth, 'Bearer ') === 0) {
                    return trim(substr($auth, 7));
                }
            }
        }
    }
    return '';
}

function sunucuAnahtariGecerliMi($beklenen) {
    if (!is_string($beklenen) || $beklenen === '' || strpos($beklenen, 'BURAYA_') === 0) {
        return false;
    }
    $gelen = gelenApiAnahtariAl();
    return $gelen !== '' && hash_equals($beklenen, $gelen);
}

function degerEslesirMi($kayitDeger, $aranan) {
    if (is_bool($aranan)) {
        return $kayitDeger === $aranan || ($aranan === true && ($kayitDeger === 1 || $kayitDeger === '1')) || ($aranan === false && ($kayitDeger === 0 || $kayitDeger === '0'));
    }
    if (is_bool($kayitDeger)) return false;
    if ($kayitDeger === null) return $aranan === null;
    if (is_numeric($kayitDeger) && is_numeric($aranan)) {
        return (string)$kayitDeger === (string)$aranan;
    }
    return $kayitDeger === $aranan;
}

function satirCoz($satir) {
    $veri = [];
    if (!empty($satir['ek_veri'])) {
        $cozulen = json_decode($satir['ek_veri'], true);
        if (is_array($cozulen)) $veri = $cozulen;
    }
    foreach ($satir as $k => $v) {
        if ($k === 'ek_veri' || $k === 'guncellenme_tarihi') continue;
        if (!array_key_exists($k, $veri) && $v !== null) $veri[$k] = $v;
    }
    $veri['id'] = $satir['id'];
    return $veri;
}

function fizikselTabloVarMi($pdo, $koleksiyon) {
    static $onbellek = [];
    if (array_key_exists($koleksiyon, $onbellek)) return $onbellek[$koleksiyon];
    try {
        $stmt = $pdo->prepare("SHOW TABLES LIKE ?");
        $stmt->execute([$koleksiyon]);
        $varMi = (bool)$stmt->fetchColumn();
        $onbellek[$koleksiyon] = $varMi;
        return $varMi;
    } catch (Exception $e) {
        return true;
    }
}

function tabloFizikselSutunlariAl($pdo, $koleksiyon) {
    static $onbellek = [];
    if (isset($onbellek[$koleksiyon])) return $onbellek[$koleksiyon];
    try {
        $stmt = $pdo->query("SHOW COLUMNS FROM `$koleksiyon`");
        $mevcut = [];
        while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
            if (!empty($satir['Field'])) $mevcut[$satir['Field']] = true;
        }
        $onbellek[$koleksiyon] = $mevcut;
        return $mevcut;
    } catch (Exception $e) {
        return null;
    }
}

function tabloyaKaydet($pdo, $koleksiyon, $belgeId, $veri, $sutunHaritasi) {
    $veri['id'] = $belgeId;
    $ekVeriJson = json_encode($veri, JSON_UNESCAPED_UNICODE);
    if ($ekVeriJson === false) {
        $ekVeriJson = '{}';
    }
    $sutunlar = ['`id`', '`ek_veri`'];
    $degerler = [$belgeId, $ekVeriJson];
    $guncelleListesi = ["`ek_veri` = VALUES(`ek_veri`)", "`guncellenme_tarihi` = CURRENT_TIMESTAMP"];

    $fizikselSutunlar = tabloFizikselSutunlariAl($pdo, $koleksiyon);
    $izinliSutunlar = isset($sutunHaritasi[$koleksiyon]) ? $sutunHaritasi[$koleksiyon] : [];
    foreach ($izinliSutunlar as $alan) {
        if ($fizikselSutunlar !== null && !isset($fizikselSutunlar[$alan])) continue;
        if (array_key_exists($alan, $veri)) {
            $sutunlar[] = "`$alan`";
            $val = $veri[$alan];
            if (is_bool($val)) $val = $val ? 1 : 0;
            elseif (is_array($val)) $val = json_encode($val, JSON_UNESCAPED_UNICODE);
            $degerler[] = $val;
            $guncelleListesi[] = "`$alan` = VALUES(`$alan`)";
        }
    }

    $yerTutucu = implode(',', array_fill(0, count($degerler), '?'));
    $sql = "INSERT INTO `$koleksiyon` (" . implode(',', $sutunlar) . ") VALUES ($yerTutucu) ON DUPLICATE KEY UPDATE " . implode(',', $guncelleListesi);
    $stmt = $pdo->prepare($sql);
    $stmt->execute($degerler);
}

$hamGovde = file_get_contents("php://input");
$govde = $hamGovde ? json_decode($hamGovde, true) : [];
if (!is_array($govde)) $govde = [];

$islem = isset($_GET['islem']) ? $_GET['islem'] : (isset($govde['islem']) ? $govde['islem'] : '');
$koleksiyon = isset($_GET['koleksiyon']) ? $_GET['koleksiyon'] : (isset($govde['koleksiyon']) ? $govde['koleksiyon'] : '');
$belgeId = isset($_GET['belge_id']) ? $_GET['belge_id'] : (isset($govde['belge_id']) ? $govde['belge_id'] : '');

if ($belgeId === '' && $koleksiyon === 'canli_trafik') {
    if (isset($govde['oturumId'])) $belgeId = (string)$govde['oturumId'];
    elseif (isset($govde['id'])) $belgeId = (string)$govde['id'];
    elseif (isset($govde['veri']['oturumId'])) $belgeId = (string)$govde['veri']['oturumId'];
}

$maks = isset($_GET['maks']) ? (int)$_GET['maks'] : (isset($govde['maks']) ? (int)$govde['maks'] : 300);
if ($maks <= 0) $maks = 300;
if ($maks > 1000) $maks = 1000;

$yetkiliSunucuMu = sunucuAnahtariGecerliMi($API_GIZLI_ANAHTARI);

try {
    if ($islem === 'saglik') {
        if ($yetkiliSunucuMu) {
            $sayim = [];
            foreach (array_keys($TABLO_SUTUNLARI) as $tablo) {
                if (!fizikselTabloVarMi($pdo, $tablo)) {
                    $sayim[] = ["koleksiyon" => $tablo, "adet" => 0, "eksik" => true];
                    continue;
                }
                $adet = (int)$pdo->query("SELECT COUNT(*) FROM `$tablo`")->fetchColumn();
                $sayim[] = ["koleksiyon" => $tablo, "adet" => $adet];
            }
            yanitVer(["durum" => "basarili", "mesaj" => "Iliskisel MySQL API aktif", "koleksiyonlar" => $sayim]);
        }
        yanitVer(["durum" => "basarili", "mesaj" => "Iliskisel MySQL API aktif"]);
    }

    if ($islem === 'robots_txt') {
        if (file_exists(__DIR__ . '/seo_bot_yardimcisi.php')) {
            require_once __DIR__ . '/seo_bot_yardimcisi.php';
            seoRobotsTxtYanitla();
        }
        header("Content-Type: text/plain; charset=utf-8");
        echo "User-agent: *\nAllow: /\nAllow: /urun/\nAllow: /llms.txt\nDisallow: /api/\nDisallow: /musteri\n\nSitemap: https://afyonevlezzetleri.com.tr/sitemap.xml\n";
        exit();
    }

    if ($islem === 'llms_txt') {
        if (file_exists(__DIR__ . '/seo_bot_yardimcisi.php')) {
            require_once __DIR__ . '/seo_bot_yardimcisi.php';
            seoLlmsTxtYanitla($pdo);
        }
        header("Content-Type: text/plain; charset=utf-8");
        echo "# Afyon Ev Lezzetleri\n\n> Afyonkarahisar yöresel ev yemeklerini doğrulanmış yöresel mutfaklardan sunan yerel sipariş platformu.\n";
        exit();
    }

    if ($islem === 'urun_seo_sayfasi') {
        if (file_exists(__DIR__ . '/seo_bot_yardimcisi.php')) {
            require_once __DIR__ . '/seo_bot_yardimcisi.php';
            $seoSlug = isset($_GET['slug']) ? (string)$_GET['slug'] : (isset($govde['slug']) ? (string)$govde['slug'] : '');
            seoUrunSayfasiYanitla($pdo, $seoSlug);
        }
        yanitVer(["durum" => "hata", "mesaj" => "SEO modulu yuklu degil"], 503);
    }

    if ($islem === 'sitemap_xml') {
        header("Content-Type: application/xml; charset=utf-8");
        header("Cache-Control: public, max-age=1800");
        $taban = "https://afyonevlezzetleri.com.tr";
        $xmlKacis = function ($v) {
            return htmlspecialchars((string)$v, ENT_XML1 | ENT_QUOTES, 'UTF-8');
        };
        $adresler = [
            [$taban . '/', 'daily', '1.0'],
            [$taban . '/llms.txt', 'weekly', '0.5'],
            [$taban . '/gizlilik-politikasi/', 'monthly', '0.3'],
            [$taban . '/kullanim-kosullari/', 'monthly', '0.3'],
        ];
        $gorulen = [];
        foreach ($adresler as $a) $gorulen[$a[0]] = true;
        $ekleUrl = function ($yol, $freq, $prio) use ($taban, &$adresler, &$gorulen) {
            $tam = $taban . $yol;
            if (!isset($gorulen[$tam])) {
                $gorulen[$tam] = true;
                $adresler[] = [$tam, $freq, $prio];
            }
        };

        try {
            $katStmt = $pdo->query("SELECT id, ad, slug, ek_veri FROM `kategoriler` LIMIT 100");
            while ($r = $katStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                $slug = turkceSlugPhp($b['slug'] ?? ($b['ad'] ?? ''));
                if ($slug !== '' && $slug !== 'tumu' && $slug !== 'hepsi') {
                    $ekleUrl('/kategori/' . $slug, 'daily', '0.8');
                }
            }
        } catch (Exception $e) {}

        try {
            $mutStmt = $pdo->query("SELECT id, ad, mutfak_adi, ek_veri FROM `mutfaklar` LIMIT 400");
            $mutListe = [];
            $mutSayac = [];
            while ($r = $mutStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                if (!empty($b['askida_mi']) || ($b['onayli_mi'] ?? true) === false || ($b['onay_durumu'] ?? '') === 'reddedildi') continue;
                $temel = turkceSlugPhp($b['slug'] ?? ($b['mutfak_adi'] ?? ($b['ad'] ?? '')));
                if ($temel !== '') {
                    $mutSayac[$temel] = ($mutSayac[$temel] ?? 0) + 1;
                    $mutListe[] = [$b, $temel];
                }
            }
            foreach ($mutListe as [$b, $temel]) {
                $slug = (empty($b['slug']) && ($mutSayac[$temel] ?? 0) > 1)
                    ? ($temel . '-' . substr(str_replace('-', '', turkceSlugPhp($b['id'] ?? '')), -4))
                    : $temel;
                $ekleUrl('/mutfak/' . $slug, 'daily', '0.85');
            }
        } catch (Exception $e) {}

        $seoSlugHaritasi = [];
        try {
            $seoStmt = $pdo->query("SELECT id, urun_id, slug, ek_veri FROM `urun_seo_kayitlari` LIMIT 1000");
            while ($sr = $seoStmt->fetch(PDO::FETCH_ASSOC)) {
                $sb = satirCoz($sr);
                $uId = (string)($sb['urun_id'] ?? ($sb['id'] ?? ''));
                $sSlug = turkceSlugPhp($sb['slug'] ?? '');
                if ($uId !== '' && $sSlug !== '') {
                    $seoSlugHaritasi[$uId] = $sSlug;
                }
            }
        } catch (Exception $e) {}

        try {
            $yemStmt = $pdo->query("SELECT id, baslik, ek_veri FROM `yemekler` LIMIT 800");
            $yemListe = [];
            $yemSayac = [];
            while ($r = $yemStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                if (($b['stokta_var_mi'] ?? true) === false || !empty($b['tukendi_mi']) || ($b['onayli_mi'] ?? true) === false || in_array(($b['onay_durumu'] ?? ''), ['beklemede', 'reddedildi'], true)) continue;
                $seoSlug = $seoSlugHaritasi[(string)($b['id'] ?? '')] ?? '';
                $temel = $seoSlug !== '' ? $seoSlug : turkceSlugPhp($b['slug'] ?? ($b['baslik'] ?? ''));
                if ($temel !== '') {
                    $yemSayac[$temel] = ($yemSayac[$temel] ?? 0) + 1;
                    $yemListe[] = [$b, $temel, $seoSlug !== ''];
                }
            }
            foreach ($yemListe as [$b, $temel, $ozelSeoMu]) {
                $slug = (!$ozelSeoMu && empty($b['slug']) && ($yemSayac[$temel] ?? 0) > 1)
                    ? ($temel . '-' . substr(str_replace('-', '', turkceSlugPhp($b['id'] ?? '')), -4))
                    : $temel;
                $ekleUrl('/urun/' . $slug, 'daily', '0.9');
            }
        } catch (Exception $e) {}

        try {
            $subStmt = $pdo->query("SELECT id, ad, ek_veri FROM `gel_al_subeleri` LIMIT 100");
            while ($r = $subStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                if (($b['acik_mi'] ?? true) === false) continue;
                $slug = turkceSlugPhp($b['slug'] ?? ($b['ad'] ?? ($b['id'] ?? '')));
                if ($slug !== '') $ekleUrl('/sube/' . $slug, 'weekly', '0.75');
            }
        } catch (Exception $e) {}

        echo "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n";
        echo "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n";
        foreach ($adresler as $a) {
            echo "  <url>\n    <loc>" . $xmlKacis($a[0]) . "</loc>\n    <changefreq>" . $a[1] . "</changefreq>\n    <priority>" . $a[2] . "</priority>\n  </url>\n";
        }
        echo "</urlset>\n";
        exit();
    }

    if ($islem === 'seo_sitemap_verisi') {
        if (!$yetkiliSunucuMu) {
            hizSiniriKontrol($islem);
        }

        $mutfaklar = [];
        try {
            $mStmt = $pdo->query("SELECT id, ad, mutfak_adi, aciklama, ilce, mahalle, puan, degerlendirme_sayisi, gorsel_url, onayli_mi, onay_durumu, acik_mi, askida_mi, ek_veri FROM `mutfaklar` LIMIT 400");
            while ($r = $mStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                if (!empty($b['askida_mi']) || ($b['onayli_mi'] ?? true) === false || ($b['onay_durumu'] ?? '') === 'reddedildi') continue;
                $mutfaklar[] = [
                    'id' => (string)($b['id'] ?? ''),
                    'ad' => (string)($b['ad'] ?? ''),
                    'mutfak_adi' => (string)($b['mutfak_adi'] ?? ($b['ad'] ?? '')),
                    'aciklama' => (string)($b['aciklama'] ?? ''),
                    'ilce' => (string)($b['ilce'] ?? ''),
                    'mahalle' => (string)($b['mahalle'] ?? ''),
                    'puan' => (float)($b['puan'] ?? 0),
                    'degerlendirme_sayisi' => (int)($b['degerlendirme_sayisi'] ?? 0),
                    'gorsel_url' => (string)($b['gorsel_url'] ?? ''),
                    'acik_mi' => ($b['acik_mi'] ?? true) !== false,
                ];
            }
        } catch (Exception $e) {}

        $yemekler = [];
        try {
            $yStmt = $pdo->query("SELECT * FROM `yemekler` LIMIT 1000");
            while ($r = $yStmt->fetch(PDO::FETCH_ASSOC)) {
                $b = satirCoz($r);
                if (($b['onayli_mi'] ?? true) === false || in_array(($b['onay_durumu'] ?? ''), ['beklemede', 'reddedildi'], true)) continue;
                $yemekler[] = $b;
            }
        } catch (Exception $e) {}

        $seoKayitlari = [];
        try {
            $sStmt = $pdo->query("SELECT * FROM `urun_seo_kayitlari` LIMIT 1000");
            while ($r = $sStmt->fetch(PDO::FETCH_ASSOC)) {
                $seoKayitlari[] = satirCoz($r);
            }
        } catch (Exception $e) {}

        $seoAyarlari = null;
        try {
            $aStmt = $pdo->prepare("SELECT * FROM `genel_ayarlar` WHERE id = 'seo_ayarlari' LIMIT 1");
            $aStmt->execute();
            $aSatir = $aStmt->fetch(PDO::FETCH_ASSOC);
            if ($aSatir) {
                $aVeri = satirCoz($aSatir);
                if (!$yetkiliSunucuMu) {
                    unset($aVeri['indexnow_anahtari']);
                }
                $seoAyarlari = $aVeri;
            }
        } catch (Exception $e) {}

        yanitVer([
            "durum" => "basarili",
            "yemekler" => $yemekler,
            "mutfaklar" => $mutfaklar,
            "seo_kayitlari" => $seoKayitlari,
            "seo_ayarlari" => $seoAyarlari,
        ]);
    }

    if ($islem === 'fcm_token_kaydet' && $koleksiyon === '' && isset($govde['hedef_tablo'])) {
        $koleksiyon = (string)$govde['hedef_tablo'];
    }

    if ($islem === 'aktif_siparisler_getir' && $koleksiyon === '') {
        $koleksiyon = 'siparisler';
    }

    if (in_array($koleksiyon, ['kuryeler', 'kurye_ayarlari'], true) && !fizikselTabloVarMi($pdo, $koleksiyon)) {
        if ($koleksiyon === 'kuryeler' && $KATI_GUVENLIK_MODU && !$yetkiliSunucuMu) {
            yanitVer(["durum" => "hata", "mesaj" => "Bu tabloya erisim icin yetki anahtari gereklidir"], 403);
        }
        if ($islem === 'belge_getir') {
            yanitVer(["durum" => "basarili", "veri" => null]);
        }
        if ($islem === 'koleksiyon_getir' || $islem === 'sorgula') {
            yanitVer(["durum" => "basarili", "veriler" => []]);
        }
        if ($koleksiyon === 'kuryeler' && $islem === 'belge_kaydet') {
            yanitVer(["durum" => "basarili", "id" => $belgeId, "atlandi" => true]);
        }
    }

    if (!gecerliKoleksiyonMu($koleksiyon, $TABLO_SUTUNLARI)) {
        yanitVer(["durum" => "hata", "mesaj" => "Gecersiz veya tanimsiz tablo adi: " . $koleksiyon], 400);
    }

    if ($KATI_GUVENLIK_MODU && !$yetkiliSunucuMu) {
        hizSiniriKontrol($islem);

        if (in_array($koleksiyon, $HASSAS_KOLEKSIYONLAR, true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Bu tabloya erisim icin yetki anahtari gereklidir"], 403);
        }

        $topluOkumaYasakli = ['kullanicilar', 'musteri_adresleri', 'misafir_kullanicilar', 'siparisler', 'sube_siparisleri', 'tamamlanan_siparisler', 'kacirilan_siparisler', 'toplu_siparis_talepleri', 'toplu_siparis_paylari', 'sistem_bildirim_okumalari'];
        if ($islem === 'koleksiyon_getir' && in_array($koleksiyon, $topluOkumaYasakli, true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Toplu veri okuma yetkisi yok"], 403);
        }

        if ($islem === 'belge_sil' && in_array($koleksiyon, ['siparisler', 'sube_siparisleri', 'tamamlanan_siparisler', 'kacirilan_siparisler', 'toplu_siparis_talepleri', 'toplu_siparis_paylari', 'sistem_bildirimleri', 'urun_seo_kayitlari'], true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Bu tablodan silme islemi icin yetki anahtari gereklidir"], 403);
        }

        if (in_array($islem, ['toplu_siparis_pay_al', 'sistem_bildirimi_yayinla'], true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Bu islem icin yetki anahtari gereklidir"], 403);
        }

        if ($islem === 'fcm_token_kaydet') {
            yanitVer(["durum" => "hata", "mesaj" => "Yetkisiz yazma istegi"], 403);
        }

        if ($islem === 'belge_kaydet' && in_array($koleksiyon, ['siparisler', 'sube_siparisleri'], true)) {
            $gelenVeri = isset($govde['veri']) && is_array($govde['veri']) ? $govde['veri'] : [];
            $korumaliAlanlar = ['toplam_tutar', 'urun_tutari', 'odeme_durumu', 'komisyon_tutari', 'net_hakedis', 'paytr_oid'];
            foreach ($korumaliAlanlar as $kAlan) {
                if (array_key_exists($kAlan, $gelenVeri)) {
                    yanitVer(["durum" => "hata", "mesaj" => "Finansal siparis alanlari disaridan degistirilemez"], 403);
                }
            }
        }

        if ($islem === 'siparis_olustur_atomik' && isset($govde['veri']) && is_array($govde['veri'])) {
            $gelenOdemeDurumu = $govde['veri']['odeme_durumu'] ?? ($govde['veri']['odemeDurumu'] ?? '');
            if ($gelenOdemeDurumu === 'odendi') {
                $oid = trim((string)($govde['veri']['paytr_oid'] ?? ($govde['veri']['paytrOid'] ?? '')));
                $paytrDogrulandi = false;
                if ($oid !== '') {
                    $pStmt = $pdo->prepare("SELECT durum, ek_veri FROM `paytr_oturumlari` WHERE id = ? LIMIT 1");
                    $pStmt->execute([$oid]);
                    $pSatir = $pStmt->fetch(PDO::FETCH_ASSOC);
                    if ($pSatir) {
                        $pVeri = satirCoz($pSatir);
                        $paytrDogrulandi = (($pVeri['durum'] ?? '') === 'odendi');
                    }
                }
                if (!$paytrDogrulandi) {
                    $govde['veri']['odeme_durumu'] = 'bekliyor';
                    $govde['veri']['odemeDurumu'] = 'bekliyor';
                }
            }
        }

        $yazmaIslemiMi = in_array($islem, ['belge_kaydet', 'belge_ekle', 'belge_sil', 'sube_stok_dus', 'sube_stok_iade', 'siparis_olustur_atomik'], true);
        if ($yazmaIslemiMi && !in_array($koleksiyon, $MUSTERI_YAZABILIR_KOLEKSIYONLAR, true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Yetkisiz yazma istegi"], 403);
        }
    }

    if ($islem === 'koleksiyon_getir') {
        $fizikselSutunlar = tabloFizikselSutunlariAl($pdo, $koleksiyon);
        $siraSutun = ($fizikselSutunlar === null || isset($fizikselSutunlar['guncellenme_tarihi'])) ? 'guncellenme_tarihi' : 'id';
        $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` ORDER BY `$siraSutun` DESC LIMIT " . (int)$maks);
        $stmt->execute();
        $liste = [];
        while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $cozulen = satirCoz($satir);
            if ($koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($cozulen)) {
                continue;
            }
            $liste[] = $cozulen;
        }
        yanitVer(["durum" => "basarili", "veriler" => $liste]);
    }

    if ($islem === 'sorgula') {
        $alan = isset($govde['alan']) ? (string)$govde['alan'] : (isset($_GET['alan']) ? (string)$_GET['alan'] : '');
        $deger = array_key_exists('deger', $govde) ? $govde['deger'] : (isset($_GET['deger']) ? $_GET['deger'] : null);
        $degerler = isset($govde['degerler']) && is_array($govde['degerler']) ? $govde['degerler'] : null;
        $belgeIdleri = isset($govde['belge_idleri']) && is_array($govde['belge_idleri']) ? $govde['belge_idleri'] : null;

        if ($belgeIdleri !== null) {
            $temizIdler = array_values(array_filter($belgeIdleri, 'gecerliBelgeIdMu'));
            if (count($temizIdler) === 0) yanitVer(["durum" => "basarili", "veriler" => []]);
            $yerTutucular = implode(',', array_fill(0, count($temizIdler), '?'));
            $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` WHERE id IN ($yerTutucular) LIMIT " . (int)$maks);
            $stmt->execute($temizIdler);
            $liste = [];
            while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $cozulen = satirCoz($satir);
                if ($koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($cozulen)) continue;
                $liste[] = $cozulen;
            }
            yanitVer(["durum" => "basarili", "veriler" => $liste]);
        }

        $fizikselSutunlar = tabloFizikselSutunlariAl($pdo, $koleksiyon);
        $izinliSutunlar = array_merge(['id'], $TABLO_SUTUNLARI[$koleksiyon]);
        $sqlSutun = ($alan === '__name__') ? 'id' : $alan;
        $sqlSutunKullanilabilir = in_array($sqlSutun, $izinliSutunlar, true)
            && ($sqlSutun === 'id' || $fizikselSutunlar === null || isset($fizikselSutunlar[$sqlSutun]));

        if ($sqlSutunKullanilabilir && $degerler !== null) {
            $temizDegerler = array_values(array_filter($degerler, function ($v) {
                return $v !== null && !is_bool($v) && !is_array($v);
            }));
            if (count($temizDegerler) === 0) yanitVer(["durum" => "basarili", "veriler" => []]);
            $yerTutucular = implode(',', array_fill(0, count($temizDegerler), '?'));
            $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` WHERE `$sqlSutun` IN ($yerTutucular) ORDER BY guncellenme_tarihi DESC LIMIT " . (int)$maks);
            $stmt->execute($temizDegerler);
            $liste = [];
            while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $cozulen = satirCoz($satir);
                if ($koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($cozulen)) continue;
                $liste[] = $cozulen;
            }
            yanitVer(["durum" => "basarili", "veriler" => $liste]);
        }

        if ($sqlSutunKullanilabilir && $degerler === null && !is_bool($deger) && $deger !== null) {
            $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` WHERE `$sqlSutun` = ? ORDER BY guncellenme_tarihi DESC LIMIT " . (int)$maks);
            $stmt->execute([$deger]);
            $liste = [];
            while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $cozulen = satirCoz($satir);
                if ($koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($cozulen)) continue;
                $liste[] = $cozulen;
            }
            yanitVer(["durum" => "basarili", "veriler" => $liste]);
        }

        $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` ORDER BY guncellenme_tarihi DESC");
        $stmt->execute();
        $liste = [];
        while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $belge = satirCoz($satir);
            if ($koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($belge)) continue;
            $kayitDeger = ($alan === 'id' || $alan === '__name__') ? $satir['id'] : (isset($belge[$alan]) ? $belge[$alan] : null);
            $eslesiyor = false;
            if ($degerler !== null) {
                foreach ($degerler as $aday) {
                    if (degerEslesirMi($kayitDeger, $aday)) { $eslesiyor = true; break; }
                }
            } else {
                $eslesiyor = degerEslesirMi($kayitDeger, $deger);
            }
            if ($eslesiyor) {
                $liste[] = $belge;
                if (count($liste) >= $maks) break;
            }
        }
        yanitVer(["durum" => "basarili", "veriler" => $liste]);
    }

    if ($islem === 'belge_getir') {
        if (!gecerliBelgeIdMu($belgeId)) yanitVer(["durum" => "hata", "mesaj" => "Gecersiz belge ID"], 400);
        $stmt = $pdo->prepare("SELECT * FROM `$koleksiyon` WHERE id = ? LIMIT 1");
        $stmt->execute([$belgeId]);
        $satir = $stmt->fetch(PDO::FETCH_ASSOC);
        $cozulen = $satir ? satirCoz($satir) : null;
        if ($cozulen && $koleksiyon === 'sistem_bildirimleri' && !$yetkiliSunucuMu && !bildirimMusteriyeUygunMu($cozulen)) {
            $cozulen = null;
        }
        yanitVer(["durum" => "basarili", "veri" => $cozulen]);
    }

    if ($islem === 'belge_kaydet') {
        if (!gecerliBelgeIdMu($belgeId)) yanitVer(["durum" => "hata", "mesaj" => "Gecersiz belge ID"], 400);
        $yeniVeri = isset($govde['veri']) && is_array($govde['veri'])
            ? $govde['veri']
            : ($koleksiyon === 'canli_trafik' && is_array($govde) ? $govde : []);

        $birlestir = true;
        if (isset($govde['birlestir'])) $birlestir = $govde['birlestir'] !== false;
        elseif (isset($govde['merge'])) $birlestir = $govde['merge'] !== false;

        $oncekiDurum = '';
        $oncekiKuryeId = '';
        $oncekiOdemeDurumu = '';
        $hazirlananPaylar = [];
        $mevcutSatir = null;
        $mevcutVeri = [];

        $pdo->beginTransaction();
        if ($birlestir) {
            $bul = $pdo->prepare("SELECT * FROM `$koleksiyon` WHERE id = ? FOR UPDATE");
            $bul->execute([$belgeId]);
            $mevcutSatir = $bul->fetch(PDO::FETCH_ASSOC);
            if ($mevcutSatir) {
                $mevcutVeri = satirCoz($mevcutSatir);
                $oncekiDurum = (string)($mevcutVeri['durum'] ?? '');
                $oncekiKuryeId = (string)($mevcutVeri['kurye_id'] ?? '');
                $oncekiOdemeDurumu = strtolower(trim((string)($mevcutVeri['odeme_durumu'] ?? ($mevcutVeri['odemeDurumu'] ?? ''))));
                $yeniVeri = array_merge($mevcutVeri, $yeniVeri);
            }
        }

        if ($koleksiyon === 'toplu_siparis_talepleri') {
            if (!$yetkiliSunucuMu) {
                if (!empty($mevcutSatir)) {
                    $mevcutUstlenilen = max(0, (int)($mevcutVeri['alinan_miktar'] ?? ($mevcutVeri['ustlenilen_miktar'] ?? 0)));
                    if ($mevcutUstlenilen > 0 || ($yeniVeri['durum'] ?? '') !== 'iptal') {
                        $pdo->rollBack();
                        yanitVer(["durum" => "hata", "mesaj" => "Pay alimi baslamis talep yalnizca yonetim panelinden guncellenebilir"], 403);
                    }
                    $mevcutVeri['durum'] = 'iptal';
                    $yeniVeri = $mevcutVeri;
                } else {
                    $urunAdiTemiz = trim((string)($yeniVeri['urun_adi'] ?? ''));
                    if ($urunAdiTemiz === '') {
                        $pdo->rollBack();
                        yanitVer(["durum" => "hata", "mesaj" => "Urun adi zorunludur"], 400);
                    }
                    $izinliBirimler = ['adet', 'kg', 'porsiyon'];
                    $gelenBirim = (string)($yeniVeri['olcu_birimi'] ?? '');
                    $toplamMiktar = max(0, (int)($yeniVeri['toplam_miktar'] ?? 0));
                    if (!in_array($gelenBirim, $izinliBirimler, true) || $toplamMiktar <= 0) {
                        $pdo->rollBack();
                        yanitVer(["durum" => "hata", "mesaj" => "Gecersiz olcu birimi veya miktar"], 400);
                    }
                    $yeniVeri['kalan_miktar'] = $toplamMiktar;
                    $yeniVeri['ustlenilen_miktar'] = 0;
                    $yeniVeri['alinan_miktar'] = 0;
                    $yeniVeri['durum'] = 'acik';
                    if (trim((string)($yeniVeri['odeme_durumu'] ?? '')) === '') {
                        $yeniVeri['odeme_durumu'] = 'beklemede';
                    }
                }
            } elseif (empty($mevcutSatir)) {
                $urunAdiTemiz = trim((string)($yeniVeri['urun_adi'] ?? ''));
                if ($urunAdiTemiz === '') {
                    $pdo->rollBack();
                    yanitVer(["durum" => "hata", "mesaj" => "Urun adi zorunludur"], 400);
                }
                if (!isset($yeniVeri['alinan_miktar'])) {
                    $yeniVeri['alinan_miktar'] = max(0, (int)($yeniVeri['ustlenilen_miktar'] ?? 0));
                }
                if (trim((string)($yeniVeri['odeme_durumu'] ?? '')) === '') {
                    $yeniVeri['odeme_durumu'] = 'beklemede';
                }
            }
        }

        tabloyaKaydet($pdo, $koleksiyon, $belgeId, $yeniVeri, $TABLO_SUTUNLARI);

        if ($koleksiyon === 'toplu_siparis_talepleri' && $yetkiliSunucuMu && !empty($mevcutSatir)) {
            $yeniOdemeDurumu = strtolower(trim((string)($yeniVeri['odeme_durumu'] ?? ($yeniVeri['odemeDurumu'] ?? ''))));
            $yeniOdemeOnayli = in_array($yeniOdemeDurumu, ['odendi', 'onaylandi'], true);
            $oncekiOdemeOnayli = in_array($oncekiOdemeDurumu, ['odendi', 'onaylandi'], true);

            if ($yeniOdemeOnayli && !$oncekiOdemeOnayli) {
                $payStmt = $pdo->prepare("SELECT * FROM `toplu_siparis_paylari` WHERE talep_id = ? FOR UPDATE");
                $payStmt->execute([$belgeId]);
                while ($paySatir = $payStmt->fetch(PDO::FETCH_ASSOC)) {
                    $payVeri = satirCoz($paySatir);
                    $payDurum = strtolower(trim((string)($payVeri['durum'] ?? 'ustlenildi')));
                    if (in_array($payDurum, ['ustlenildi', 'odeme_bekliyor', 'beklemede', ''], true)) {
                        $payVeri['durum'] = 'hazirlaniyor';
                        $payVeri['odeme_durumu'] = $yeniOdemeDurumu;
                        $payVeri['guncellenme_tarihi'] = date('c');
                        tabloyaKaydet($pdo, 'toplu_siparis_paylari', (string)$payVeri['id'], $payVeri, $TABLO_SUTUNLARI);
                        $hazirlananPaylar[] = [
                            'mutfak_id' => (string)($payVeri['mutfak_id'] ?? ''),
                            'mutfak_adi' => (string)($payVeri['mutfak_adi'] ?? 'Mutfak'),
                            'miktar' => (float)($payVeri['alinan_miktar'] ?? ($payVeri['ustlenilen_miktar'] ?? 0)),
                            'birim' => (string)($payVeri['olcu_birimi'] ?? ($yeniVeri['olcu_birimi'] ?? 'adet')),
                        ];
                    }
                }
            }
        }

        $pdo->commit();

        if ($koleksiyon === 'canli_trafik' && mt_rand(1, 25) === 1) {
            try {
                $pdo->query("DELETE FROM `canli_trafik` WHERE guncellenme_tarihi < (NOW() - INTERVAL 24 HOUR)");
            } catch (Exception $e) {}
        }

        arkaPlandaBildirimCalistir(["durum" => "basarili", "id" => $belgeId], function () use ($pdo, $TABLO_SUTUNLARI, $koleksiyon, $belgeId, $yeniVeri, $oncekiDurum, $oncekiKuryeId, $mevcutSatir, $hazirlananPaylar) {
            if ($koleksiyon === 'siparisler' || $koleksiyon === 'sube_siparisleri') {
                $yeniDurum = (string)($yeniVeri['durum'] ?? '');
                $yeniKuryeId = (string)($yeniVeri['kurye_id'] ?? '');
                $siparisKodu = (string)($yeniVeri['siparis_kodu'] ?? $belgeId);
                $musteriHedef = (string)($yeniVeri['musteri_id'] ?? ($yeniVeri['musteri_telefon'] ?? ''));

                if ($yeniKuryeId !== '' && $yeniKuryeId !== $oncekiKuryeId) {
                    $kStmt = $pdo->prepare("SELECT fcm_token FROM `kullanicilar` WHERE id = ? LIMIT 1");
                    $kStmt->execute([$yeniKuryeId]);
                    $kToken = (string)$kStmt->fetchColumn();
                    if ($kToken !== '') {
                        fcmBildirimGonder($kToken, "Yeni Kurye Görevi!", "#{$siparisKodu} nolu teslimat size atandı.", ["siparis_id" => $belgeId]);
                    }
                    sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                        'baslik' => 'Yeni Kurye Görevi',
                        'mesaj' => "#{$siparisKodu} nolu teslimat size atandı.",
                        'tur' => 'siparis',
                        'oncelik' => 'onemli',
                        'hedef_rol' => 'kurye',
                        'hedef_id' => $yeniKuryeId,
                        'tiklama_eylemi' => 'siparislerim',
                    ], false);
                } elseif (
                    in_array($yeniDurum, ['teslime_hazir', 'paketlendi'], true) &&
                    !in_array($oncekiDurum, ['teslime_hazir', 'paketlendi'], true) &&
                    $yeniKuryeId === ''
                ) {
                    $kuryelerStmt = $pdo->query("SELECT DISTINCT fcm_token FROM `kullanicilar` WHERE rol = 'kurye' AND fcm_token IS NOT NULL AND fcm_token != '' LIMIT 50");
                    while ($kSatir = $kuryelerStmt->fetch(PDO::FETCH_ASSOC)) {
                        fcmBildirimGonder($kSatir['fcm_token'], "Teslime Hazır Sipariş!", "#{$siparisKodu} paketi teslim alınmayı bekliyor.", ["siparis_id" => $belgeId]);
                    }
                }

                if ($yeniDurum !== '' && $yeniDurum !== $oncekiDurum) {
                    $durumEtiketleri = [
                        'hazirlaniyor' => 'hazırlanmaya başlandı',
                        'teslime_hazir' => 'teslime hazır',
                        'kuryede' => 'kuryeye teslim edildi, yola çıktı',
                        'teslim_edildi' => 'teslim edildi',
                        'iptal' => 'iptal edildi',
                    ];
                    if ($musteriHedef !== '' && isset($durumEtiketleri[$yeniDurum])) {
                        sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                            'baslik' => "Sipariş Durumu: #{$siparisKodu}",
                            'mesaj' => "#{$siparisKodu} kodlu siparişiniz {$durumEtiketleri[$yeniDurum]}.",
                            'tur' => 'siparis',
                            'oncelik' => ($yeniDurum === 'iptal' ? 'onemli' : 'normal'),
                            'hedef_rol' => 'musteri',
                            'hedef_id' => $musteriHedef,
                            'tiklama_eylemi' => 'siparislerim',
                        ], in_array($yeniDurum, ['teslime_hazir', 'kuryede', 'teslim_edildi', 'iptal'], true));
                    }
                }

                if ($yeniDurum !== '' && $yeniDurum !== $oncekiDurum && in_array($yeniDurum, ['iptal', 'kuryede', 'teslim_edildi'], true)) {
                    yoneticiBildirimFcmGonder($pdo, "Sipariş Güncellendi", "#{$siparisKodu} durumu '{$yeniDurum}' oldu.", ["siparis_id" => $belgeId]);
                }
            } elseif ($koleksiyon === 'toplu_siparis_talepleri' && empty($mevcutSatir)) {
                $kod = (string)($yeniVeri['talep_kodu'] ?? $belgeId);
                $urun = (string)($yeniVeri['urun_adi'] ?? 'Toplu Sipariş');
                $miktar = (int)($yeniVeri['toplam_miktar'] ?? 0);
                $birim = (string)($yeniVeri['olcu_birimi'] ?? 'adet');
                $mahalle = (string)($yeniVeri['teslimat_mahalle'] ?? 'Afyon');
                sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                    'baslik' => "Yeni Toplu Sipariş İhalesi (#{$kod})",
                    'mesaj' => "{$mahalle} bölgesi için {$miktar} {$birim} {$urun} talebi açıldı. Pay üstlenmek için İhale Panosunu açın.",
                    'tur' => 'toplu_ihale',
                    'oncelik' => 'onemli',
                    'hedef_rol' => 'mutfak',
                    'tiklama_eylemi' => 'toplu_siparis',
                ], true);
            } elseif ($koleksiyon === 'toplu_siparis_talepleri' && !empty($hazirlananPaylar)) {
                $kod = (string)($yeniVeri['talep_kodu'] ?? $belgeId);
                $urun = (string)($yeniVeri['urun_adi'] ?? ($yeniVeri['baslik'] ?? 'Toplu Sipariş'));
                $gonderilenMutfaklar = [];
                foreach ($hazirlananPaylar as $hp) {
                    $mId = $hp['mutfak_id'];
                    if ($mId === '' || isset($gonderilenMutfaklar[$mId])) continue;
                    $gonderilenMutfaklar[$mId] = true;
                    sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                        'baslik' => "Ödeme Onaylandı — Üretime Başlayın (#{$kod})",
                        'mesaj' => "#{$kod} ({$urun}) için {$hp['miktar']} {$hp['birim']} payınızın ödemesi onaylandı. Hazırlığa başlayabilirsiniz.",
                        'tur' => 'toplu_ihale',
                        'oncelik' => 'onemli',
                        'hedef_rol' => 'mutfak',
                        'hedef_id' => $mId,
                        'tiklama_eylemi' => 'toplu_siparis',
                    ], true);
                }
                $musteriHedef = (string)($yeniVeri['musteri_id'] ?? ($yeniVeri['musteri_telefon'] ?? ''));
                if ($musteriHedef !== '') {
                    sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                        'baslik' => "Ödemeniz Onaylandı (#{$kod})",
                        'mesaj' => "#{$kod} ({$urun}) toplu siparişinizin ödemesi onaylandı ve mutfaklar hazırlığa başladı.",
                        'tur' => 'toplu_ihale',
                        'oncelik' => 'onemli',
                        'hedef_rol' => 'musteri',
                        'hedef_id' => $musteriHedef,
                        'tiklama_eylemi' => 'toplu_siparis',
                    ], true);
                }
            } elseif ($koleksiyon === 'patron_bildirimleri' && empty($yeniVeri['okundu_mu'])) {
                $baslik = (string)($yeniVeri['baslik'] ?? 'Yeni Yönetim Bildirimi');
                $mesaj = (string)($yeniVeri['detay'] ?? ($yeniVeri['mesaj'] ?? 'Yönetim panelinde yeni bir olay kaydedildi.'));
                yoneticiBildirimFcmGonder($pdo, $baslik, $mesaj, ["bildirim_id" => $belgeId]);
            }
        });
    }

    if ($islem === 'belge_ekle') {
        $yeniVeri = isset($govde['veri']) && is_array($govde['veri']) ? $govde['veri'] : [];
        $yeniId = "b_" . str_replace('.', '', uniqid('', true));

        $pdo->beginTransaction();
        tabloyaKaydet($pdo, $koleksiyon, $yeniId, $yeniVeri, $TABLO_SUTUNLARI);
        $pdo->commit();

        arkaPlandaBildirimCalistir(["durum" => "basarili", "id" => $yeniId], function () use ($pdo, $koleksiyon, $yeniId, $yeniVeri) {
            if ($koleksiyon === 'patron_bildirimleri') {
                $baslik = (string)($yeniVeri['baslik'] ?? 'Yeni Yönetim Bildirimi');
                $mesaj = (string)($yeniVeri['detay'] ?? ($yeniVeri['mesaj'] ?? 'Yeni bir sipariş veya sistem uyarısı var.'));
                yoneticiBildirimFcmGonder($pdo, $baslik, $mesaj, ["bildirim_id" => $yeniId]);
            }
        });
    }

    if ($islem === 'belge_sil') {
        if (!gecerliBelgeIdMu($belgeId)) yanitVer(["durum" => "hata", "mesaj" => "Gecersiz belge ID"], 400);
        $sil = $pdo->prepare("DELETE FROM `$koleksiyon` WHERE id = ?");
        $sil->execute([$belgeId]);
        yanitVer(["durum" => "basarili"]);
    }

    if ($islem === 'sube_stok_dus' || $islem === 'sube_stok_iade') {
        $kalemler = isset($govde['kalemler']) && is_array($govde['kalemler']) ? $govde['kalemler'] : [];
        if (count($kalemler) === 0) yanitVer(["durum" => "basarili"]);

        $dusumMu = ($islem === 'sube_stok_dus');
        $pdo->beginTransaction();
        $bul = $pdo->prepare("SELECT * FROM `sube_stoklari` WHERE id = ? FOR UPDATE");

        foreach ($kalemler as $kalem) {
            $urunId = isset($kalem['urunId']) ? (string)$kalem['urunId'] : '';
            $adet = isset($kalem['adet']) ? max(1, (int)$kalem['adet']) : 1;
            if (!gecerliBelgeIdMu($urunId)) continue;

            $bul->execute([$urunId]);
            $satir = $bul->fetch(PDO::FETCH_ASSOC);
            if (!$satir) continue;

            $veri = satirCoz($satir);
            $mevcutStok = max(0, (int)($veri['stok_adedi'] ?? 0));
            $mevcutSatilan = max(0, (int)($veri['satilan_adet'] ?? 0));

            if ($dusumMu) {
                if ($mevcutStok < $adet) {
                    $pdo->rollBack();
                    $ad = $veri['ad'] ?? 'Şube ürünü';
                    $mesaj = $mevcutStok <= 0 ? "\"$ad\" tezgahta tükendi." : "\"$ad\" için tezgahta sadece $mevcutStok adet kaldı.";
                    yanitVer(["durum" => "hata", "mesaj" => $mesaj], 409);
                }
                $veri['stok_adedi'] = $mevcutStok - $adet;
                $veri['satilan_adet'] = $mevcutSatilan + $adet;
            } else {
                $veri['stok_adedi'] = $mevcutStok + $adet;
                $veri['satilan_adet'] = max(0, $mevcutSatilan - $adet);
            }
            tabloyaKaydet($pdo, 'sube_stoklari', $urunId, $veri, $TABLO_SUTUNLARI);
        }
        $pdo->commit();
        yanitVer(["durum" => "basarili"]);
    }

    if ($islem === 'aktif_siparisler_getir') {
        try {
            $pdo->exec("SET SESSION group_concat_max_len = 65536");
        } catch (Exception $e) {}

        if ($koleksiyon === 'patron_bildirimleri') {
            $bildirimSutunlari = tabloFizikselSutunlariAl($pdo, 'patron_bildirimleri');
            $guncellemeVarMi = ($bildirimSutunlari === null || isset($bildirimSutunlari['guncellenme_tarihi']));
            $siraSutun = $guncellemeVarMi ? 'guncellenme_tarihi' : 'id';
            $zamanIfade = $guncellemeVarMi ? "COALESCE(CAST(guncellenme_tarihi AS CHAR), '')" : "''";
            $maxZamanIfade = $guncellemeVarMi ? "COALESCE(CAST(MAX(guncellenme_tarihi) AS CHAR), '')" : "''";
            $sonZaman = isset($_GET['son_zaman']) ? (string)$_GET['son_zaman'] : (isset($govde['son_zaman']) ? (string)$govde['son_zaman'] : '');
            $kontrolStmt = $pdo->query("SELECT COUNT(*) AS adet, {$maxZamanIfade} AS son_t, MD5(COALESCE(GROUP_CONCAT(CONCAT(id, ':', {$zamanIfade}) ORDER BY id SEPARATOR '|'), '')) AS imza FROM `patron_bildirimleri`");
            $ozet = $kontrolStmt->fetch(PDO::FETCH_ASSOC);
            $imza = ($ozet['adet'] ?? 0) . '|' . ($ozet['son_t'] ?? '') . '|' . ($ozet['imza'] ?? '');
            if ($sonZaman !== '' && $imza === $sonZaman) {
                yanitVer(["durum" => "basarili", "degisiklik_var" => false, "sunucu_zamani" => $imza]);
            }
            $stmt = $pdo->prepare("SELECT * FROM `patron_bildirimleri` ORDER BY `$siraSutun` DESC LIMIT " . (int)min($maks, 150));
            $stmt->execute();
            $liste = [];
            while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
                $liste[] = satirCoz($satir);
            }
            yanitVer(["durum" => "basarili", "degisiklik_var" => true, "sunucu_zamani" => $imza, "veriler" => $liste]);
        }

        $tablo = ($koleksiyon === 'sube_siparisleri') ? 'sube_siparisleri' : 'siparisler';
        $tabloSutunlari = tabloFizikselSutunlariAl($pdo, $tablo);
        $kuryeSutunVarMi = ($tabloSutunlari === null || isset($tabloSutunlari['kurye_id']));
        $durumSutunVarMi = ($tabloSutunlari === null || isset($tabloSutunlari['durum']));
        $mutfakSutunVarMi = ($tabloSutunlari === null || isset($tabloSutunlari['mutfak_id']));
        $subeSutunVarMi = ($tabloSutunlari === null || isset($tabloSutunlari['sube_id']));
        $guncellemeSutunVarMi = ($tabloSutunlari === null || isset($tabloSutunlari['guncellenme_tarihi']));
        $siraSutun = $guncellemeSutunVarMi ? 'guncellenme_tarihi' : 'id';

        $mutfakId = isset($_GET['mutfak_id']) ? (string)$_GET['mutfak_id'] : (isset($govde['mutfak_id']) ? (string)$govde['mutfak_id'] : '');
        $subeId = isset($_GET['sube_id']) ? (string)$_GET['sube_id'] : (isset($govde['sube_id']) ? (string)$govde['sube_id'] : '');
        $kuryeId = isset($_GET['kurye_id']) ? (string)$_GET['kurye_id'] : (isset($govde['kurye_id']) ? (string)$govde['kurye_id'] : '');
        $sonZaman = isset($_GET['son_zaman']) ? (string)$_GET['son_zaman'] : (isset($govde['son_zaman']) ? (string)$govde['son_zaman'] : '');

        $kosullar = ["1=1"];
        if ($durumSutunVarMi) {
            $kosullar = ["COALESCE(`durum`, '') NOT IN ('teslim_edildi', 'iptal', 'iptal_edildi', 'reddedildi')"];
        }
        $parametreler = [];

        if ($mutfakId !== '' && $tablo === 'siparisler' && $mutfakSutunVarMi) {
            $kosullar[] = "`mutfak_id` = ?";
            $parametreler[] = $mutfakId;
        }
        if ($subeId !== '' && $tablo === 'sube_siparisleri' && $subeSutunVarMi) {
            $kosullar[] = "`sube_id` = ?";
            $parametreler[] = $subeId;
        }
        if ($kuryeId !== '') {
            if ($tablo === 'siparisler' && $kuryeSutunVarMi) {
                $durumKosul = $durumSutunVarMi ? " OR COALESCE(`durum`, '') IN ('teslime_hazir', 'paketlendi', '')" : "";
                $kosullar[] = "(`kurye_id` = ?{$durumKosul} OR COALESCE(`kurye_id`, '') IN ('', '0', 'null'))";
                $parametreler[] = $kuryeId;
            } elseif ($tablo === 'sube_siparisleri' && $durumSutunVarMi) {
                $kosullar[] = "COALESCE(`durum`, '') IN ('', 'teslime_hazir', 'paketlendi', 'kuryede', 'yolda')";
            }
        }

        $whereSql = implode(' AND ', $kosullar);
        $imzaDurumParcasi = $durumSutunVarMi ? ", ':', COALESCE(`durum`,'')" : "";
        $imzaKuryeParcasi = $kuryeSutunVarMi ? ", ':', COALESCE(`kurye_id`,'')" : "";
        $imzaZamanParcasi = $guncellemeSutunVarMi ? ", ':', COALESCE(CAST(`guncellenme_tarihi` AS CHAR),'')" : "";
        $maxZamanIfade = $guncellemeSutunVarMi ? "COALESCE(CAST(MAX(`guncellenme_tarihi`) AS CHAR), '')" : "''";
        $kontrolSql = "SELECT COUNT(*) AS adet, {$maxZamanIfade} AS son_t, MD5(COALESCE(GROUP_CONCAT(CONCAT(`id`{$imzaDurumParcasi}{$imzaKuryeParcasi}{$imzaZamanParcasi}) ORDER BY `id` SEPARATOR '|'), '')) AS imza FROM `$tablo` WHERE $whereSql";
        $kontrolStmt = $pdo->prepare($kontrolSql);
        $kontrolStmt->execute($parametreler);
        $ozet = $kontrolStmt->fetch(PDO::FETCH_ASSOC);
        $yeniImza = ($ozet['adet'] ?? 0) . '|' . ($ozet['son_t'] ?? '') . '|' . ($ozet['imza'] ?? '');

        if ($sonZaman !== '' && $yeniImza === $sonZaman) {
            yanitVer(["durum" => "basarili", "degisiklik_var" => false, "sunucu_zamani" => $yeniImza]);
        }

        $stmt = $pdo->prepare("SELECT * FROM `$tablo` WHERE $whereSql ORDER BY `$siraSutun` DESC LIMIT " . (int)$maks);
        $stmt->execute($parametreler);
        $liste = [];
        while ($satir = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $liste[] = satirCoz($satir);
        }
        yanitVer([
            "durum" => "basarili",
            "degisiklik_var" => true,
            "sunucu_zamani" => $yeniImza,
            "veriler" => $liste
        ]);
    }

    if ($islem === 'fcm_token_kaydet') {
        $hedefTablo = isset($govde['hedef_tablo']) ? (string)$govde['hedef_tablo'] : ($koleksiyon !== '' ? $koleksiyon : 'kullanicilar');
        $hedefId = isset($govde['hedef_id']) ? (string)$govde['hedef_id'] : '';
        $token = isset($govde['fcm_token']) ? trim((string)$govde['fcm_token']) : '';

        if (!in_array($hedefTablo, ['kullanicilar', 'mutfaklar', 'gel_al_subeleri'], true) || !gecerliBelgeIdMu($hedefId) || $token === '') {
            yanitVer(["durum" => "hata", "mesaj" => "Gecersiz token parametreleri"], 400);
        }

        $stmt = $pdo->prepare("UPDATE `$hedefTablo` SET `fcm_token` = ?, `guncellenme_tarihi` = CURRENT_TIMESTAMP WHERE `id` = ?");
        $stmt->execute([$token, $hedefId]);
        $etkilenen = $stmt->rowCount();

        if ($etkilenen === 0) {
            try {
                $alternatif = $pdo->prepare("UPDATE `$hedefTablo` SET `fcm_token` = ?, `guncellenme_tarihi` = CURRENT_TIMESTAMP WHERE JSON_UNQUOTE(JSON_EXTRACT(`ek_veri`, '$.kimlik')) = ? LIMIT 1");
                $alternatif->execute([$token, $hedefId]);
                $etkilenen = $alternatif->rowCount();
            } catch (Exception $e) {}
        }

        yanitVer(["durum" => "basarili", "etkilenen" => $etkilenen]);
    }

    if ($islem === 'siparis_olustur_atomik') {
        $tablo = ($koleksiyon === 'sube_siparisleri') ? 'sube_siparisleri' : 'siparisler';
        $siparisVeri = isset($govde['veri']) && is_array($govde['veri']) ? $govde['veri'] : [];
        $stokKalemleri = isset($govde['stok_kalemleri']) && is_array($govde['stok_kalemleri'])
            ? $govde['stok_kalemleri']
            : (isset($govde['kalemler']) && is_array($govde['kalemler']) ? $govde['kalemler'] : []);
        $yeniId = isset($govde['belge_id']) && gecerliBelgeIdMu((string)$govde['belge_id'])
            ? (string)$govde['belge_id']
            : "sip_" . str_replace('.', '', uniqid('', true));

        $pdo->beginTransaction();

        if ($tablo === 'sube_siparisleri' && count($stokKalemleri) > 0) {
            $bul = $pdo->prepare("SELECT * FROM `sube_stoklari` WHERE id = ? FOR UPDATE");
            foreach ($stokKalemleri as $kalem) {
                $uId = isset($kalem['urunId']) ? (string)$kalem['urunId'] : '';
                $adet = isset($kalem['adet']) ? max(1, (int)$kalem['adet']) : 1;
                if (!gecerliBelgeIdMu($uId)) continue;

                $bul->execute([$uId]);
                $satir = $bul->fetch(PDO::FETCH_ASSOC);
                if (!$satir) continue;

                $sVeri = satirCoz($satir);
                $mevcut = max(0, (int)($sVeri['stok_adedi'] ?? 0));
                if ($mevcut < $adet) {
                    $pdo->rollBack();
                    yanitVer(["durum" => "hata", "mesaj" => "\"" . ($sVeri['ad'] ?? 'Ürün') . "\" için yeterli stok kalmadı."], 409);
                }
                $sVeri['stok_adedi'] = $mevcut - $adet;
                $sVeri['satilan_adet'] = max(0, (int)($sVeri['satilan_adet'] ?? 0)) + $adet;
                tabloyaKaydet($pdo, 'sube_stoklari', $uId, $sVeri, $TABLO_SUTUNLARI);
            }
        }

        tabloyaKaydet($pdo, $tablo, $yeniId, $siparisVeri, $TABLO_SUTUNLARI);
        $pdo->commit();

        arkaPlandaBildirimCalistir(["durum" => "basarili", "id" => $yeniId], function () use ($pdo, $tablo, $yeniId, $siparisVeri) {
            $siparisKodu = (string)($siparisVeri['siparis_kodu'] ?? $yeniId);
            if ($tablo === 'siparisler' && !empty($siparisVeri['mutfak_id'])) {
                $tStmt = $pdo->prepare("SELECT fcm_token FROM `mutfaklar` WHERE id = ? LIMIT 1");
                $tStmt->execute([$siparisVeri['mutfak_id']]);
                $token = (string)$tStmt->fetchColumn();
                if ($token !== '') {
                    fcmBildirimGonder($token, "Yeni Sipariş Geldi!", "#{$siparisKodu} ev lezzeti siparişiniz bekliyor.", ["siparis_id" => $yeniId]);
                }
                if (($siparisVeri['siparis_kaynagi'] ?? '') !== 'sube') {
                    yoneticiBildirimFcmGonder($pdo, "Yeni Mutfak Siparişi!", "#{$siparisKodu} nolu yeni sipariş mutfağa iletildi.", ["siparis_id" => $yeniId]);
                }
            } elseif ($tablo === 'sube_siparisleri' && !empty($siparisVeri['sube_id'])) {
                $tStmt = $pdo->prepare("SELECT fcm_token FROM `gel_al_subeleri` WHERE id = ? LIMIT 1");
                $tStmt->execute([$siparisVeri['sube_id']]);
                $token = (string)$tStmt->fetchColumn();
                if ($token !== '') {
                    fcmBildirimGonder($token, "Yeni Şube Siparişi!", "#{$siparisKodu} nolu sipariş şubeye düştü.", ["siparis_id" => $yeniId]);
                }
                yoneticiBildirimFcmGonder($pdo, "Yeni Şube Siparişi!", "#{$siparisKodu} nolu yeni şube siparişi oluşturuldu.", ["siparis_id" => $yeniId]);
            }
        });
    }

    if ($islem === 'toplu_siparis_pay_al') {
        $talepId = isset($govde['talep_id']) ? (string)$govde['talep_id'] : '';
        $mutfakId = isset($govde['mutfak_id']) ? (string)$govde['mutfak_id'] : '';
        $mutfakAdi = isset($govde['mutfak_adi']) ? trim((string)$govde['mutfak_adi']) : '';
        $alinanMiktar = isset($govde['alinan_miktar']) ? (int)$govde['alinan_miktar'] : 0;
        $standartOnay = !empty($govde['standart_onaylandi_mi']);

        if (!gecerliBelgeIdMu($talepId) || !gecerliBelgeIdMu($mutfakId) || $alinanMiktar <= 0 || !$standartOnay) {
            yanitVer(["durum" => "hata", "mesaj" => "Gecersiz pay parametreleri veya standart gramaj onayi eksik"], 400);
        }

        $pdo->beginTransaction();

        $mStmt = $pdo->prepare("SELECT * FROM `mutfaklar` WHERE id = ? LIMIT 1");
        $mStmt->execute([$mutfakId]);
        $mutfakSatir = $mStmt->fetch(PDO::FETCH_ASSOC);
        if (!$mutfakSatir) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Mutfak kaydi bulunamadi"], 404);
        }
        $mutfakVeri = satirCoz($mutfakSatir);
        $evrakOnayli = function ($deger) {
            return $deger === true || $deger === 1 || $deger === '1' || $deger === 'true';
        };
        if (
            !$evrakOnayli($mutfakVeri['hijyen_onayli_mi'] ?? false) ||
            !(
                $evrakOnayli($mutfakVeri['esnaf_muafiyet_onayli_mi'] ?? false) ||
                $evrakOnayli($mutfakVeri['vergi_levhasi_onayli_mi'] ?? false) ||
                $evrakOnayli($mutfakVeri['vergi_muafiyet_onayli_mi'] ?? false)
            ) ||
            !$evrakOnayli($mutfakVeri['gida_kayit_onayli_mi'] ?? false)
        ) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Mutfagin yasal evrak onaylari tamamlanmadan toplu is ustlenilemez"], 403);
        }

        $tStmt = $pdo->prepare("SELECT * FROM `toplu_siparis_talepleri` WHERE id = ? FOR UPDATE");
        $tStmt->execute([$talepId]);
        $talepSatir = $tStmt->fetch(PDO::FETCH_ASSOC);
        if (!$talepSatir) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Toplu siparis talebi bulunamadi"], 404);
        }

        $talepVeri = satirCoz($talepSatir);
        $talepDurum = (string)($talepVeri['durum'] ?? 'acik');
        if (!in_array($talepDurum, ['acik', 'kismi_alindi'], true)) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Bu toplu siparis artik pay alimina acik degil"], 409);
        }

        $ayarVeri = [];
        try {
            $aStmt = $pdo->prepare("SELECT * FROM `genel_ayarlar` WHERE id = 'toplu_siparis_ayarlari' LIMIT 1");
            $aStmt->execute();
            $aSatir = $aStmt->fetch(PDO::FETCH_ASSOC);
            if ($aSatir) $ayarVeri = satirCoz($aSatir);
        } catch (Exception $e) {}

        $minPayOrani = max(1, min(100, (float)($ayarVeri['mutfakBasinaMinPayOrani'] ?? 10)));
        $maksPayOrani = max(10, min(100, (float)($ayarVeri['mutfakBasinaMaksPayOrani'] ?? 100)));
        $ayarKomisyonOrani = max(0, min(80, (float)($ayarVeri['komisyonOrani'] ?? 15)));

        $kalan = max(0, (int)($talepVeri['kalan_miktar'] ?? 0));
        if ($alinanMiktar > $kalan) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Kalan miktar yetersiz. Kalan: " . $kalan], 409);
        }

        $toplamTalepMiktar = max(1, (int)($talepVeri['toplam_miktar'] ?? $kalan));
        $minPayAdet = max(1, (int)ceil($toplamTalepMiktar * ($minPayOrani / 100)));
        if ($kalan >= $minPayAdet && $alinanMiktar < $minPayAdet) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "mesaj" => "Mutfak basina en az %{$minPayOrani} ({$minPayAdet} birim) pay alinabilir"], 400);
        }

        if ($maksPayOrani < 100) {
            $maksPayAdet = max($minPayAdet, (int)floor($toplamTalepMiktar * ($maksPayOrani / 100)));
            $oncekiStmt = $pdo->prepare("SELECT COALESCE(SUM(alinan_miktar), 0) FROM `toplu_siparis_paylari` WHERE talep_id = ? AND mutfak_id = ? AND durum != 'iptal'");
            $oncekiStmt->execute([$talepId, $mutfakId]);
            $mutfakOncekiMiktar = (int)$oncekiStmt->fetchColumn();
            if (($mutfakOncekiMiktar + $alinanMiktar) > $maksPayAdet) {
                $pdo->rollBack();
                yanitVer(["durum" => "hata", "mesaj" => "Tek mutfak bu talepten en fazla %{$maksPayOrani} ({$maksPayAdet} birim) ustlenebilir"], 400);
            }
        }

        $yeniKalan = $kalan - $alinanMiktar;
        $oncekiUstlenilen = max(0, (int)($talepVeri['alinan_miktar'] ?? ($talepVeri['ustlenilen_miktar'] ?? 0)));
        $yeniUstlenilen = $oncekiUstlenilen + $alinanMiktar;
        $yeniDurum = ($yeniKalan === 0) ? 'hedef_doldu' : 'kismi_alindi';
        $birimFiyat = (float)($talepVeri['birim_fiyat'] ?? 0);
        $toplamHakedis = round($birimFiyat * $alinanMiktar, 2);
        $komisyonOrani = max(0, min(80, (float)($talepVeri['komisyon_orani'] ?? $ayarKomisyonOrani)));
        $komisyonTutari = round($toplamHakedis * ($komisyonOrani / 100), 2);
        $netHakedis = round($toplamHakedis - $komisyonTutari, 2);

        $talepVeri['kalan_miktar'] = $yeniKalan;
        $talepVeri['ustlenilen_miktar'] = $yeniUstlenilen;
        $talepVeri['alinan_miktar'] = $yeniUstlenilen;
        $talepVeri['durum'] = $yeniDurum;
        tabloyaKaydet($pdo, 'toplu_siparis_talepleri', $talepId, $talepVeri, $TABLO_SUTUNLARI);

        $payId = "pay_" . str_replace('.', '', uniqid('', true));
        $cozulenMutfakAdi = $mutfakAdi !== '' ? $mutfakAdi : (string)($mutfakVeri['mutfak_adi'] ?? ($mutfakVeri['ad'] ?? 'Afyon Yöresel Mutfak'));
        $odemeDurumHam = strtolower(trim((string)($talepVeri['odeme_durumu'] ?? ($talepVeri['odemeDurumu'] ?? 'bekliyor'))));
        $odemeOnayliMi = in_array($odemeDurumHam, ['odendi', 'onaylandi'], true);
        $payVeri = [
            'id' => $payId,
            'talep_id' => $talepId,
            'talep_kodu' => (string)($talepVeri['talep_kodu'] ?? $talepId),
            'mutfak_id' => $mutfakId,
            'mutfak_adi' => $cozulenMutfakAdi,
            'mutfak_tipi' => (string)($mutfakVeri['tip'] ?? ($govde['mutfak_tipi'] ?? 'ev_mutfagi')),
            'mutfak_telefon' => (string)($mutfakVeri['telefon'] ?? ($mutfakVeri['iletisim_telefon'] ?? '')),
            'mutfak_ilce' => (string)($mutfakVeri['ilce'] ?? ''),
            'mutfak_mahalle' => (string)($mutfakVeri['mahalle'] ?? ''),
            'mutfak_adres' => (string)($mutfakVeri['adres'] ?? ''),
            'alinan_miktar' => $alinanMiktar,
            'ustlenilen_miktar' => $alinanMiktar,
            'birim_fiyat' => $birimFiyat,
            'toplam_hakedis' => $toplamHakedis,
            'brut_hakedis' => $toplamHakedis,
            'komisyon_orani' => $komisyonOrani,
            'komisyon_tutari' => $komisyonTutari,
            'net_hakedis' => $netHakedis,
            'olcu_birimi' => (string)($talepVeri['olcu_birimi'] ?? 'adet'),
            'standart_onaylandi_mi' => true,
            'durum' => ($yeniDurum === 'hedef_doldu' && $odemeOnayliMi) ? 'hazirlaniyor' : 'ustlenildi',
            'olusturma_tarihi' => date('c')
        ];
        tabloyaKaydet($pdo, 'toplu_siparis_paylari', $payId, $payVeri, $TABLO_SUTUNLARI);

        $pdo->commit();

        arkaPlandaBildirimCalistir([
            "durum" => "basarili",
            "pay_id" => $payId,
            "kalan_miktar" => $yeniKalan,
            "talep_durum" => $yeniDurum,
            "odeme_onayli_mi" => $odemeOnayliMi
        ], function () use ($pdo, $TABLO_SUTUNLARI, $talepVeri, $talepId, $payId, $cozulenMutfakAdi, $alinanMiktar, $yeniKalan, $yeniDurum, $odemeOnayliMi) {
            $kod = (string)($talepVeri['talep_kodu'] ?? '');
            $birim = (string)($talepVeri['olcu_birimi'] ?? 'adet');
            $urun = (string)($talepVeri['urun_adi'] ?? 'Toplu Sipariş');
            $odemeNotu = $odemeOnayliMi ? '' : ' Ödeme onayı bekleniyor (onaysız hazırlığa başlanmaz).';
            $baslik = ($yeniDurum === 'hedef_doldu')
                ? "Toplu İhale %100 Doldu!"
                : "Toplu Sipariş Payı Alındı";
            $mesaj = "{$cozulenMutfakAdi}, #{$kod} ({$urun}) için {$alinanMiktar} {$birim} üstlendi. Kalan: {$yeniKalan} {$birim}.{$odemeNotu}";
            yoneticiBildirimFcmGonder($pdo, $baslik, $mesaj, ["talep_kodu" => $kod, "talep_id" => $talepId]);

            try {
                $patronBildirimId = "pb_pay_" . $payId;
                tabloyaKaydet($pdo, 'patron_bildirimleri', $patronBildirimId, [
                    'id' => $patronBildirimId,
                    'tur' => 'toplu_ihale',
                    'baslik' => $baslik,
                    'detay' => $mesaj,
                    'ilgili_kimlik' => $talepId,
                    'hedef_sekme' => 'toplu_siparisler',
                    'okundu_mu' => false,
                    'olusturma_tarihi' => date('c')
                ], $TABLO_SUTUNLARI);
            } catch (Exception $e) {}

            $musteriHedef = (string)($talepVeri['musteri_id'] ?? ($talepVeri['musteri_telefon'] ?? ''));
            if ($musteriHedef !== '') {
                $musteriMesaj = ($yeniDurum === 'hedef_doldu')
                    ? ($odemeOnayliMi
                        ? "#{$kod} ({$urun}) toplu siparişiniz %100 üstlenildi ve üretime alındı."
                        : "Kota doldu — ödeme onayı sonrası hazırlığa başlanacaktır (#{$kod} · {$urun}).")
                    : "#{$kod} ({$urun}) talebinizin {$alinanMiktar} {$birim} bölümü {$cozulenMutfakAdi} tarafından üstlenildi. Kalan: {$yeniKalan} {$birim}.";
                sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
                    'baslik' => ($yeniDurum === 'hedef_doldu') ? "Toplu Siparişiniz Tamamlandı (#{$kod})" : "Toplu Siparişinize Yeni Pay Alındı (#{$kod})",
                    'mesaj' => $musteriMesaj,
                    'tur' => 'toplu_ihale',
                    'oncelik' => ($yeniDurum === 'hedef_doldu' ? 'onemli' : 'normal'),
                    'hedef_rol' => 'musteri',
                    'hedef_id' => $musteriHedef,
                    'tiklama_eylemi' => 'toplu_siparis',
                ], $yeniDurum === 'hedef_doldu');
            }
        });
    }

    if ($islem === 'sistem_bildirimi_yayinla') {
        if (!$yetkiliSunucuMu) {
            yanitVer(["durum" => "hata", "mesaj" => "Bildirim yayinlamak icin yetki anahtari gereklidir"], 403);
        }
        $baslik = trim((string)($govde['baslik'] ?? ''));
        $mesaj = trim((string)($govde['mesaj'] ?? ''));
        if ($baslik === '' || $mesaj === '') {
            yanitVer(["durum" => "hata", "mesaj" => "Baslik ve mesaj alanlari zorunludur"], 400);
        }
        $izinliRoller = ['tumu', 'musteri', 'mutfak', 'sube', 'kurye', 'admin'];
        $hedefRol = strtolower(trim((string)($govde['hedef_rol'] ?? 'tumu')));
        if (!in_array($hedefRol, $izinliRoller, true)) {
            yanitVer(["durum" => "hata", "mesaj" => "Gecersiz hedef_rol"], 400);
        }
        $fcmGonder = !isset($govde['fcm_gonder_mi']) || (bool)$govde['fcm_gonder_mi'];
        $yeniBildirimId = sistemBildirimiOlusturVeFcmAt($pdo, $TABLO_SUTUNLARI, [
            'id' => isset($govde['id']) ? (string)$govde['id'] : '',
            'baslik' => $baslik,
            'mesaj' => $mesaj,
            'tur' => (string)($govde['tur'] ?? 'sistem'),
            'oncelik' => (string)($govde['oncelik'] ?? 'normal'),
            'hedef_rol' => $hedefRol,
            'hedef_id' => (string)($govde['hedef_id'] ?? ''),
            'gonderen_rol' => (string)($govde['gonderen_rol'] ?? 'admin'),
            'gonderen_adi' => (string)($govde['gonderen_adi'] ?? 'Afyon Ev Lezzetleri'),
            'tiklama_eylemi' => (string)($govde['tiklama_eylemi'] ?? ''),
            'hedef_url' => (string)($govde['hedef_url'] ?? ''),
            'bitis_tarihi' => (string)($govde['bitis_tarihi'] ?? ''),
        ], $fcmGonder);
        yanitVer(["durum" => "basarili", "bildirim_id" => $yeniBildirimId]);
    }

    if ($islem === 'musteri_kayit_ol') {
        if ($koleksiyon !== 'kullanicilar') {
            yanitVer(["durum" => "hata", "mesaj" => "Gecersiz kayit tablosu"], 400);
        }

        $adSoyad = isset($govde['ad_soyad']) ? trim((string)$govde['ad_soyad']) : '';
        if ($adSoyad === '' || strlen($adSoyad) > 120) {
            yanitVer(["durum" => "hata", "sebep" => "gecersiz_bilgi", "mesaj" => "Lütfen geçerli bir ad soyad giriniz."], 400);
        }

        $hamTel = isset($govde['telefon']) ? preg_replace('/\D/', '', (string)$govde['telefon']) : '';
        if (strpos($hamTel, '90') === 0 && strlen($hamTel) >= 12) {
            $hamTel = substr($hamTel, 2);
        } elseif (strpos($hamTel, '0') === 0 && strlen($hamTel) === 11) {
            $hamTel = substr($hamTel, 1);
        }
        $onHane = substr($hamTel, -10);
        $standartTel = $onHane !== '' ? ('0' . $onHane) : '';
        if (!preg_match('/^05\d{9}$/', $standartTel)) {
            yanitVer(["durum" => "hata", "sebep" => "gecersiz_bilgi", "mesaj" => "Lütfen 11 haneli geçerli bir cep telefonu numarası giriniz (05XX XXX XX XX)."], 400);
        }

        $eposta = isset($govde['eposta']) ? strtolower(trim((string)$govde['eposta'])) : '';
        $firebaseUid = '';
        $googleIdToken = isset($govde['google_id_token']) ? trim((string)$govde['google_id_token']) : '';

        if ($googleIdToken !== '') {
            $b64UrlCoz = function ($veri) {
                $s = strtr((string)$veri, '-_', '+/');
                $d = strlen($s) % 4;
                if ($d) $s .= str_repeat('=', 4 - $d);
                return base64_decode($s);
            };
            $jwtParca = explode('.', $googleIdToken);
            if (count($jwtParca) !== 3) {
                yanitVer(["durum" => "hata", "sebep" => "gecersiz_google_oturumu", "mesaj" => "Google oturumu doğrulanamadı. Lütfen tekrar giriş yapınız."], 401);
            }
            $jwtBaslik = json_decode($b64UrlCoz($jwtParca[0]), true);
            $jwtYuk = json_decode($b64UrlCoz($jwtParca[1]), true);
            $jwtImza = $b64UrlCoz($jwtParca[2]);
            $projeId = 'afyon-ev-lezzetleri-54dfc';

            if (
                !is_array($jwtBaslik) || ($jwtBaslik['alg'] ?? '') !== 'RS256' || empty($jwtBaslik['kid']) ||
                !is_array($jwtYuk) || ($jwtYuk['aud'] ?? '') !== $projeId ||
                ($jwtYuk['iss'] ?? '') !== ('https://securetoken.google.com/' . $projeId) ||
                empty($jwtYuk['exp']) || (int)$jwtYuk['exp'] <= time() ||
                empty($jwtYuk['sub']) || empty($jwtYuk['email']) ||
                ($jwtYuk['email_verified'] ?? false) !== true
            ) {
                yanitVer(["durum" => "hata", "sebep" => "gecersiz_google_oturumu", "mesaj" => "Google oturumu geçersiz veya süresi dolmuş. Lütfen tekrar giriş yapınız."], 401);
            }

            if (function_exists('openssl_verify')) {
                $onbellekDosya = sys_get_temp_dir() . '/afy_gcerts_v1.json';
                $sertifikalar = null;
                if (file_exists($onbellekDosya) && (time() - filemtime($onbellekDosya)) < 1800) {
                    $sertifikalar = json_decode(@file_get_contents($onbellekDosya), true);
                }
                if (!is_array($sertifikalar)) {
                    $baglam = stream_context_create(['http' => ['timeout' => 5]]);
                    $hamCert = @file_get_contents('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', false, $baglam);
                    if ($hamCert !== false) {
                        $sertifikalar = json_decode($hamCert, true);
                        if (is_array($sertifikalar)) @file_put_contents($onbellekDosya, $hamCert, LOCK_EX);
                    }
                }
                $kid = (string)$jwtBaslik['kid'];
                if (!is_array($sertifikalar) || empty($sertifikalar[$kid])) {
                    yanitVer(["durum" => "hata", "sebep" => "gecersiz_google_oturumu", "mesaj" => "Google doğrulama sertifikasına ulaşılamadı. Lütfen tekrar deneyiniz."], 502);
                }
                $dogruMu = openssl_verify($jwtParca[0] . '.' . $jwtParca[1], $jwtImza, $sertifikalar[$kid], OPENSSL_ALGO_SHA256);
                if ($dogruMu !== 1) {
                    yanitVer(["durum" => "hata", "sebep" => "gecersiz_google_oturumu", "mesaj" => "Google oturum imzası doğrulanamadı."], 401);
                }
            } else {
                yanitVer(["durum" => "hata", "sebep" => "sunucu_hatasi", "mesaj" => "Sunucuda OpenSSL doğrulaması aktif değil."], 500);
            }

            $firebaseUid = (string)$jwtYuk['sub'];
            $eposta = strtolower(trim((string)$jwtYuk['email']));
        } else {
            $gelenUid = isset($govde['firebase_uid']) ? trim((string)$govde['firebase_uid']) : '';
            if ($gelenUid !== '') {
                yanitVer(["durum" => "hata", "sebep" => "gecersiz_google_oturumu", "mesaj" => "Google doğrulama belirteci eksik. Lütfen tekrar giriş yapınız."], 401);
            }
        }

        if ($eposta !== '' && (strlen($eposta) > 160 || !filter_var($eposta, FILTER_VALIDATE_EMAIL))) {
            yanitVer(["durum" => "hata", "sebep" => "gecersiz_bilgi", "mesaj" => "Geçerli bir e-posta adresi giriniz."], 400);
        }

        $hamSifre = isset($govde['sifre']) ? trim((string)$govde['sifre']) : '';
        $sifreOzet = '';
        if ($hamSifre !== '') {
            if (strlen($hamSifre) < 4 || strlen($hamSifre) > 128) {
                yanitVer(["durum" => "hata", "sebep" => "gecersiz_bilgi", "mesaj" => "Şifreniz en az 4 en fazla 128 karakter olmalıdır."], 400);
            }
            $sifreOzet = password_hash($hamSifre, PASSWORD_DEFAULT);
        } elseif ($firebaseUid === '') {
            yanitVer(["durum" => "hata", "sebep" => "gecersiz_bilgi", "mesaj" => "Kayıt için şifre veya Google doğrulaması gereklidir."], 400);
        }

        $guvenlikSoru = isset($govde['guvenlik_sorusu']) ? substr(trim((string)$govde['guvenlik_sorusu']), 0, 160) : '';
        $guvenlikCevap = isset($govde['guvenlik_cevabi']) ? substr(trim((string)$govde['guvenlik_cevabi']), 0, 120) : '';
        $guvenlikCevapOzet = $guvenlikCevap !== '' ? password_hash(strtolower($guvenlikCevap), PASSWORD_DEFAULT) : '';

        $yeniId = $standartTel . '_musteri';
        $pdo->beginTransaction();

        $kontrol = $pdo->prepare("SELECT id, rol FROM `kullanicilar` WHERE id = ? OR (`rol` = 'musteri' AND `telefon` IN (?, ?)) LIMIT 1 FOR UPDATE");
        $kontrol->execute([$yeniId, $standartTel, $onHane]);
        if ($kontrol->fetch(PDO::FETCH_ASSOC)) {
            $pdo->rollBack();
            yanitVer(["durum" => "hata", "sebep" => "telefon_kayitli", "mesaj" => "Bu telefon numarasına ait bir müşteri hesabı zaten kayıtlı."], 409);
        }

        $kayit = [
            'id' => $yeniId,
            'kimlik' => $yeniId,
            'firebase_uid' => $firebaseUid,
            'ad_soyad' => $adSoyad,
            'telefon' => $standartTel,
            'eposta' => $eposta,
            'sifre' => $sifreOzet,
            'rol' => 'musteri',
            'isletme_adi' => '',
            'arac_tipi' => '',
            'ilce' => 'Merkez',
            'guvenlik_sorusu' => $guvenlikSoru,
            'guvenlik_cevabi' => $guvenlikCevapOzet,
            'onayli_mi' => true,
            'onay_durumu' => 'onaylandi',
            'askida_mi' => false,
            'olusturma_tarihi' => date('c')
        ];

        tabloyaKaydet($pdo, 'kullanicilar', $yeniId, $kayit, $TABLO_SUTUNLARI);
        $pdo->commit();

        unset($kayit['sifre'], $kayit['guvenlik_cevabi']);
        yanitVer(["durum" => "basarili", "kullanici" => $kayit], 201);
    }

    if ($islem === 'toplu_aktar') {
        $gelenAnahtar = isset($govde['anahtar']) ? (string)$govde['anahtar'] : '';
        $gecerliAktarim = $yetkiliSunucuMu || (
            is_string($AKTARIM_ANAHTARI) &&
            $AKTARIM_ANAHTARI !== '' &&
            strpos($AKTARIM_ANAHTARI, 'BURAYA_') !== 0 &&
            $gelenAnahtar !== '' &&
            hash_equals($AKTARIM_ANAHTARI, $gelenAnahtar)
        );
        if (!$gecerliAktarim) yanitVer(["durum" => "hata", "mesaj" => "Yetkisiz aktarim istegi"], 403);
        $belgeler = isset($govde['belgeler']) && is_array($govde['belgeler']) ? $govde['belgeler'] : [];
        $kaydedilen = 0;

        $pdo->beginTransaction();
        foreach ($belgeler as $belge) {
            if (!is_array($belge) || !isset($belge['id']) || !gecerliBelgeIdMu((string)$belge['id'])) continue;
            $bId = (string)$belge['id'];
            tabloyaKaydet($pdo, $koleksiyon, $bId, $belge, $TABLO_SUTUNLARI);
            $kaydedilen++;
        }
        $pdo->commit();
        yanitVer(["durum" => "basarili", "kaydedilen" => $kaydedilen]);
    }

    yanitVer(["durum" => "hata", "mesaj" => "Bilinmeyen islem"], 400);
} catch (Throwable $e) {
    if (isset($pdo) && $pdo->inTransaction()) $pdo->rollBack();
    yanitVer(["durum" => "hata", "mesaj" => "Sunucu islem hatasi: " . $e->getMessage()], 500);
}
?>