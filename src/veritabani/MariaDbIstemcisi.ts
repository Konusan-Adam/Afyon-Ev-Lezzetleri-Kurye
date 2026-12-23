export const MARIADB_API_TABAN_URL = 'https://api.afyonevlezzetleri.com.tr/api.php';

export const MARIADB_DEGISIM_OLAYI = 'afyon_mariadb_koleksiyon_degisti';
export const MARIADB_BAGLANTI_OLAYI = 'afyon_mariadb_baglanti_durumu';
export const CANLI_POLLING_MS = 3500;
const VARSAYILAN_POLLING_MS = 4000;
const MIN_POLLING_MS = 2000;
const MAKS_POLLING_MS = 30000;
const API_ZAMAN_ASIMI_MS = 25000;
const HATA_LOG_ARALIGI_MS = 30000;

let sonBaglantiHatasi = '';
const sonHataLogZamanlari = new Map<string, number>();

function apiHatasiLogla(anahtar: string, etiket: string, hata: unknown): void {
  const simdi = Date.now();
  const onceki = sonHataLogZamanlari.get(anahtar) || 0;
  if (simdi - onceki < HATA_LOG_ARALIGI_MS) return;
  sonHataLogZamanlari.set(anahtar, simdi);
  console.warn(`${etiket}:`, hata);
}
export function sonMariaDbBaglantiHatasiGetir(): string {
  return sonBaglantiHatasi;
}

function baglantiDurumuYayinla(basarili: boolean, hataMesaji: string = ''): void {
  sonBaglantiHatasi = basarili ? '' : hataMesaji;
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(MARIADB_BAGLANTI_OLAYI, {
        detail: { bagliMi: basarili, hataMesaji: sonBaglantiHatasi }
      })
    );
  } catch {
    // Yoksay
  }
}

export interface MariaDbIstekSecenekleri {
  /** Mutfak, Kurye, Şube ve Admin isteklerinde true (X-Api-Key gönderir); Müşteri Ana Vitrini için false (X-Api-Key göndermez). */
  yetkiliMi?: boolean;
  /** Sayfa/uygulama kapanırken veya arka plana geçerken isteğin kesilmemesi için fetch keepalive kullanır. */
  keepalive?: boolean;
  /** Arka plan konum ve nabız sinyalleri gibi periyodik isteklerde tekil ağ kopmalarının kullanıcı ekranını kırmızıya boyamaması için sessiz mod. */
  sessizMi?: boolean;
}

export interface MariaDbSorguSecenekleri extends MariaDbIstekSecenekleri {
  alan?: string;
  deger?: any;
  degerler?: any[];
  belge_idleri?: string[];
  maks?: number;
}

export interface AktifSiparisSorguSecenekleri extends MariaDbIstekSecenekleri {
  koleksiyon?: 'siparisler' | 'sube_siparisleri' | 'patron_bildirimleri';
  mutfakId?: string;
  subeId?: string;
  kuryeId?: string;
  sonZaman?: string;
  maks?: number;
}

export interface AktifSiparisSorguSonucu<T = any> {
  basarili: boolean;
  degisiklikVar: boolean;
  veriler: T[];
  sonZaman?: string;
  mesaj?: string;
}

export interface FcmTokenKayitGirdisi {
  koleksiyon: 'mutfaklar' | 'gel_al_subeleri' | 'kullanicilar';
  hedef_tablo: 'mutfaklar' | 'gel_al_subeleri' | 'kullanicilar';
  hedef_id: string;
  fcm_token: string;
}

export interface SubeStokKalemi {
  urunId: string;
  adet: number;
}

export interface SubeStokIslemSonucu {
  basarili: boolean;
  mesaj?: string;
  veri?: any;
}

function tanimsizAlanlariTemizle(deger: any): any {
  if (deger === null || deger === undefined) return deger;
  if (typeof deger !== 'object') return deger;
  if (deger instanceof Date) return deger.toISOString();
  if (typeof (deger as any).toDate === 'function') {
    try {
      return (deger as any).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if (Array.isArray(deger)) {
    return deger.map(tanimsizAlanlariTemizle).filter((v) => v !== undefined);
  }
  const sonuc: Record<string, any> = {};
  for (const anahtar of Object.keys(deger)) {
    const val = deger[anahtar];
    if (val !== undefined) {
      const temiz = tanimsizAlanlariTemizle(val);
      if (temiz !== undefined) {
        sonuc[anahtar] = temiz;
      }
    }
  }
  return sonuc;
}

function belgeNormalizeEt<T>(kayit: any, varsayilanId?: string): T {
  if (!kayit || typeof kayit !== 'object') return kayit as T;
  const id = String(kayit.id || kayit.belge_id || kayit.kimlik || varsayilanId || '').trim();
  return id ? ({ id, ...kayit } as T) : (kayit as T);
}

function degisimOlayiYayinla(koleksiyonAdi: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(MARIADB_DEGISIM_OLAYI, {
        detail: { koleksiyon: koleksiyonAdi }
      })
    );
  } catch {
    // Yoksay
  }
}

