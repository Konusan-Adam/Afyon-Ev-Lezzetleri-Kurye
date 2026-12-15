export const MARIADB_API_TABAN_URL = 'https://api.afyonevlezzetleri.com.tr/api.php';

export const MARIADB_DEGISIM_OLAYI = 'afyon_mariadb_koleksiyon_degisti';
export const MARIADB_BAGLANTI_OLAYI = 'afyon_mariadb_baglanti_durumu';
export const CANLI_POLLING_MS = 2500;
const VARSAYILAN_POLLING_MS = 3000;
const MIN_POLLING_MS = 2000;
const MAKS_POLLING_MS = 30000;
const API_ZAMAN_ASIMI_MS = 12000;

let sonBaglantiHatasi = '';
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

export interface MariaDbSorguSecenekleri {
  alan?: string;
  deger?: any;
  degerler?: any[];
  belge_idleri?: string[];
  maks?: number;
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
  // Firestore serverTimestamp sentinel nesnelerini ISO zamana çevir
  if (typeof (deger as any).toDate === 'function') {
    try {
      return (deger as any).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  if ((deger as any)._methodName === 'serverTimestamp') {
    return new Date().toISOString();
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
    ((import.meta as any).env?.PHP_API_GIZLI_ANAHTARI ||
      (import.meta as any).env?.VITE_PHP_API_GIZLI_ANAHTARI)) ||
  '5v2rJMA9-afyonevlezzetleri-5v2rJMA9';

async function getIstek<T = any>(params: Record<string, string | number | undefined>): Promise<T | null> {
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v) !== '') {
      query.set(k, String(v));
    }
  }
  const kontrolcu = new AbortController();
  const zamanlayici = setTimeout(() => kontrolcu.abort(), API_ZAMAN_ASIMI_MS);

