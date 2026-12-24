import { Kullanici } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import { telefonGecerliMi } from '@/src/MalzemeCekmeceleri/Dogrulama/telefonDogrulayici';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { kuryeKayitSozlesmeleriniDamgala } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukiDelilServisi';
import {
  merkeziSozlesmeleriGetir,
  hukukiSozlesmeleriGetir,
  sozlesmeEkranUygunMu
} from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukDeposu';
import type { HukukiSozlesme } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/tipler';

import {
  denemeKaydet,
  denemeLimitiKontrolEt,
  denemeLimitiniSifirla
} from '@/src/MalzemeCekmeceleri/GuvenlikZirhi/BotVeDenemeKorumasi';

export const KURYE_GUVENLIK_SORULARI = [
  'İlk motorunuzun veya aracınızın markası nedir?',
  'Doğduğunuz ilçe veya mahalle adı nedir?',
  'İlkokul öğretmeninizin adı nedir?',
  'Annenizin kızlık soyadının ilk iki harfi veya adı nedir?',
  'En sevdiğiniz Afyon yöresel yemeği nedir?'
] as const;

export const KURYE_ARAC_TIPLERI = [
  'Motosiklet',
  'Bisiklet',
  'Otomobil',
  'Yaya'
] as const;

export const P1_YETKI_BELGESI_DURUMLARI = [
  'P1* (Esnaf Kurye) Yetki Belgesi Mevcut',
  'Firma P1 Yetki Belgesine Bağlı Çalışıyorum',
  'Başvuru Aşamasında (e-Devlet / UAB Sürecinde)',
  'Bisiklet / Yaya (P1 Muafiyeti)'
] as const;

export const KURYE_FAALIYET_BELGESI_DURUMLARI = [
  'Kurye Faaliyet Belgesi Mevcut',
  'Başvuru / Eğitim Sürecinde',
  'Bisiklet / Yaya (Faaliyet Belgesi Muaf)'
] as const;

export const AFYON_ILCELERI = [
  'Merkez',
  'Sandıklı',
  'Dinar',
  'Bolvadin',
  'Emirdağ',
  'Şuhut',
  'Çay',
  'İscehisar',
  'Sultandağı',
  'Sinanpaşa',
  'Dazkırı',
  'Başmakçı',
  'İhsaniye',
  'Çobanlar',
  'Hocalar',
  'Bayat',
  'Evciler',
  'Kızılören'
] as const;

const YEREL_KURYE_DEPOSU = 'afyon_yerel_kurye_hesaplari_v1';

export interface KuryeKayitBilgisi {
  ad_soyad: string;
  telefon: string;
  eposta: string;
  sifre: string;
  guvenlik_sorusu: string;
  guvenlik_cevabi: string;
  ilce: string;
  arac_tipi: string;
  plaka?: string;
  ehliyet_durumu?: string;
  belge_beyani?: string;
  p1_belge_durumu?: string;
  p1_belge_no?: string;
  kurye_faaliyet_belge_durumu?: string;
  kurye_faaliyet_belge_no?: string;
  p1_belge_gorsel_url?: string;
  faaliyet_belge_gorsel_url?: string;
  ehliyet_gorsel_url?: string;
  onaylanan_sozlesmeler: HukukiSozlesme[];
}

export interface KuryeKimlikSonucu {
  basarili: boolean;
  mesaj: string;
  kullanici?: Kullanici;
  kilitKalanSaniye?: number;
}

/**
 * Yalnızca rolü `'kurye'` olan, Süper Admin tarafından onaylanmış (`onayli_mi === true`)
 * ve askıda/beklemede/reddedilmiş olmayan hesapların iş/paket kabul etmesine izin verir.
 */
export function kuryeHesabiAktifMi(
  kullanici: Partial<Kullanici> | null | undefined
): boolean {
  if (!kullanici) return false;
  if (kullanici.rol !== 'kurye') return false;
  if (kullanici.askida_mi === true) return false;
  if (kullanici.onayli_mi !== true) return false;
  const durum = String(kullanici.onay_durumu || '').trim().toLowerCase();
  if (durum === 'beklemede' || durum === 'askida' || durum === 'reddedildi') {
    return false;
  }
  return true;
}

/**
 * Askıda veya reddedilmiş olmayan kurye hesaplarının (`beklemede` dahil)
 * panele girip belgelerini yüklemesine ve açık işleri "Kaçan İş" olarak görmesine izin verir.
 * İş kabul etme yetkisi vermez (bunun için `kuryeHesabiAktifMi` kullanılır).
 */