const PHP_API_GIZLI_ANAHTARI =
  (typeof import.meta !== 'undefined' &&
    ((import.meta as any).env?.VITE_PHP_API_GIZLI_ANAHTARI ||
      (import.meta as any).env?.PHP_API_GIZLI_ANAHTARI)) ||
  '5v2rJMA9-afyonevlezzetleri-5v2rJMA9';

function istekBasliklariOlustur(
  yetkiliMi: boolean,
  jsonIcerikMi: boolean = false
): Record<string, string> {
  const basliklar: Record<string, string> = {};
  if (jsonIcerikMi) {
    basliklar['Content-Type'] = 'application/json';
  }
  if (yetkiliMi && PHP_API_GIZLI_ANAHTARI) {
    basliklar['X-Api-Key'] = PHP_API_GIZLI_ANAHTARI;
  }
  return basliklar;
}

async function getIstek<T = any>(
  params: Record<string, string | number | undefined>,
  yetkiliMi: boolean = true
): Promise<T | null> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      query.set(k, String(v));
    }
  }
  const kontrolcu = new AbortController();
  let zamanAsimiOldu = false;
  const zamanlayici = setTimeout(() => {
    zamanAsimiOldu = true;
    kontrolcu.abort();
  }, API_ZAMAN_ASIMI_MS);

  try {
    const yanit = await fetch(`${MARIADB_API_TABAN_URL}?${query.toString()}`, {
      method: 'GET',
      headers: istekBasliklariOlustur(yetkiliMi, false),
      signal: kontrolcu.signal
    });
    if (!yanit.ok) {
      baglantiDurumuYayinla(false, `Sunucu yanıt vermedi (HTTP ${yanit.status}).`);
      return null;
    }
    const veri = (await yanit.json()) as T;
    if ((veri as any)?.durum === 'hata') {
      baglantiDurumuYayinla(false, String((veri as any)?.mesaj || 'Veritabanı okuma hatası oluştu.'));
    } else {
      sonHataLogZamanlari.delete(`GET:${params.islem}`);
      baglantiDurumuYayinla(true);
    }
    return veri;
  } catch (hata: any) {
    const iptalEdildi = zamanAsimiOldu || hata?.name === 'AbortError';
    if (!iptalEdildi) {
      apiHatasiLogla(`GET:${params.islem}`, `PHP API GET (${params.islem}) hatası`, hata);
      baglantiDurumuYayinla(false, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol ediniz.');
    }
    return null;
  } finally {
    clearTimeout(zamanlayici);
  }
}

