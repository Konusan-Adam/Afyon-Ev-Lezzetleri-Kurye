import { Kullanici } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeKaydet,
  sonMariaDbBaglantiHatasiGetir
} from '@/src/veritabani/MariaDbIstemcisi';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import {
  kuryeHesabiAktifMi,
  yerelKuryeKaydet
} from './kuryeKimlikServisi';

export const EHLIYET_SECENEKLERI = [
  'Var (A / A1 / A2 - Motosiklet Ehliyeti)',
  'Var (B Sınıfı - Otomobil / 50cc)',
  'Bisiklet / Yaya (Ehliyet Gerekmez)'
] as const;

export const BELGE_BEYAN_SECENEKLERI = [
  'Temiz Sabıka Kaydı & Geçerli Trafik Sigortası / Muayene Mevcut',
  'Bisiklet / Yaya — Temiz Adli Sicil Beyanı Mevcut'
] as const;

export interface KuryeBelgeDurumu {
  ehliyetGerekliMi: boolean;
  toplamGerekli: number;
  yuklenenSayisi: number;
  eksikBelgeler: string[];
  belgelerTamMi: boolean;
  onayliMi: boolean;
  isAlabilirMi: boolean;
}

export interface KuryeBelgeKayitVerisi {
  ehliyet_durumu: string;
  belge_beyani: string;
  p1_belge_durumu: string;
  p1_belge_no: string;
  kurye_faaliyet_belge_durumu: string;
  kurye_faaliyet_belge_no: string;
  ehliyet_gorsel_url: string;
  p1_belge_gorsel_url: string;
  faaliyet_belge_gorsel_url: string;
}

export function kuryeEhliyetGerekliMi(aracTipi?: string): boolean {
  const temiz = String(aracTipi || '').trim();
  return temiz !== 'Bisiklet' && temiz !== 'Yaya';
}

export function kuryeBelgeDurumuHesapla(
  kullanici: Partial<Kullanici> | null | undefined
): KuryeBelgeDurumu {
  const ehliyetGerekliMi = kuryeEhliyetGerekliMi(kullanici?.arac_tipi);
  const eksikBelgeler: string[] = [];

  if (ehliyetGerekliMi && !String(kullanici?.ehliyet_gorsel_url || '').trim()) {
    eksikBelgeler.push('Ehliyet');
  }
  if (!String(kullanici?.p1_belge_gorsel_url || '').trim()) {
    eksikBelgeler.push('P1* Yetki Belgesi');
  }
  if (!String(kullanici?.faaliyet_belge_gorsel_url || '').trim()) {
    eksikBelgeler.push('Kurye Faaliyet Belgesi');
  }

  const toplamGerekli = ehliyetGerekliMi ? 3 : 2;
  const yuklenenSayisi = Math.max(0, toplamGerekli - eksikBelgeler.length);
  const belgelerTamMi = eksikBelgeler.length === 0;
  const onayliMi = kuryeHesabiAktifMi(kullanici);

  return {
    ehliyetGerekliMi,
    toplamGerekli,
    yuklenenSayisi,
    eksikBelgeler,
    belgelerTamMi,
    onayliMi,
    isAlabilirMi: onayliMi
  };
}

export async function kuryeBelgeBilgileriniKaydet(
  kuryeId: string,
  belgeler: KuryeBelgeKayitVerisi,
  mevcutKullanici: Kullanici
): Promise<{ basarili: boolean; mesaj: string; kullanici?: Kullanici }> {
  const temizId = String(kuryeId || '').trim();
  if (!temizId) {
    return { basarili: false, mesaj: 'Kurye kimlik bilgisi bulunamadı.' };
  }

  const simdiIso = new Date().toISOString();
  const taslak: Partial<Kullanici> = {
    ...mevcutKullanici,
    ehliyet_durumu: String(belgeler.ehliyet_durumu || '').trim(),
    belge_beyani: String(belgeler.belge_beyani || '').trim(),
    p1_belge_durumu: String(belgeler.p1_belge_durumu || '').trim(),
    p1_belge_no: String(belgeler.p1_belge_no || '').trim().toUpperCase(),
    kurye_faaliyet_belge_durumu: String(belgeler.kurye_faaliyet_belge_durumu || '').trim(),
    kurye_faaliyet_belge_no: String(belgeler.kurye_faaliyet_belge_no || '').trim().toUpperCase(),
    ehliyet_gorsel_url: String(belgeler.ehliyet_gorsel_url || '').trim(),
    p1_belge_gorsel_url: String(belgeler.p1_belge_gorsel_url || '').trim(),
    faaliyet_belge_gorsel_url: String(belgeler.faaliyet_belge_gorsel_url || '').trim()
  };

  const durum = kuryeBelgeDurumuHesapla(taslak);
  const guncelAlanlar = {
    ehliyet_durumu: taslak.ehliyet_durumu,
    belge_beyani: taslak.belge_beyani,
    p1_belge_durumu: taslak.p1_belge_durumu,
    p1_belge_no: taslak.p1_belge_no,
    kurye_faaliyet_belge_durumu: taslak.kurye_faaliyet_belge_durumu,
    kurye_faaliyet_belge_no: taslak.kurye_faaliyet_belge_no,
    ehliyet_gorsel_url: taslak.ehliyet_gorsel_url,
    p1_belge_gorsel_url: taslak.p1_belge_gorsel_url,
    faaliyet_belge_gorsel_url: taslak.faaliyet_belge_gorsel_url,
    belgeler_tamam_mi: durum.belgelerTamMi,
    belge_yukleme_tarihi: simdiIso
  };

  try {
    const kayitBasarili = await mariaDbBelgeKaydet('kullanicilar', temizId, guncelAlanlar, true);
    if (!kayitBasarili) {
      return {
        basarili: false,
        mesaj:
          sonMariaDbBaglantiHatasiGetir() ||
          'Belgeler sunucuya kaydedilemedi. Lütfen internet bağlantınızı kontrol edip tekrar deneyiniz.'
      };
    }
  } catch (hata) {
    console.warn('Kurye belge güncelleme (kullanicilar) hatası:', hata);
    return {
      basarili: false,
      mesaj: 'Belgeler sunucuya kaydedilemedi. Lütfen internet bağlantınızı kontrol ediniz.'
    };
  }

  try {
    await mariaDbBelgeKaydet('kuryeler', temizId, guncelAlanlar, true);
  } catch {
    // kuryeler tablosu güncellenemese bile kullanicilar kaydı günceldir
  }

  const guncelKullanici: Kullanici = {
    ...mevcutKullanici,
    ...guncelAlanlar
  };

  yerelKuryeKaydet(guncelKullanici);

  if (durum.belgelerTamMi && !durum.onayliMi) {
    patronBildirimiEkle(
      'yeni_kurye',
      'Kurye Belgelerini Tamamladı 📄',
      `${mevcutKullanici.ad_soyad} (${mevcutKullanici.telefon}) gerekli belgelerini yükledi. İş alabilmesi için onay bekleniyor.`,
      temizId
    );
  }

  return {
    basarili: true,
    mesaj: durum.belgelerTamMi
      ? durum.onayliMi
        ? 'Belgeleriniz başarıyla güncellendi.'
        : 'Tüm belgeleriniz yüklendi! Patron onayından sonra iş kabul edebilirsiniz.'
      : `Belgeler kaydedildi. Eksik kalan (${durum.eksikBelgeler.join(', ')}) belgelerinizi yüklediğinizde onaya iletilecektir.`,
    kullanici: guncelKullanici
  };
}