  try {
    const yanit = await fetch(`${MARIADB_API_TABAN_URL}?${query.toString()}`, {
      method: 'GET',
      headers: {
        'X-Api-Key': PHP_API_GIZLI_ANAHTARI
      },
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
      baglantiDurumuYayinla(true);
    }
    return veri;
  } catch (hata) {
    console.warn(`MariaDB GET (${params.islem}) hatası:`, hata);
    baglantiDurumuYayinla(false, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol ediniz.');
    return null;
  } finally {
    clearTimeout(zamanlayici);
  }
}

async function postIstek<T = any>(islem: string, govde: Record<string, any>): Promise<T | null> {
  const kontrolcu = new AbortController();
  const zamanlayici = setTimeout(() => kontrolcu.abort(), API_ZAMAN_ASIMI_MS);

  try {
    const yanit = await fetch(`${MARIADB_API_TABAN_URL}?islem=${encodeURIComponent(islem)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Api-Key': PHP_API_GIZLI_ANAHTARI
      },
      body: JSON.stringify(tanimsizAlanlariTemizle(govde)),
      signal: kontrolcu.signal
    });
    if (!yanit.ok) {
      baglantiDurumuYayinla(false, `Sunucu isteği reddetti (HTTP ${yanit.status}).`);
      return null;
    }
    const veri = (await yanit.json()) as T;
    if ((veri as any)?.durum === 'hata') {
      baglantiDurumuYayinla(false, String((veri as any)?.mesaj || 'Veritabanı yazma hatası oluştu.'));
    } else {
      baglantiDurumuYayinla(true);
    }
    return veri;
  } catch (hata) {
    console.warn(`MariaDB POST (${islem}) hatası:`, hata);
    baglantiDurumuYayinla(false, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol ediniz.');
    return null;
  } finally {
    clearTimeout(zamanlayici);
  }
}

export async function mariaDbSaglikKontrolEt(): Promise<boolean> {
  const sonuc = await getIstek<{ durum?: string }>({ islem: 'saglik' });
  return sonuc?.durum === 'basarili';
}

export async function mariaDbKoleksiyonGetir<T = any>(
  koleksiyonAdi: string,
  maks: number = 200
): Promise<T[]> {
  const sonuc = await getIstek<{ durum?: string; veriler?: any[] }>({
    islem: 'koleksiyon_getir',
    koleksiyon: koleksiyonAdi,
    maks: Math.max(1, maks)
  });
  if (sonuc?.durum !== 'basarili' || !Array.isArray(sonuc.veriler)) {
    return [];
  }
  return sonuc.veriler.map((v) => belgeNormalizeEt<T>(v));
}

export async function mariaDbBelgeGetir<T = any>(
  koleksiyonAdi: string,
  belgeId: string
): Promise<T | null> {
  if (!belgeId) return null;
  const sonuc = await getIstek<{ durum?: string; veri?: any }>({
    islem: 'belge_getir',
    koleksiyon: koleksiyonAdi,
    belge_id: belgeId
  });
  if (sonuc?.durum !== 'basarili' || !sonuc.veri) {
    return null;
  }
  return belgeNormalizeEt<T>(sonuc.veri, belgeId);
}

export async function mariaDbSorgula<T = any>(
  koleksiyonAdi: string,
  secenekler: MariaDbSorguSecenekleri
): Promise<T[]> {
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
    return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, govde.maks);
  }

  const sonuc = await postIstek<{ durum?: string; veriler?: any[] }>('sorgula', govde);
  if (sonuc?.durum !== 'basarili' || !Array.isArray(sonuc.veriler)) {
    return [];
  }
  return sonuc.veriler.map((v) => belgeNormalizeEt<T>(v));
}

export async function mariaDbBelgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: Record<string, any>,
  merge: boolean = true
): Promise<boolean> {
  if (!belgeId) return false;
  const temizVeri = tanimsizAlanlariTemizle({ ...veri, id: veri?.id || belgeId });
  const sonuc = await postIstek<{ durum?: string; id?: string }>('belge_kaydet', {
    koleksiyon: koleksiyonAdi,
    belge_id: belgeId,
    veri: temizVeri,
    merge
  });
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
}

export async function mariaDbBelgeEkle(
  koleksiyonAdi: string,
  veri: Record<string, any>
): Promise<string | null> {
  const temizVeri = tanimsizAlanlariTemizle(veri);
  const sonuc = await postIstek<{ durum?: string; id?: string }>('belge_ekle', {
    koleksiyon: koleksiyonAdi,
    veri: temizVeri
  });
  if (sonuc?.durum === 'basarili' && sonuc.id) {
    degisimOlayiYayinla(koleksiyonAdi);
    return String(sonuc.id);
  }
  return null;
}

export async function mariaDbBelgeSil(
  koleksiyonAdi: string,
  belgeId: string
): Promise<boolean> {
  if (!belgeId) return false;
  const sonuc = await postIstek<{ durum?: string }>('belge_sil', {
    koleksiyon: koleksiyonAdi,
    belge_id: belgeId
  });
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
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

  const sonuc = await postIstek<{ durum?: string; mesaj?: string }>('sube_stok_dus', {
    koleksiyon: 'sube_stoklari',
    kalemler: temizKalemler
  });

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

  const sonuc = await postIstek<{ durum?: string; mesaj?: string }>('sube_stok_iade', {
    koleksiyon: 'sube_stoklari',
    kalemler: temizKalemler
  });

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

  const sonuc = await postIstek<{ durum?: string }>('toplu_aktar', {
    koleksiyon: koleksiyonAdi,
    belgeler: duzBelgeler
  });
  const basarili = sonuc?.durum === 'basarili';
  if (basarili) {
    degisimOlayiYayinla(koleksiyonAdi);
  }
  return basarili;
}

function sekmeGizliMi(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.hidden || document.visibilityState === 'hidden');
}

function gorunurPollingBaslat(
  koleksiyonAdi: string,
  cekVeUygula: () => Promise<void>,
  aralikMs: number = VARSAYILAN_POLLING_MS
): () => void {
  let aktif = true;
  let calisiyor = false;
  let gizliykenBekleyenYenileme = false;
  const guvenliAralikMs = Math.min(
    MAKS_POLLING_MS,
    Math.max(MIN_POLLING_MS, Number(aralikMs) || VARSAYILAN_POLLING_MS)
  );

  const calistir = async () => {
    if (!aktif || calisiyor) return;
    if (sekmeGizliMi()) {
      gizliykenBekleyenYenileme = true;
      return;
    }
    gizliykenBekleyenYenileme = false;
    calisiyor = true;
    try {
      await cekVeUygula();
    } finally {
      calisiyor = false;
    }
  };

  if (!sekmeGizliMi()) {
    calistir();
  } else {
    gizliykenBekleyenYenileme = true;
  }

  const zamanlayici = setInterval(() => {
    if (sekmeGizliMi()) {
      gizliykenBekleyenYenileme = true;
      return;
    }
    calistir();
  }, guvenliAralikMs);

  const degisimDinle = (olay: Event) => {
    const detay = (olay as CustomEvent<{ koleksiyon?: string }>).detail;
    if (!detay?.koleksiyon || detay.koleksiyon === koleksiyonAdi) {
      if (sekmeGizliMi()) {
        gizliykenBekleyenYenileme = true;
        return;
      }
      calistir();
    }
  };

  const gorunurlukDinle = () => {
    if (!sekmeGizliMi() && (gizliykenBekleyenYenileme || aktif)) {
      calistir();
    }
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(MARIADB_DEGISIM_OLAYI, degisimDinle);
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', gorunurlukDinle);
  }

  return () => {
    aktif = false;
    clearInterval(zamanlayici);
    if (typeof window !== 'undefined') {
      window.removeEventListener(MARIADB_DEGISIM_OLAYI, degisimDinle);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', gorunurlukDinle);
    }
  };
}

export function mariaDbKoleksiyonDinle<T = any>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maks: number = 200,
  aralikMs: number = VARSAYILAN_POLLING_MS,
  hataGeriCagirim?: (mesaj: string) => void
): () => void {
  return gorunurPollingBaslat(
    koleksiyonAdi,
    async () => {
      const sonuc = await getIstek<{ durum?: string; veriler?: any[]; mesaj?: string }>({
        islem: 'koleksiyon_getir',
        koleksiyon: koleksiyonAdi,
        maks: Math.max(1, maks)
      });
      if (sonuc?.durum !== 'basarili' || !Array.isArray(sonuc.veriler)) {
        if (hataGeriCagirim) {
          hataGeriCagirim(
            sonuc?.mesaj || sonBaglantiHatasi || 'Veriler sunucudan yüklenemedi. Lütfen bağlantınızı kontrol ediniz.'
          );
        }
        return;
      }
      geriCagirim(sonuc.veriler.map((v) => belgeNormalizeEt<T>(v)));
    },
    aralikMs
  );
}

export function mariaDbSorguDinle<T = any>(
  koleksiyonAdi: string,
  secenekler: MariaDbSorguSecenekleri,
  geriCagirim: (veriler: T[]) => void,
  aralikMs: number = VARSAYILAN_POLLING_MS
): () => void {
  return gorunurPollingBaslat(
    koleksiyonAdi,
    async () => {
      const veriler = await mariaDbSorgula<T>(koleksiyonAdi, secenekler);
      geriCagirim(veriler);
    },
    aralikMs
  );
}

export function mariaDbBelgeDinle<T = any>(
  koleksiyonAdi: string,
  belgeId: string,
  geriCagirim: (veri: T | null) => void,
  aralikMs: number = VARSAYILAN_POLLING_MS
): () => void {
  if (!belgeId) return () => {};
  return gorunurPollingBaslat(
    koleksiyonAdi,
    async () => {
      const veri = await mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId);
      geriCagirim(veri);
    },
    aralikMs
  );
}