async function postIstek<T = any>(
  islem: string,
  govde: Record<string, any>,
  yetkiliMi: boolean = true,
  keepalive: boolean = false,
  sessizMi: boolean = false
): Promise<T | null> {
  const kontrolcu = new AbortController();
  let zamanAsimiOldu = false;
  const zamanlayici = setTimeout(() => {
    zamanAsimiOldu = true;
    kontrolcu.abort();
  }, API_ZAMAN_ASIMI_MS);

  try {
    const yanit = await fetch(`${MARIADB_API_TABAN_URL}?islem=${encodeURIComponent(islem)}`, {
      method: 'POST',
      headers: istekBasliklariOlustur(yetkiliMi, true),
      body: JSON.stringify(tanimsizAlanlariTemizle(govde)),
      ...(keepalive ? { keepalive: true } : { signal: kontrolcu.signal })
    });
    if (!yanit.ok) {
      if (!sessizMi) {
        baglantiDurumuYayinla(false, `Sunucu isteği reddetti (HTTP ${yanit.status}).`);
      }
      return null;
    }
    const veri = (await yanit.json()) as T;
    if ((veri as any)?.durum === 'hata') {
      if (!sessizMi) {
        baglantiDurumuYayinla(false, String((veri as any)?.mesaj || 'Veritabanı yazma hatası oluştu.'));
      }
    } else {
      sonHataLogZamanlari.delete(`POST:${islem}`);
      baglantiDurumuYayinla(true);
    }
    return veri;
  } catch (hata: any) {
    const iptalEdildi = zamanAsimiOldu || hata?.name === 'AbortError';
    if (!iptalEdildi) {
      if (!sessizMi) {
        apiHatasiLogla(`POST:${islem}`, `PHP API POST (${islem}) hatası`, hata);
        baglantiDurumuYayinla(false, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol ediniz.');
      }
    }
    return null;
  } finally {
    clearTimeout(zamanlayici);
  }
}

export async function mariaDbSaglikKontrolEt(yetkiliMi: boolean = true): Promise<boolean> {
  const sonuc = await getIstek<{ durum?: string }>({ islem: 'saglik' }, yetkiliMi);
  return sonuc?.durum === 'basarili';
}

function koleksiyonYanitindanDiziCikar(sonuc: any, koleksiyonAdi?: string): any[] {
  if (!sonuc) return [];
  if (Array.isArray(sonuc)) return sonuc;
  if (sonuc.durum === 'hata' || (sonuc.status && sonuc.status !== 'success' && !Array.isArray(sonuc.data))) {
    return [];
  }
  if (Array.isArray(sonuc.veriler)) return sonuc.veriler;
  if (Array.isArray(sonuc.data)) return sonuc.data;
  if (Array.isArray(sonuc.records)) return sonuc.records;
  if (Array.isArray(sonuc.liste)) return sonuc.liste;
  if (koleksiyonAdi && Array.isArray(sonuc[koleksiyonAdi])) return sonuc[koleksiyonAdi];
  if (Array.isArray(sonuc.sistem_bildirimleri)) return sonuc.sistem_bildirimleri;
  if (Array.isArray(sonuc.bildirimler)) return sonuc.bildirimler;
  if (Array.isArray(sonuc.siparisler)) return sonuc.siparisler;
  if (Array.isArray(sonuc.sube_siparisleri)) return sonuc.sube_siparisleri;
  if (Array.isArray(sonuc.patron_bildirimleri)) return sonuc.patron_bildirimleri;

  const adayObje = sonuc.veriler || sonuc.data || (koleksiyonAdi ? sonuc[koleksiyonAdi] : null);
  if (adayObje && typeof adayObje === 'object' && !Array.isArray(adayObje)) {
    const degerler = Object.values(adayObje);
    if (degerler.length > 0 && typeof degerler[0] === 'object') {
      return degerler;
    }
  }

  if (typeof sonuc === 'object' && !sonuc.durum && !sonuc.status && !sonuc.hata) {
    const degerler = Object.values(sonuc);
    if (degerler.length > 0 && typeof degerler[0] === 'object' && (degerler[0] as any)?.id) {
      return degerler;
    }
  }

  return [];
}

export async function mariaDbKoleksiyonGetir<T = any>(
  koleksiyonAdi: string,
  maks: number = 200,
  secenekler?: MariaDbIstekSecenekleri
): Promise<T[]> {
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const sonuc = await getIstek<any>(
    {
      islem: 'koleksiyon_getir',
      koleksiyon: koleksiyonAdi,
      maks: Math.max(1, maks)
    },
    yetkiliMi
  );
  const hamDizi = koleksiyonYanitindanDiziCikar(sonuc, koleksiyonAdi);
  if (hamDizi.length === 0) {
    return [];
  }
  return hamDizi.map((v) => belgeNormalizeEt<T>(v));
}

export async function mariaDbBelgeGetir<T = any>(
  koleksiyonAdi: string,
  belgeId: string,
  secenekler?: MariaDbIstekSecenekleri
): Promise<T | null> {
  if (!belgeId) return null;
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const sonuc = await getIstek<{ durum?: string; veri?: any }>(
    {
      islem: 'belge_getir',
      koleksiyon: koleksiyonAdi,
      belge_id: belgeId
    },
    yetkiliMi
  );
  if (sonuc?.durum !== 'basarili' || !sonuc.veri) {
    return null;
  }
  return belgeNormalizeEt<T>(sonuc.veri, belgeId);
}

export async function mariaDbSorgula<T = any>(
  koleksiyonAdi: string,
  secenekler: MariaDbSorguSecenekleri
): Promise<T[]> {
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const govde: Record<string, any> = {
    koleksiyon: koleksiyonAdi,
    maks: Math.max(1, Number(secenekler.maks) || 100)
  };

  if (Array.isArray(secenekler.belge_idleri) && secenekler.belge_idleri.length > 0) {
    govde.belge_idleri = secenekler.belge_idleri;
  } else if (secenekler.alan && Array.isArray(secenekler.degerler)) {
    govde.alan = secenekler.alan;
    govde.degerler = secenekler.degerler;
  } else if (secenekler.alan && secenekler.deger !== undefined) {
    govde.alan = secenekler.alan;
    govde.deger = secenekler.deger;
  } else {
    return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, govde.maks, { yetkiliMi });
  }

  const sonuc = await postIstek<any>('sorgula', govde, yetkiliMi);
  const hamDizi = koleksiyonYanitindanDiziCikar(sonuc, koleksiyonAdi);
  if (hamDizi.length === 0) {
    return [];
  }
  return hamDizi.map((v) => belgeNormalizeEt<T>(v));
}

