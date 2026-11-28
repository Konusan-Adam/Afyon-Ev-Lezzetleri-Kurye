/**
 * Afyon Ev Lezzetleri — Kurye Paneli Bot (Honeypot), Hızlı Gönderim ve Deneme Sınırı (Rate Limit) Koruması
 */

export type GuvenlikIslemTipi = 'giris' | 'kayit' | 'sifre_sifirla';

export interface FormGuvenlikSonucu {
  gecerli: boolean;
  neden?: 'bot_tuzagi' | 'cok_hizli';
  mesaj?: string;
}

export interface DenemeLimitiDurumu {
  izinli: boolean;
  kalanSaniye: number;
  mesaj?: string;
}

export interface DenemeKayitSonucu {
  kilitlendi: boolean;
  kalanHak: number;
  kalanSaniye: number;
}

interface DenemeKaydi {
  denemeler: number[];
  kilitBitisZamani?: number;
}

const DEPO_ANAHTARI = 'afyon_kurye_bot_deneme_korumasi_v1';
const MAKS_DENEME = 5;
const PENCERE_SURESI_MS = 60 * 1000; // 1 dakika
const KILIT_SURESI_MS = 60 * 1000; // 60 saniye bekleme kilidi
export const VARSAYILAN_MIN_FORM_SURESI_MS = 1000; // 1 saniye altı hızlı gönderim engeli

const bellekHaritasi = new Map<string, DenemeKaydi>();

function bilesikAnahtar(islem: GuvenlikIslemTipi, anahtar: string): string {
  const temiz = String(anahtar || 'genel').trim().toLowerCase() || 'genel';
  return `${islem}:${temiz}`;
}

function depoyuOku(): Record<string, DenemeKaydi> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const ham = localStorage.getItem(DEPO_ANAHTARI);
    const parsed = ham ? JSON.parse(ham) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function depoyaYaz(harita: Record<string, DenemeKaydi>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DEPO_ANAHTARI, JSON.stringify(harita));
  } catch {
    // Depolama doluysa sessiz geç
  }
}

function kayitGetirVeTemizle(tamAnahtar: string, simdi: number): DenemeKaydi {
  const harita = depoyuOku();
  const bellek = bellekHaritasi.get(tamAnahtar);
  const depo = harita[tamAnahtar];

  const birlesikDenemeler = Array.from(
    new Set([...(bellek?.denemeler || []), ...(depo?.denemeler || [])])
  )
    .filter((t) => simdi - t < PENCERE_SURESI_MS)
    .sort((a, b) => a - b);

  const kilitBitis = Math.max(
    bellek?.kilitBitisZamani || 0,
    depo?.kilitBitisZamani || 0
  );

  return {
    denemeler: birlesikDenemeler,
    kilitBitisZamani: kilitBitis > simdi ? kilitBitis : undefined
  };
}

function kaydiSakla(tamAnahtar: string, kayit: DenemeKaydi): void {
  bellekHaritasi.set(tamAnahtar, kayit);
  const harita = depoyuOku();
  if (!kayit.kilitBitisZamani && kayit.denemeler.length === 0) {
    delete harita[tamAnahtar];
  } else {
    harita[tamAnahtar] = kayit;
  }
  depoyaYaz(harita);
}

/**
 * Görünmez Honeypot alanı ile 1 saniye altı aşırı hızlı bot gönderimlerini engeller.
 */
export function formGuvenlikKontrolEt(param: {
  tuzakDegeri: string;
  formAcilisZamaniMs: number;
  minSureMs?: number;
}): FormGuvenlikSonucu {
  if (String(param.tuzakDegeri || '').trim() !== '') {
    return {
      gecerli: false,
      neden: 'bot_tuzagi',
      mesaj: 'Güvenlik doğrulaması başarısız oldu. Lütfen sayfayı yenileyip tekrar deneyiniz.'
    };
  }

  const minSure = param.minSureMs ?? VARSAYILAN_MIN_FORM_SURESI_MS;
  const gecenSure = Date.now() - param.formAcilisZamaniMs;
  if (!Number.isFinite(gecenSure) || gecenSure < minSure) {
    return {
      gecerli: false,
      neden: 'cok_hizli',
      mesaj: 'Güvenlik kontrolü: Form çok hızlı gönderildi. Lütfen kısa bir süre bekleyip tekrar deneyiniz.'
    };
  }

  return { gecerli: true };
}