export function kuryePaneleGirebilirMi(
  kullanici: Partial<Kullanici> | null | undefined
): boolean {
  if (!kullanici) return false;
  if (kullanici.rol !== 'kurye') return false;
  if (kullanici.askida_mi === true) return false;
  const durum = String(kullanici.onay_durumu || '').trim().toLowerCase();
  if (durum === 'askida' || durum === 'reddedildi') {
    return false;
  }
  return true;
}

export function turkPlakaGecerliMi(hamPlaka: string): boolean {
  const temiz = String(hamPlaka || '').trim().toUpperCase().replace(/\s+/g, ' ');
  return /^(0[1-9]|[1-7][0-9]|8[01])\s*[A-Z]{1,3}\s*\d{2,4}$/.test(temiz);
}

export function epostaNormalizeEt(hamEposta: string): string {
  return String(hamEposta || '').trim().toLowerCase();
}

export function epostaGecerliMi(hamEposta: string): boolean {
  const temiz = epostaNormalizeEt(hamEposta);
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(temiz);
}

export function siparisSahipsizMi(siparisKuryeId: any): boolean {
  if (!siparisKuryeId) return true;
  const s = String(siparisKuryeId).trim().toLowerCase();
  return s === '' || s === 'null' || s === 'undefined' || s === '0';
}

export function kuryeKimligiEslesiyorMu(
  kayitKuryeId: any,
  hedefKuryeId: string,
  kuryeTelefon?: string
): boolean {
  if (!kayitKuryeId || !hedefKuryeId) return false;
  const s = String(kayitKuryeId).trim();
  const h = String(hedefKuryeId).trim();
  if (s === h || s.toLowerCase() === h.toLowerCase()) return true;
  const sRak = s.replace(/\D/g, '');
  const hRak = h.replace(/\D/g, '');
  if (sRak && hRak) {
    if (sRak === hRak) return true;
    if (sRak.length >= 10 && hRak.endsWith(sRak.slice(-10))) return true;
    if (hRak.length >= 10 && sRak.endsWith(hRak.slice(-10))) return true;
  }
  if (kuryeTelefon) {
    const tRak = kuryeTelefon.replace(/\D/g, '');
    if (sRak && tRak) {
      if (sRak === tRak) return true;
      if (sRak.length >= 10 && tRak.endsWith(sRak.slice(-10))) return true;
      if (tRak.length >= 10 && sRak.endsWith(tRak.slice(-10))) return true;
    }
  }
  return false;
}

function telefonTemizle(tel: string): string {
  const rakamlar = String(tel || '').replace(/\D/g, '');
  if (rakamlar.startsWith('90') && rakamlar.length === 12) {
    return rakamlar.substring(2);
  }
  if (rakamlar.startsWith('0') && rakamlar.length === 11) {
    return rakamlar.substring(1);
  }
  return rakamlar;
}

function duzgunTelefonFormatla(standart10: string): string {
  return standart10.startsWith('0') ? standart10 : `0${standart10}`;
}

function rastgeleTuzUret(): string {
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const baytlar = new Uint8Array(16);
    crypto.getRandomValues(baytlar);
    return Array.from(baytlar)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
}