export async function mariaDbBelgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: Record<string, any>,
  merge: boolean = true,
  secenekler?: MariaDbIstekSecenekleri
): Promise<boolean> {
  if (!belgeId) return false;
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const keepalive = secenekler?.keepalive === true;
  const sessizMi = secenekler?.sessizMi === true;
  const temizVeri = tanimsizAlanlariTemizle({ ...veri, id: veri?.id || belgeId });
  const sonuc = await postIstek<{ durum?: string; id?: string }>(
    'belge_kaydet',
    {
      koleksiyon: koleksiyonAdi,
      belge_id: belgeId,
      veri: temizVeri,
      merge
    },
    yetkiliMi,
    keepalive,
    sessizMi
  );
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
}

export async function mariaDbBelgeEkle(
  koleksiyonAdi: string,
  veri: Record<string, any>,
  secenekler?: MariaDbIstekSecenekleri
): Promise<string | null> {
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const sessizMi = secenekler?.sessizMi === true;
  const temizVeri = tanimsizAlanlariTemizle(veri);
  const sonuc = await postIstek<{ durum?: string; id?: string }>(
    'belge_ekle',
    {
      koleksiyon: koleksiyonAdi,
      veri: temizVeri
    },
    yetkiliMi,
    false,
    sessizMi
  );
  if (sonuc?.durum === 'basarili' && sonuc.id) {
    degisimOlayiYayinla(koleksiyonAdi);
    return String(sonuc.id);
  }
  return null;
}

export async function mariaDbBelgeSil(
  koleksiyonAdi: string,
  belgeId: string,
  secenekler?: MariaDbIstekSecenekleri
): Promise<boolean> {
  if (!belgeId) return false;
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  const sonuc = await postIstek<{ durum?: string }>(
    'belge_sil',
    {
      koleksiyon: koleksiyonAdi,
      belge_id: belgeId
    },
    yetkiliMi
  );
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
}

/**
 * Stok kilitlemeli atomik sipariş oluşturma ucu (POST ?islem=siparis_olustur_atomik).
 * Müşteri Ana Vitrini üzerinden çağrıldığında yetkiliMi = false (X-Api-Key gönderilmez).
 */
export async function mariaDbSiparisOlusturAtomik(
  siparisVerisi: Record<string, any>,
  secenekler?: MariaDbIstekSecenekleri
): Promise<SubeStokIslemSonucu> {
  const yetkiliMi = secenekler?.yetkiliMi ?? false;
  const temizVeri = tanimsizAlanlariTemizle(siparisVerisi);
  const kalemler = Array.isArray(temizVeri?.elemanlar)
    ? temizVeri.elemanlar.map((k: any) => ({
        yemek_id: String(k?.yemek_id || k?.urun_id || k?.id || '').trim(),
        urun_id: String(k?.urun_id || k?.yemek_id || k?.id || '').trim(),
        adet: Math.max(1, Number(k?.adet || k?.miktar || 1)),
        birim_fiyat: Number(k?.birim_fiyat || k?.fiyat || 0),
        baslik: k?.yemek_baslik || k?.baslik || k?.ad || ''
      }))
    : [];

  const sonuc = await postIstek<{ durum?: string; mesaj?: string; id?: string; veri?: any }>(
    'siparis_olustur_atomik',
    {
      ...temizVeri,
      koleksiyon: 'siparisler',
      belge_id: temizVeri?.id,
      kalemler,
      veri: temizVeri
    },
    yetkiliMi
  );

  if (sonuc?.durum === 'basarili') {
    degisimOlayiYayinla('siparisler');
    return { basarili: true, veri: sonuc.veri || sonuc };
  }

  return {
    basarili: false,
    mesaj: sonuc?.mesaj || sonBaglantiHatasi || 'Stok kilitlemeli sipariş oluşturulamadı.',
    veri: sonuc
  };
}

/**
 * Mutfak, Şube ve Kurye kullanıcılarının FCM push token kaydı (POST ?islem=fcm_token_kaydet).
 */