/**
 * 1 dakikada 5 hatalı/tekrarlı deneme sınırını ve aktif 60 saniyelik bekleme kilidini kontrol eder.
 */
export function denemeLimitiKontrolEt(
  islem: GuvenlikIslemTipi,
  anahtar: string
): DenemeLimitiDurumu {
  const simdi = Date.now();
  const tamAnahtar = bilesikAnahtar(islem, anahtar);
  const kayit = kayitGetirVeTemizle(tamAnahtar, simdi);

  if (kayit.kilitBitisZamani && kayit.kilitBitisZamani > simdi) {
    const kalanSaniye = Math.max(1, Math.ceil((kayit.kilitBitisZamani - simdi) / 1000));
    return {
      izinli: false,
      kalanSaniye,
      mesaj: `Çok fazla deneme yapıldı. Güvenliğiniz için lütfen ${kalanSaniye} saniye bekleyiniz.`
    };
  }

  if (kayit.denemeler.length >= MAKS_DENEME) {
    const kilitBitisZamani = simdi + KILIT_SURESI_MS;
    kaydiSakla(tamAnahtar, { denemeler: [], kilitBitisZamani });
    const kalanSaniye = Math.ceil(KILIT_SURESI_MS / 1000);
    return {
      izinli: false,
      kalanSaniye,
      mesaj: `1 dakika içinde ${MAKS_DENEME} deneme sınırına ulaşıldı. Lütfen ${kalanSaniye} saniye bekleyiniz.`
    };
  }

  return { izinli: true, kalanSaniye: 0 };
}

/**
 * Hatalı veya tekrarlı gönderim denemesini kaydeder; 5. denemede 60 saniye kilit uygular.
 */
export function denemeKaydet(
  islem: GuvenlikIslemTipi,
  anahtar: string
): DenemeKayitSonucu {
  const simdi = Date.now();
  const tamAnahtar = bilesikAnahtar(islem, anahtar);
  const kayit = kayitGetirVeTemizle(tamAnahtar, simdi);

  if (kayit.kilitBitisZamani && kayit.kilitBitisZamani > simdi) {
    const kalanSaniye = Math.max(1, Math.ceil((kayit.kilitBitisZamani - simdi) / 1000));
    return { kilitlendi: true, kalanHak: 0, kalanSaniye };
  }

  const guncelDenemeler = [...kayit.denemeler, simdi].filter(
    (t) => simdi - t < PENCERE_SURESI_MS
  );

  if (guncelDenemeler.length >= MAKS_DENEME) {
    const kilitBitisZamani = simdi + KILIT_SURESI_MS;
    kaydiSakla(tamAnahtar, { denemeler: [], kilitBitisZamani });
    return {
      kilitlendi: true,
      kalanHak: 0,
      kalanSaniye: Math.ceil(KILIT_SURESI_MS / 1000)
    };
  }

  kaydiSakla(tamAnahtar, { denemeler: guncelDenemeler });
  return {
    kilitlendi: false,
    kalanHak: Math.max(0, MAKS_DENEME - guncelDenemeler.length),
    kalanSaniye: 0
  };
}

/**
 * Başarılı işlem sonrasında ilgili deneme sayacını temizler.
 */
export function denemeLimitiniSifirla(islem: GuvenlikIslemTipi, anahtar: string): void {
  const tamAnahtar = bilesikAnahtar(islem, anahtar);
  bellekHaritasi.delete(tamAnahtar);
  const harita = depoyuOku();
  delete harita[tamAnahtar];
  depoyaYaz(harita);
}