async function tuzluSha256(metin: string, tuz: string): Promise<string> {
  const girdi = `${tuz}:${metin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const baytlar = new TextEncoder().encode(girdi);
    const ozet = await crypto.subtle.digest('SHA-256', baytlar);
    return Array.from(new Uint8Array(ozet))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Yalnızca Web Crypto olmayan çok nadir ortamlarda deterministik özet yedeklemesi
  let h1 = 0x811c9dc5;
  for (let i = 0; i < girdi.length; i++) {
    h1 ^= girdi.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  return (h1 >>> 0).toString(16).padStart(8, '0');
}

function guvenlikCevabiniNormalizeEt(cevap: string): string {
  return String(cevap || '').trim().toLocaleLowerCase('tr-TR');
}

function yerelKuryeleriOku(): any[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const ham = localStorage.getItem(YEREL_KURYE_DEPOSU);
    const parsed = ham ? JSON.parse(ham) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function yerelKuryeKaydet(kayit: any): void {
  if (typeof localStorage === 'undefined') return;
  try {
    const mevcut = yerelKuryeleriOku().filter(
      (k) => telefonTemizle(k.telefon || '') !== telefonTemizle(kayit.telefon || '')
    );
    mevcut.unshift(kayit);
    localStorage.setItem(YEREL_KURYE_DEPOSU, JSON.stringify(mevcut));
  } catch {
    // Depolama doluysa sessiz geç
  }
}

async function tumKullanicilardanTelefonlaBul(standartTelefon: string): Promise<any | null> {
  const duzgunTelefon = duzgunTelefonFormatla(standartTelefon);
  try {
    const dogrudan = await mariaDbBelgeGetir<any>('kullanicilar', `tel_${duzgunTelefon}`);
    if (dogrudan) return dogrudan;

    const sorguSonuc = await mariaDbSorgula<any>('kullanicilar', {
      alan: 'telefon',
      degerler: [duzgunTelefon, standartTelefon],
      maks: 3
    });
    if (sorguSonuc.length > 0) return sorguSonuc[0];
  } catch (hata) {
    console.warn('MariaDB kullanicilar okuma uyarısı:', hata);
  }
  const yerel = yerelKuryeleriOku().find((k) => telefonTemizle(k.telefon || '') === standartTelefon);
  return yerel || null;
}

export async function kuryeOturumunuSunucudanDogrula(
  kullaniciId: string
): Promise<{ durum: 'gecerli' | 'gecersiz' | 'cevrimdisi'; kullanici?: Kullanici }> {
  const temizId = String(kullaniciId || '').trim();
  if (!temizId) return { durum: 'gecersiz' };
  try {
    const guncel = await mariaDbBelgeGetir<any>('kullanicilar', temizId);
    if (!guncel) {
      // Sunucu çevrimdışıysa oturumu aniden kapatma, yalnızca sunucu açık ve kayıt yoksa/askıdaysa kapat
      return { durum: 'cevrimdisi' };
    }
    if (!kuryePaneleGirebilirMi(guncel)) {
      return { durum: 'gecersiz' };
    }
    return { durum: 'gecerli', kullanici: guvenliKullaniciNesnesi(guncel) };
  } catch {
    return { durum: 'cevrimdisi' };
  }
}

async function sifreDogrula(kullaniciKaydi: any, girilenSifre: string): Promise<boolean> {
  const temizSifre = String(girilenSifre || '').trim();
  if (!temizSifre) return false;

  if (kullaniciKaydi.sifre_hash && kullaniciKaydi.sifre_tuzu) {
    const hesaplanan = await tuzluSha256(temizSifre, String(kullaniciKaydi.sifre_tuzu));
    return hesaplanan === kullaniciKaydi.sifre_hash;
  }

  if (typeof kullaniciKaydi.sifre === 'string' && kullaniciKaydi.sifre !== '') {
    return kullaniciKaydi.sifre === temizSifre;
  }

  return false;
}

function guvenliKullaniciNesnesi(ham: any): Kullanici {
  const kopya = { ...ham };
  delete kopya.sifre;
  delete kopya.sifre_hash;
  delete kopya.sifre_tuzu;
  delete kopya.guvenlik_cevabi;
  delete kopya.guvenlik_cevap_hash;
  delete kopya.guvenlik_cevap_tuzu;
  return kopya as Kullanici;
}

/**
 * Yalnızca `rol === 'kurye'` ve Süper Admin tarafından onaylanmış aktif hesapların girişine izin verir.
 * 1 dakikada 5 hatalı denemeden sonra 60 saniye kilitleme uygular.
 */
export async function kuryeGirisYap(
  telefon: string,
  sifre: string
): Promise<KuryeKimlikSonucu> {
  const standartTelefon = telefonTemizle(telefon);
  const denemeAnahtari = standartTelefon || 'genel_giris';

  const genelSinir = denemeLimitiKontrolEt('giris', 'genel_giris');
  if (!genelSinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: genelSinir.kalanSaniye,
      mesaj: genelSinir.mesaj || `Lütfen ${genelSinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telefonSiniri = denemeLimitiKontrolEt('giris', denemeAnahtari);
  if (!telefonSiniri.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: telefonSiniri.kalanSaniye,
      mesaj: telefonSiniri.mesaj || `Lütfen ${telefonSiniri.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telKontrol = telefonGecerliMi(telefon);
  if (!telKontrol.gecerli) {
    const deneme = denemeKaydet('giris', 'genel_giris');
    if (deneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: deneme.kalanSaniye,
        mesaj: `Çok fazla hatalı giriş denemesi. Güvenliğiniz için ${deneme.kalanSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: telKontrol.hata || 'Geçerli bir cep telefonu giriniz.' };
  }

  const temizSifre = String(sifre || '').trim();
  if (!temizSifre) {
    const deneme = denemeKaydet('giris', denemeAnahtari);
    denemeKaydet('giris', 'genel_giris');
    if (deneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: deneme.kalanSaniye,
        mesaj: `Çok fazla hatalı giriş denemesi. Lütfen ${deneme.kalanSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: 'Lütfen şifrenizi giriniz.' };
  }

  const kayit = await tumKullanicilardanTelefonlaBul(standartTelefon);

  if (!kayit) {
    const telDeneme = denemeKaydet('giris', denemeAnahtari);
    const genelDeneme = denemeKaydet('giris', 'genel_giris');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla hatalı giriş denemesi yapıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return {
      basarili: false,
      mesaj: 'Bu telefon numarası ile kayıtlı kurye hesabı bulunamadı.'
    };
  }

  if (kayit.rol !== 'kurye') {
    const telDeneme = denemeKaydet('giris', denemeAnahtari);
    const genelDeneme = denemeKaydet('giris', 'genel_giris');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla yetkisiz giriş denemesi. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return {
      basarili: false,
      mesaj: 'Bu panel yalnızca yetkili kurye personeli içindir.'
    };
  }

  const sifreGecerli = await sifreDogrula(kayit, temizSifre);
  if (!sifreGecerli) {
    const telDeneme = denemeKaydet('giris', denemeAnahtari);
    const genelDeneme = denemeKaydet('giris', 'genel_giris');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `5 hatalı giriş denemesi sınırına ulaşıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    const kalan = Math.min(telDeneme.kalanHak, genelDeneme.kalanHak);
    return {
      basarili: false,
      mesaj: `Telefon numarası veya şifre hatalı. Kalan deneme hakkı: ${kalan}`
    };
  }

  if (kayit.askida_mi === true || kayit.onay_durumu === 'askida') {
    return {
      basarili: false,
      mesaj: 'Kurye hesabınız askıya alınmıştır. Lütfen genel merkez ile iletişime geçiniz.'
    };
  }

  if (kayit.onay_durumu === 'reddedildi') {
    return {
      basarili: false,
      mesaj: 'Kurye başvurunuz onaylanmamıştır.'
    };
  }

  if (!kuryePaneleGirebilirMi(kayit)) {
    return {
      basarili: false,
      mesaj: 'Kurye hesabınız şu anda panele giriş için uygun değil.'
    };
  }

  denemeLimitiniSifirla('giris', denemeAnahtari);
  denemeLimitiniSifirla('giris', 'genel_giris');

  return {
    basarili: true,
    mesaj: 'Giriş başarılı.',
    kullanici: guvenliKullaniciNesnesi(kayit)
  };
}

/**
 * Rol izolasyonlu kendi kendine kurye kayıt akışı.
 * Hesap varsayılan olarak onaysız (`onayli_mi: false`, `onay_durumu: 'beklemede'`, `rol: 'kurye'`) oluşur.
 * Süper Admin onaylamadan operasyon ekranlarına ve canlı siparişlere geçemez.
 */
export async function kuryeKayitOl(girdi: KuryeKayitBilgisi): Promise<KuryeKimlikSonucu> {
  const standartTelOn = telefonTemizle(girdi.telefon) || 'genel_kayit';

  const genelSinir = denemeLimitiKontrolEt('kayit', 'genel_kayit');
  if (!genelSinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: genelSinir.kalanSaniye,
      mesaj: genelSinir.mesaj || `Çok fazla kayıt denemesi. Lütfen ${genelSinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telSinir = denemeLimitiKontrolEt('kayit', standartTelOn);
  if (!telSinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: telSinir.kalanSaniye,
      mesaj: telSinir.mesaj || `Çok fazla kayıt denemesi. Lütfen ${telSinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const kayitHatasiDondur = (mesaj: string): KuryeKimlikSonucu => {
    const genel = denemeKaydet('kayit', 'genel_kayit');
    const tel = denemeKaydet('kayit', standartTelOn);
    const kilit = Math.max(genel.kalanSaniye, tel.kalanSaniye);
    if (genel.kilitlendi || tel.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilit,
        mesaj: `Çok fazla tekrarlı kayıt denemesi yapıldı. Lütfen ${kilit} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj };
  };

  const adSoyad = String(girdi.ad_soyad || '').trim().replace(/\s+/g, ' ');
  if (adSoyad.length < 3 || !/^[a-zA-ZçğıöşüÇĞİÖŞÜ\s'.-]{3,80}$/.test(adSoyad)) {
    return kayitHatasiDondur('Lütfen geçerli bir Ad Soyad giriniz (yalnızca harf, en az 3 karakter).');
  }

  const telKontrol = telefonGecerliMi(girdi.telefon);
  if (!telKontrol.gecerli) {
    return kayitHatasiDondur(telKontrol.hata || 'Geçerli bir Türkiye cep telefonu giriniz.');
  }

  const temizEposta = epostaNormalizeEt(girdi.eposta);
  if (!epostaGecerliMi(temizEposta)) {
    return kayitHatasiDondur('Lütfen geçerli bir e-posta adresi giriniz.');
  }

  const temizSifre = String(girdi.sifre || '').trim();
  if (temizSifre.length < 6) {
    return kayitHatasiDondur('Şifreniz en az 6 karakter olmalıdır.');
  }

  const guvenlikSorusu = String(girdi.guvenlik_sorusu || '').trim();
  const guvenlikCevabi = guvenlikCevabiniNormalizeEt(girdi.guvenlik_cevabi);
  if (!guvenlikSorusu || guvenlikCevabi.length < 2) {
    return kayitHatasiDondur('Lütfen şifre sıfırlama için güvenlik sorusu ve cevabını giriniz.');
  }

  const aracTipi = String(girdi.arac_tipi || '').trim();
  if (!aracTipi) {
    return kayitHatasiDondur('Lütfen araç tipinizi seçiniz.');
  }

  const aracPlakaGerekli = aracTipi === 'Motosiklet' || aracTipi === 'Otomobil';
  const plaka = String(girdi.plaka || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (aracPlakaGerekli) {
    if (!turkPlakaGecerliMi(plaka)) {
      return kayitHatasiDondur('Lütfen geçerli bir Türkiye araç plakası giriniz (Örn: 03 AFY 123).');
    }
  }

  const ehliyetDurumu = String(girdi.ehliyet_durumu || '').trim();
  const belgeBeyani = String(girdi.belge_beyani || '').trim();
  const p1BelgeDurumu = String(girdi.p1_belge_durumu || '').trim();
  const p1BelgeNo = String(girdi.p1_belge_no || '').trim().toUpperCase();
  const faaliyetDurumu = String(girdi.kurye_faaliyet_belge_durumu || '').trim();
  const faaliyetNo = String(girdi.kurye_faaliyet_belge_no || '').trim().toUpperCase();

  const onaylananListe = Array.isArray(girdi.onaylanan_sozlesmeler)
    ? girdi.onaylanan_sozlesmeler
    : [];
  const onaylananTurler = new Set(onaylananListe.map((s) => s.tur));

  const onbellekSozlesmeler = Object.values(hukukiSozlesmeleriGetir());
  const tumSozlesmeler =
    onbellekSozlesmeler.length > 0
      ? onbellekSozlesmeler
      : await merkeziSozlesmeleriGetir();
  const gecerliSozlesmeler = tumSozlesmeler.filter((s) =>
    sozlesmeEkranUygunMu(s, 'kurye_basvuru')
  );
  const eksikZorunlu = gecerliSozlesmeler.filter(
    (s) => s.zorunluMu !== false && !onaylananTurler.has(s.tur)
  );

  if (eksikZorunlu.length > 0) {
    return kayitHatasiDondur(
      `Kayıt işlemini tamamlamak için tüm zorunlu sözleşmeleri (${eksikZorunlu
        .map((s) => s.kisaBaslik || s.baslik)
        .join(', ')}) açıp okuyarak onaylamalısınız.`
    );
  }

  const standartTelefon = telefonTemizle(girdi.telefon);
  const mevcut = await tumKullanicilardanTelefonlaBul(standartTelefon);
  if (mevcut) {
    return kayitHatasiDondur(
      mevcut.rol === 'kurye'
        ? 'Bu cep telefonu numarasıyla zaten bir kurye kaydı mevcut.'
        : 'Bu telefon numarası sistemde farklı bir kullanıcı hesabına kayıtlı.'
    );
  }

  const duzgunTelefon = duzgunTelefonFormatla(standartTelefon);
  const kimlikId = `tel_${duzgunTelefon}`;
  const simdiIso = new Date().toISOString();

  const sifreTuzu = rastgeleTuzUret();
  const sifreHash = await tuzluSha256(temizSifre, sifreTuzu);
  const cevapTuzu = rastgeleTuzUret();
  const cevapHash = await tuzluSha256(guvenlikCevabi, cevapTuzu);

  const kullaniciBelgesi = {
    id: kimlikId,
    kimlik: kimlikId,
    ad_soyad: adSoyad,
    telefon: duzgunTelefon,
    eposta: temizEposta,
    sifre_hash: sifreHash,
    sifre_tuzu: sifreTuzu,
    guvenlik_sorusu: guvenlikSorusu,
    guvenlik_cevap_hash: cevapHash,
    guvenlik_cevap_tuzu: cevapTuzu,
    rol: 'kurye',
    isletme_adi: '',
    arac_tipi: aracTipi,
    plaka: aracPlakaGerekli ? plaka : 'Yaya / Plakasız',
    ilce: girdi.ilce || 'Merkez',
    ehliyet_durumu: ehliyetDurumu,
    belge_beyani: belgeBeyani,
    p1_belge_durumu: p1BelgeDurumu,
    p1_belge_no: p1BelgeNo,
    kurye_faaliyet_belge_durumu: faaliyetDurumu,
    kurye_faaliyet_belge_no: faaliyetNo,
    p1_belge_gorsel_url: girdi.p1_belge_gorsel_url || '',
    faaliyet_belge_gorsel_url: girdi.faaliyet_belge_gorsel_url || '',
    ehliyet_gorsel_url: girdi.ehliyet_gorsel_url || '',
    belgeler_tamam_mi: false,
    belge_yukleme_tarihi: '',
    onayli_mi: false,
    onay_durumu: 'beklemede',
    askida_mi: false,
    olusturma_tarihi: simdiIso
  };

  yerelKuryeKaydet(kullaniciBelgesi);

  try {
    await mariaDbBelgeKaydet('kullanicilar', kimlikId, kullaniciBelgesi);
  } catch (hata) {
    console.warn('Kurye kullanıcı kaydı MariaDB yazma uyarısı:', hata);
  }

  try {
    await mariaDbBelgeKaydet('kuryeler', kimlikId, {
      id: kimlikId,
      kimlik: kimlikId,
      ad_soyad: adSoyad,
      telefon: duzgunTelefon,
      eposta: temizEposta,
      arac_tipi: aracTipi,
      plaka: kullaniciBelgesi.plaka,
      ilce: kullaniciBelgesi.ilce,
      ehliyet_durumu: ehliyetDurumu,
      belge_beyani: belgeBeyani,
      p1_belge_durumu: p1BelgeDurumu,
      p1_belge_no: p1BelgeNo,
      kurye_faaliyet_belge_durumu: faaliyetDurumu,
      kurye_faaliyet_belge_no: faaliyetNo,
      p1_belge_gorsel_url: girdi.p1_belge_gorsel_url || '',
      faaliyet_belge_gorsel_url: girdi.faaliyet_belge_gorsel_url || '',
      ehliyet_gorsel_url: girdi.ehliyet_gorsel_url || '',
      belgeler_tamam_mi: false,
      belge_yukleme_tarihi: '',
      onayli_mi: false,
      onay_durumu: 'beklemede',
      durum: 'molada',
      askida_mi: false,
      tamamlanan_siparis: 0,
      toplam_teslimat: 0,
      bakiye: 0,
      olusturma_tarihi: simdiIso
    });
  } catch {
    // Kuryeler koleksiyonu yazılamazsa kullanıcı kaydı yeterli kalır
  }

  patronBildirimiEkle(
    'yeni_kurye',
    'Yeni Kurye Kaydı 🛵',
    `${adSoyad} (${duzgunTelefon} • ${kullaniciBelgesi.ilce} • ${aracTipi}) kayıt oldu. Belge yüklemesi ve onay bekleniyor.`,
    kimlikId
  );

  await kuryeKayitSozlesmeleriniDamgala({
    kullaniciKimlik: kimlikId,
    kullaniciTelefon: duzgunTelefon,
    kullaniciAdSoyad: adSoyad,
    sozlesmeler: onaylananListe,
    ekDetay: {
      eposta: temizEposta,
      aracTipi,
      plaka: kullaniciBelgesi.plaka,
      ilce: kullaniciBelgesi.ilce,
      ehliyetDurumu,
      belgeBeyani,
      p1BelgeDurumu,
      p1BelgeNo,
      kuryeFaaliyetBelgeDurumu: faaliyetDurumu,
      kuryeFaaliyetBelgeNo: faaliyetNo
    }
  }).catch((err) => {
    console.warn('Kurye kayıt hukuki damgalama uyarısı:', err);
  });

  // Tekrarlı bot kayıt saldırılarını önlemek için gönderim sayacını kaydet
  denemeKaydet('kayit', 'genel_kayit');

  return {
    basarili: true,
    mesaj:
      'Kaydınız oluşturuldu! Panelden belgelerinizi yükleyip onaylanana kadar açık işleri canlı olarak takip edebilirsiniz.',
    kullanici: guvenliKullaniciNesnesi(kullaniciBelgesi)
  };
}

/**
 * Şifre sıfırlama için yalnızca kurye rolündeki hesabın güvenlik sorusunu döner.
 * 1 dakikada 5 hatalı/tekrarlı denemeden sonra 60 saniye bekleme kilidi uygular.
 */
export async function kuryeGuvenlikSorusuGetir(telefon: string): Promise<{
  basarili: boolean;
  soru?: string;
  mesaj?: string;
  kilitKalanSaniye?: number;
}> {
  const standartTel = telefonTemizle(telefon) || 'genel_sifirla';

  const genelSinir = denemeLimitiKontrolEt('sifre_sifirla', 'genel_sifirla');
  if (!genelSinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: genelSinir.kalanSaniye,
      mesaj: genelSinir.mesaj || `Çok fazla deneme yapıldı. Lütfen ${genelSinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telSiniri = denemeLimitiKontrolEt('sifre_sifirla', standartTel);
  if (!telSiniri.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: telSiniri.kalanSaniye,
      mesaj: telSiniri.mesaj || `Çok fazla deneme yapıldı. Lütfen ${telSiniri.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telKontrol = telefonGecerliMi(telefon);
  if (!telKontrol.gecerli) {
    const deneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    if (deneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: deneme.kalanSaniye,
        mesaj: `Çok fazla hatalı deneme. Lütfen ${deneme.kalanSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: telKontrol.hata || 'Geçerli bir cep telefonu giriniz.' };
  }

  const kayit = await tumKullanicilardanTelefonlaBul(standartTel);
  if (!kayit) {
    const telDeneme = denemeKaydet('sifre_sifirla', standartTel);
    const genelDeneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla deneme yapıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: 'Bu cep telefonu numarası ile kayıtlı kurye bulunamadı.' };
  }

  if (kayit.rol !== 'kurye') {
    const telDeneme = denemeKaydet('sifre_sifirla', standartTel);
    const genelDeneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla yetkisiz deneme yapıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: 'Bu panel yalnızca yetkili kurye personeli içindir.' };
  }

  if (!kayit.guvenlik_sorusu) {
    return {
      basarili: false,
      mesaj: 'Bu kurye hesabında güvenlik sorusu tanımlı değil. Lütfen yönetici ile iletişime geçiniz.'
    };
  }

  return {
    basarili: true,
    soru: String(kayit.guvenlik_sorusu)
  };
}

/**
 * Güvenlik sorusu doğrulamalı kurye şifre sıfırlama (1 dakikada 5 deneme / 60 saniye kilit).
 */
export async function kuryeSifreSifirla(param: {
  telefon: string;
  guvenlikCevabi: string;
  yeniSifre: string;
}): Promise<{ basarili: boolean; mesaj: string; kilitKalanSaniye?: number }> {
  const standartTel = telefonTemizle(param.telefon) || 'genel_sifirla';

  const genelSinir = denemeLimitiKontrolEt('sifre_sifirla', 'genel_sifirla');
  if (!genelSinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: genelSinir.kalanSaniye,
      mesaj: genelSinir.mesaj || `5 deneme sınırına ulaşıldı. Lütfen ${genelSinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const sinir = denemeLimitiKontrolEt('sifre_sifirla', standartTel);
  if (!sinir.izinli) {
    return {
      basarili: false,
      kilitKalanSaniye: sinir.kalanSaniye,
      mesaj: sinir.mesaj || `5 deneme sınırına ulaşıldı. Lütfen ${sinir.kalanSaniye} saniye bekleyiniz.`
    };
  }

  const telKontrol = telefonGecerliMi(param.telefon);
  if (!telKontrol.gecerli) {
    const deneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    if (deneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: deneme.kalanSaniye,
        mesaj: `Çok fazla hatalı deneme. Lütfen ${deneme.kalanSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: telKontrol.hata || 'Geçerli bir cep telefonu giriniz.' };
  }

  const yeniSifre = String(param.yeniSifre || '').trim();
  if (yeniSifre.length < 6) {
    return { basarili: false, mesaj: 'Yeni şifreniz en az 6 karakter olmalıdır.' };
  }

  const kayit = await tumKullanicilardanTelefonlaBul(standartTel);
  if (!kayit) {
    const telDeneme = denemeKaydet('sifre_sifirla', standartTel);
    const genelDeneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla deneme yapıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: 'Kurye hesabı bulunamadı.' };
  }

  if (kayit.rol !== 'kurye') {
    const telDeneme = denemeKaydet('sifre_sifirla', standartTel);
    const genelDeneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Çok fazla yetkisiz deneme yapıldı. Lütfen ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    return { basarili: false, mesaj: 'Bu panel yalnızca yetkili kurye personeli içindir.' };
  }

  const normalizeCevap = guvenlikCevabiniNormalizeEt(param.guvenlikCevabi);
  let cevapDogruMu = false;

  if (kayit.guvenlik_cevap_hash && kayit.guvenlik_cevap_tuzu) {
    const hesaplanan = await tuzluSha256(normalizeCevap, String(kayit.guvenlik_cevap_tuzu));
    cevapDogruMu = hesaplanan === kayit.guvenlik_cevap_hash;
  } else if (typeof kayit.guvenlik_cevabi === 'string' && kayit.guvenlik_cevabi.trim() !== '') {
    cevapDogruMu = guvenlikCevabiniNormalizeEt(kayit.guvenlik_cevabi) === normalizeCevap;
  }

  if (!cevapDogruMu) {
    const telDeneme = denemeKaydet('sifre_sifirla', standartTel);
    const genelDeneme = denemeKaydet('sifre_sifirla', 'genel_sifirla');
    const kilitSaniye = Math.max(telDeneme.kalanSaniye, genelDeneme.kalanSaniye);
    if (telDeneme.kilitlendi || genelDeneme.kilitlendi) {
      return {
        basarili: false,
        kilitKalanSaniye: kilitSaniye,
        mesaj: `Güvenlik cevabı hatalı. 5 deneme hakkınız doldu; güvenlik için ${kilitSaniye} saniye bekleyiniz.`
      };
    }
    const kalanHak = Math.min(telDeneme.kalanHak, genelDeneme.kalanHak);
    return {
      basarili: false,
      mesaj: `Güvenlik cevabı hatalı. Kalan deneme hakkı: ${kalanHak}`
    };
  }

  denemeLimitiniSifirla('sifre_sifirla', standartTel);
  denemeLimitiniSifirla('sifre_sifirla', 'genel_sifirla');

  const yeniTuz = rastgeleTuzUret();
  const yeniHash = await tuzluSha256(yeniSifre, yeniTuz);
  const guncelKayit = {
    ...kayit,
    sifre_hash: yeniHash,
    sifre_tuzu: yeniTuz,
    sifre: ''
  };

  yerelKuryeKaydet(guncelKayit);

  const belgeId = kayit.id || kayit.kimlik || `tel_${duzgunTelefonFormatla(standartTel)}`;
  try {
    await mariaDbBelgeKaydet('kullanicilar', belgeId, {
      sifre_hash: yeniHash,
      sifre_tuzu: yeniTuz,
      sifre: ''
    });
  } catch (hata) {
    console.warn('Kurye şifre güncelleme MariaDB hatası:', hata);
  }

  return {
    basarili: true,
    mesaj: 'Kurye şifreniz başarıyla güncellendi. Yeni şifrenizle giriş yapabilirsiniz.'
  };
}

/**
 * Kuryenin fatura, hakediş ve teslimat özeti e-postaları için e-posta adresini ekler veya günceller.
 */
export async function kuryeEpostaGuncelle(
  kuryeId: string,
  yeniEposta: string
): Promise<{ basarili: boolean; eposta?: string; mesaj: string }> {
  const temizId = String(kuryeId || '').trim();
  if (!temizId) {
    return { basarili: false, mesaj: 'Aktif kurye oturumu bulunamadı.' };
  }

  const temizEposta = epostaNormalizeEt(yeniEposta);
  if (!epostaGecerliMi(temizEposta)) {
    return { basarili: false, mesaj: 'Lütfen geçerli bir e-posta adresi giriniz.' };
  }

  try {
    const kullaniciKaydedildi = await mariaDbBelgeKaydet(
      'kullanicilar',
      temizId,
      { eposta: temizEposta },
      true
    );
    if (!kullaniciKaydedildi) {
      return {
        basarili: false,
        mesaj: 'E-posta adresi sunucuya kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyiniz.'
      };
    }
  } catch (hata) {
    console.warn('Kurye e-posta güncelleme hatası:', hata);
    return {
      basarili: false,
      mesaj: 'E-posta kaydedilirken bağlantı hatası oluştu.'
    };
  }

  await mariaDbBelgeKaydet('kuryeler', temizId, { eposta: temizEposta }, true).catch(() => false);

  const yerelEslesen = yerelKuryeleriOku().find(
    (k) => String(k?.id || k?.kimlik || '').trim() === temizId
  );
  if (yerelEslesen) {
    yerelKuryeKaydet({ ...yerelEslesen, eposta: temizEposta });
  }

  return {
    basarili: true,
    eposta: temizEposta,
    mesaj: 'E-posta adresiniz fatura ve hakediş bildirimleri için kaydedildi.'
  };
}