export async function mariaDbFcmTokenKaydet(
  girdi: FcmTokenKayitGirdisi
): Promise<{ basarili: boolean; mesaj?: string }> {
  if (!girdi.hedef_id || !girdi.fcm_token) {
    return { basarili: false, mesaj: 'Hedef kimlik veya FCM token eksik.' };
  }
  const sonuc = await postIstek<{ durum?: string; mesaj?: string }>(
    'fcm_token_kaydet',
    {
      koleksiyon: girdi.koleksiyon,
      hedef_tablo: girdi.hedef_tablo,
      hedef_id: girdi.hedef_id,
      fcm_token: girdi.fcm_token
    },
    true
  );

  if (sonuc?.durum === 'basarili') {
    return { basarili: true, mesaj: sonuc.mesaj };
  }
  return {
    basarili: false,
    mesaj: sonuc?.mesaj || sonBaglantiHatasi || 'FCM token sunucuya kaydedilemedi.'
  };
}

function aktifSiparisKaydiKoleksiyonaUygunMu(
  kayit: any,
  istenenKoleksiyon?: 'siparisler' | 'sube_siparisleri' | 'patron_bildirimleri'
): boolean {
  if (!kayit || !istenenKoleksiyon) return true;
  const kaynak = String(kayit.kaynak_koleksiyon || kayit.koleksiyon || kayit.tablo || '')
    .trim()
    .toLowerCase();
  if (
    kaynak === 'siparisler' ||
    kaynak === 'sube_siparisleri' ||
    kaynak === 'patron_bildirimleri'
  ) {
    return kaynak === istenenKoleksiyon;
  }
  if (istenenKoleksiyon === 'patron_bildirimleri') {
    return Boolean(kayit.tur || kayit.baslik || kayit.detay || kayit.okundu_mu !== undefined);
  }
  if (istenenKoleksiyon === 'sube_siparisleri') {
    return Boolean(kayit.sube_id || kayit.sube_adi);
  }
  return !kayit.sube_id;
}

function kayitZamaniniCikar(kayitlar: any[]): string | undefined {
  let enYeni: string | undefined;
  for (const k of kayitlar) {
    const aday =
      k?.guncellenme_zamani ||
      k?.updated_at ||
      k?.son_guncelleme ||
      k?.olusturulma_tarihi ||
      k?.olusturma_tarihi;
    if (typeof aday === 'string' && aday.trim() !== '') {
      const temiz = aday.trim();
      if (!enYeni || temiz > enYeni) {
        enYeni = temiz;
      }
    }
  }
  return enYeni;
}

/**
 * Yüksek performanslı aktif sipariş sorgulama ucu (GET ?islem=aktif_siparisler_getir).
 * Tüm tabloyu çekmek yerine yalnızca aktif/değişen siparişleri (son_zaman ile) getirir.
 */
export async function mariaDbAktifSiparislerGetir<T = any>(
  secenekler: AktifSiparisSorguSecenekleri = {}
): Promise<AktifSiparisSorguSonucu<T>> {
  const yetkiliMi = secenekler.yetkiliMi !== false;
  const sonuc = await getIstek<{
    durum?: string;
    mesaj?: string;
    degisiklik_var?: boolean;
    veriler?: any[];
    siparisler?: any[];
    sube_siparisleri?: any[];
    patron_bildirimleri?: any[];
    data?: any[];
    son_zaman?: string;
    sunucu_zamani?: string;
  }>(
    {
      islem: 'aktif_siparisler_getir',
      koleksiyon: secenekler.koleksiyon,
      mutfak_id: secenekler.mutfakId,
      sube_id: secenekler.subeId,
      kurye_id: secenekler.kuryeId,
      son_zaman: secenekler.sonZaman,
      maks: Math.max(1, Number(secenekler.maks) || 80)
    },
    yetkiliMi
  );

  if (!sonuc || sonuc.durum !== 'basarili') {
    return {
      basarili: false,
      degisiklikVar: false,
      veriler: [],
      mesaj: sonuc?.mesaj || sonBaglantiHatasi || 'Aktif siparişler alınamadı.'
    };
  }

  const sunucuImleci = sonuc.sunucu_zamani || sonuc.son_zaman;
  if (sonuc.degisiklik_var === false) {
    return {
      basarili: true,
      degisiklikVar: false,
      veriler: [],
      sonZaman: sunucuImleci || secenekler.sonZaman
    };
  }

  let hamListe: any[] = [];
  if (
    secenekler.koleksiyon === 'patron_bildirimleri' &&
    Array.isArray(sonuc.patron_bildirimleri)
  ) {
    hamListe = sonuc.patron_bildirimleri;
  } else if (
    secenekler.koleksiyon === 'sube_siparisleri' &&
    Array.isArray(sonuc.sube_siparisleri)
  ) {
    hamListe = sonuc.sube_siparisleri;
  } else if (secenekler.koleksiyon === 'siparisler' && Array.isArray(sonuc.siparisler)) {
    hamListe = sonuc.siparisler;
  } else if (Array.isArray(sonuc.veriler)) {
    hamListe = sonuc.veriler.filter((v) =>
      aktifSiparisKaydiKoleksiyonaUygunMu(v, secenekler.koleksiyon)
    );
  } else if (Array.isArray(sonuc.siparisler)) {
    hamListe = sonuc.siparisler.filter((v) =>
      aktifSiparisKaydiKoleksiyonaUygunMu(v, secenekler.koleksiyon)
    );
  } else if (Array.isArray(sonuc.data)) {
    hamListe = sonuc.data.filter((v) =>
      aktifSiparisKaydiKoleksiyonaUygunMu(v, secenekler.koleksiyon)
    );
  }

  const normalizeVeriler = hamListe.map((v) => belgeNormalizeEt<T>(v));
  const sonZaman =
    sunucuImleci ||
    kayitZamaniniCikar(normalizeVeriler) ||
    secenekler.sonZaman;

  return {
    basarili: true,
    degisiklikVar: true,
    veriler: normalizeVeriler,
    sonZaman
  };
}

export async function mariaDbSubeStokDus(
  kalemler: SubeStokKalemi[]
): Promise<SubeStokIslemSonucu> {
  const temizKalemler = (kalemler || [])
    .map((k) => ({ urunId: String(k.urunId || '').trim(), adet: Number(k.adet || 0) }))
    .filter((k) => k.urunId !== '' && k.adet > 0);

  if (temizKalemler.length === 0) {
    return { basarili: false, mesaj: 'Stok düşümü için geçerli ürün kalemi bulunamadı.' };
  }

  const sonuc = await postIstek<{ durum?: string; mesaj?: string }>(
    'sube_stok_dus',
    {
      koleksiyon: 'sube_stoklari',
      kalemler: temizKalemler
    },
    true
  );

  if (sonuc?.durum === 'basarili') {
    degisimOlayiYayinla('sube_stoklari');
    return { basarili: true, veri: sonuc };
  }

  return {
    basarili: false,
    mesaj: sonuc?.mesaj || 'Şube stoğu düşürülemedi.'
  };
}

export async function mariaDbSubeStokIadeEt(
  kalemler: SubeStokKalemi[]
): Promise<SubeStokIslemSonucu> {
  const temizKalemler = (kalemler || [])
    .map((k) => ({ urunId: String(k.urunId || '').trim(), adet: Number(k.adet || 0) }))
    .filter((k) => k.urunId !== '' && k.adet > 0);

  if (temizKalemler.length === 0) {
    return { basarili: false, mesaj: 'Stok iadesi için geçerli ürün kalemi bulunamadı.' };
  }

  const sonuc = await postIstek<{ durum?: string; mesaj?: string }>(
    'sube_stok_iade',
    {
      koleksiyon: 'sube_stoklari',
      kalemler: temizKalemler
    },
    true
  );

  if (sonuc?.durum === 'basarili') {
    degisimOlayiYayinla('sube_stoklari');
    return { basarili: true, veri: sonuc };
  }

  return {
    basarili: false,
    mesaj: sonuc?.mesaj || 'Şube stoğu iade edilemedi.'
  };
}

export async function mariaDbTopluAktar(
  koleksiyonAdi: string,
  belgeler: Array<Record<string, any>>
): Promise<boolean> {
  const duzBelgeler = (belgeler || [])
    .filter((b) => b && typeof b === 'object' && b.id)
    .map((b) => tanimsizAlanlariTemizle(b));

  if (duzBelgeler.length === 0) return true;

  const sonuc = await postIstek<{ durum?: string }>(
    'toplu_aktar',
    {
      koleksiyon: koleksiyonAdi,
      belgeler: duzBelgeler
    },
    true
  );
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
}

function gorunurDurumGizliMi(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.hidden || document.visibilityState === 'hidden');
}

function pollingBaslat(
  koleksiyonAdi: string,
  cekVeUygula: () => Promise<void>,
  aralikMs: number = VARSAYILAN_POLLING_MS,
  arkaPlandaDevamEt: boolean = false
): () => void {
  let aktif = true;
  let calisiyor = false;
  let gizliykenBekleyenYenileme = false;
  let sonrakiDenemeZamani = 0;
  const guvenliAralikMs = Math.min(
    MAKS_POLLING_MS,
    Math.max(MIN_POLLING_MS, Number(aralikMs) || VARSAYILAN_POLLING_MS)
  );

  const calistir = async (zorla: boolean = false) => {
    if (!aktif || calisiyor) return;
    if (!zorla && Date.now() < sonrakiDenemeZamani) return;
    if (!arkaPlandaDevamEt && gorunurDurumGizliMi()) {
      gizliykenBekleyenYenileme = true;
      return;
    }
    gizliykenBekleyenYenileme = false;
    calisiyor = true;
    try {
      await cekVeUygula();
      if (sonBaglantiHatasi) {
        sonrakiDenemeZamani = Date.now() + Math.min(15000, guvenliAralikMs * 2);
      } else {
        sonrakiDenemeZamani = 0;
      }
    } finally {
      calisiyor = false;
    }
  };

  if (arkaPlandaDevamEt || !gorunurDurumGizliMi()) {
    calistir(true);
  } else {
    gizliykenBekleyenYenileme = true;
  }

  const zamanlayici = setInterval(() => {
    if (!arkaPlandaDevamEt && gorunurDurumGizliMi()) {
      gizliykenBekleyenYenileme = true;
      return;
    }
    calistir();
  }, guvenliAralikMs);

  const degisimDinle = (olay: Event) => {
    const detay = (olay as CustomEvent<{ koleksiyon?: string }>).detail;
    if (!detay?.koleksiyon || detay.koleksiyon === koleksiyonAdi) {
      if (!arkaPlandaDevamEt && gorunurDurumGizliMi()) {
        gizliykenBekleyenYenileme = true;
        return;
      }
      calistir(true);
    }
  };

  const gorunurlukDinle = () => {
    if (!gorunurDurumGizliMi() && (gizliykenBekleyenYenileme || aktif)) {
      calistir(true);
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(MARIADB_DEGISIM_OLAYI, degisimDinle);
  }
  if (!arkaPlandaDevamEt && typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', gorunurlukDinle);
  }

  return () => {
    aktif = false;
    clearInterval(zamanlayici);
    if (typeof window !== 'undefined') {
      window.removeEventListener(MARIADB_DEGISIM_OLAYI, degisimDinle);
    }
    if (!arkaPlandaDevamEt && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', gorunurlukDinle);
    }
  };
}

/**
 * Aktif siparişleri `islem=aktif_siparisler_getir` ve `son_zaman` parametresi ile arka planda da kesintisiz dinler.
 */
export function mariaDbAktifSiparislerDinle<T = any>(
  secenekler: AktifSiparisSorguSecenekleri,
  geriCagirim: (veriler: T[]) => void,
  aralikMs: number = CANLI_POLLING_MS,
  hataGeriCagirim?: (mesaj: string) => void
): () => void {
  const kayitHaritasi = new Map<string, any>();
  let sonZaman = secenekler.sonZaman;
  let ilkYanitAlindi = false;
  let sorguSayaci = 0;
  const hedefKoleksiyon = secenekler.koleksiyon || 'siparisler';
  const yetkiliMi = secenekler.yetkiliMi !== false;
  const maksSayisi = Math.max(1, Number(secenekler.maks) || 80);

  const yedekTamListeCek = async (): Promise<any[] | null> => {
    try {
      const ham = await mariaDbKoleksiyonGetir<any>(hedefKoleksiyon, maksSayisi, { yetkiliMi });
      if (!Array.isArray(ham)) return null;
      return ham.filter((k) => {
        if (secenekler.mutfakId && String(k?.mutfak_id || '') !== secenekler.mutfakId) {
          return false;
        }
        if (secenekler.subeId && String(k?.sube_id || '') !== secenekler.subeId) {
          return false;
        }
        return true;
      });
    } catch {
      return null;
    }
  };

  return pollingBaslat(
    hedefKoleksiyon,
    async () => {
      sorguSayaci += 1;
      // Saat/dilim kayması nedeniyle paket kaçırmamak için her 4 sorguda bir tam doğrulama yap
      const tamYenilemeTuru = ilkYanitAlindi && sorguSayaci % 4 === 0;
      const kullanilanSonZaman = tamYenilemeTuru ? undefined : sonZaman;

      const sonuc = await mariaDbAktifSiparislerGetir<T>({
        ...secenekler,
        sonZaman: kullanilanSonZaman
      });

      let islenecekVeriler: any[] | null = null;

      if (!sonuc.basarili) {
        const yedekVeriler = await yedekTamListeCek();
        if (yedekVeriler !== null) {
          islenecekVeriler = yedekVeriler;
          sonZaman = undefined;
        } else {
          if (hataGeriCagirim) {
            hataGeriCagirim(
              sonuc.mesaj || sonBaglantiHatasi || 'Aktif siparişler sunucudan yüklenemedi.'
            );
          }
          return;
        }
      } else {
        if (sonuc.sonZaman) {
          sonZaman = sonuc.sonZaman;
        }

        // degisiklik_var === false döndüğünde mevcut listeyi koru ve gereksiz UI yenilemesi yapma
        if (ilkYanitAlindi && !tamYenilemeTuru && !sonuc.degisiklikVar) {
          return;
        }

        islenecekVeriler = sonuc.veriler as any[];
      }

      if (tamYenilemeTuru && islenecekVeriler.length > 0) {
        kayitHaritasi.clear();
      }

      for (const kayit of islenecekVeriler) {
        const anahtar = String(kayit?.id || kayit?.siparis_kodu || kayit?.siparisKodu || '').trim();
        if (!anahtar) continue;
        const onceki = kayitHaritasi.get(anahtar) || {};
        kayitHaritasi.set(anahtar, { ...onceki, ...kayit });
      }

      if (ilkYanitAlindi && islenecekVeriler.length === 0) {
        return;
      }
      ilkYanitAlindi = true;

      if (hedefKoleksiyon === 'patron_bildirimleri' && kayitHaritasi.size > 100) {
        const siraliAnahtarlar = Array.from(kayitHaritasi.keys()).sort((a, b) =>
          b.localeCompare(a)
        );
        for (const eskiAnahtar of siraliAnahtarlar.slice(100)) {
          kayitHaritasi.delete(eskiAnahtar);
        }
      }

      const birlesikListe = Array.from(kayitHaritasi.values()) as T[];
      geriCagirim(birlesikListe);

      // Sipariş koleksiyonlarında kapanan siparişleri bir sonraki döngüde haritadan temizle
      if (hedefKoleksiyon !== 'patron_bildirimleri') {
        for (const [anahtar, kayit] of kayitHaritasi.entries()) {
          const durum = String(kayit?.durum || '').toLowerCase();
          const asama = String(kayit?.asama || '').toLowerCase();
          if (
            durum === 'teslim_edildi' ||
            durum === 'iptal' ||
            durum === 'iptal_edildi' ||
            durum === 'reddedildi' ||
            asama === 'teslim_edildi' ||
            asama === 'iptal' ||
            asama === 'iptal_edildi'
          ) {
            kayitHaritasi.delete(anahtar);
          }
        }
      }
    },
    aralikMs,
    true
  );
}

export function mariaDbKoleksiyonDinle<T = any>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maks: number = 200,
  aralikMs: number = VARSAYILAN_POLLING_MS,
  hataGeriCagirim?: (mesaj: string) => void,
  secenekler?: MariaDbIstekSecenekleri & { arkaPlandaDevamEt?: boolean }
): () => void {
  const yetkiliMi = secenekler?.yetkiliMi !== false;
  return pollingBaslat(
    koleksiyonAdi,
    async () => {
      const veriler = await mariaDbKoleksiyonGetir<T>(koleksiyonAdi, maks, { yetkiliMi });
      geriCagirim(veriler);
    },
    aralikMs,
    Boolean(secenekler?.arkaPlandaDevamEt)
  );
}

export function mariaDbSorguDinle<T = any>(
  koleksiyonAdi: string,
  secenekler: MariaDbSorguSecenekleri & { arkaPlandaDevamEt?: boolean },
  geriCagirim: (veriler: T[]) => void,
  aralikMs: number = VARSAYILAN_POLLING_MS
): () => void {
  return pollingBaslat(
    koleksiyonAdi,
    async () => {
      const veriler = await mariaDbSorgula<T>(koleksiyonAdi, secenekler);
      geriCagirim(veriler);
    },
    aralikMs,
    Boolean(secenekler?.arkaPlandaDevamEt)
  );
}

export function mariaDbBelgeDinle<T = any>(
  koleksiyonAdi: string,
  belgeId: string,
  geriCagirim: (veri: T | null) => void,
  aralikMs: number = VARSAYILAN_POLLING_MS,
  secenekler?: MariaDbIstekSecenekleri & { arkaPlandaDevamEt?: boolean }
): () => void {
  if (!belgeId) return () => {};
  return pollingBaslat(
    koleksiyonAdi,
    async () => {
      const veri = await mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId, secenekler);
      geriCagirim(veri);
    },
    aralikMs,
    Boolean(secenekler?.arkaPlandaDevamEt)
  );
}
