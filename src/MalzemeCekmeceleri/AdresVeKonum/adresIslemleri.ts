import { MusteriAdresi } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeKaydet,
  mariaDbBelgeSil,
  mariaDbKoleksiyonGetir
} from '@/src/veritabani/MariaDbIstemcisi';

const YEREL_ADRES_ANAHTARI = 'afyon_kayitli_adresler_v1';

function yerelAdresleriYukle(): MusteriAdresi[] {
  try {
    const ham = localStorage.getItem(YEREL_ADRES_ANAHTARI);
    if (ham) {
      const parsed = JSON.parse(ham);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
}

function yerelAdresleriKaydet(adresler: MusteriAdresi[]) {
  try {
    localStorage.setItem(YEREL_ADRES_ANAHTARI, JSON.stringify(adresler));
  } catch {}
}

let geciciAdresDeposu: MusteriAdresi[] = yerelAdresleriYukle();

export async function veritabanindanAdresleriGetir(musteriKimligi: string): Promise<MusteriAdresi[]> {
  try {
    const fbAdresler = await mariaDbKoleksiyonGetir<MusteriAdresi>('musteri_adresleri', 200, {
      yetkiliMi: false
    });
    if (fbAdresler && Array.isArray(fbAdresler)) {
      const filtrelenmis = fbAdresler.filter((a) => {
        if (!musteriKimligi || musteriKimligi === 'misafir') {
          return !a.musteri_kimligi || a.musteri_kimligi === 'misafir';
        }
        return a.musteri_kimligi === musteriKimligi;
      });

      if (filtrelenmis.length > 0) {
        geciciAdresDeposu = filtrelenmis;
        yerelAdresleriKaydet(filtrelenmis);
        return filtrelenmis;
      }

      if (fbAdresler.length > 0 && (!musteriKimligi || musteriKimligi === 'misafir')) {
        return fbAdresler;
      }
    }
  } catch (hata) {
    console.warn('MariaDB adres çekme hatası:', hata);
  }

  // Çevrimdışı yedek
  return geciciAdresDeposu.filter((a) => !a.musteri_kimligi || a.musteri_kimligi === musteriKimligi);
}

export async function veritabaninaYeniAdresEkle(
  yeniAdres: Omit<MusteriAdresi, 'kimlik' | 'olusturma_tarihi'>
): Promise<MusteriAdresi | null> {
  const kimlik = `adr-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const olusturulan: MusteriAdresi = {
    ...yeniAdres,
    id: kimlik,
    kimlik,
    olusturma_tarihi: new Date().toISOString()
  };

  if (olusturulan.varsayilan_mi) {
    geciciAdresDeposu.forEach((a) => (a.varsayilan_mi = false));
  }

  geciciAdresDeposu.push(olusturulan);
  yerelAdresleriKaydet(geciciAdresDeposu);

  try {
    await mariaDbBelgeKaydet('musteri_adresleri', kimlik, olusturulan, true, { yetkiliMi: false });
  } catch (hata) {
    console.warn('MariaDB adres ekleme hatası:', hata);
  }

  return olusturulan;
}

export async function veritabanindaVarsayilanAdresYap(
  musteriKimligi: string,
  adresKimligi: string
): Promise<boolean> {
  geciciAdresDeposu.forEach((a) => {
    a.varsayilan_mi = a.kimlik === adresKimligi || a.id === adresKimligi;
  });
  yerelAdresleriKaydet(geciciAdresDeposu);

  try {
    await mariaDbBelgeKaydet('musteri_adresleri', adresKimligi, { varsayilan_mi: true }, true, {
      yetkiliMi: false
    });
  } catch (hata) {
    console.warn('MariaDB varsayılan adres güncelleme hatası:', hata);
  }

  return true;
}

export function yerelAdresleriSifirla() {
  geciciAdresDeposu = [];
  yerelAdresleriKaydet([]);
}

export async function veritabanindanAdresSil(adresKimligi: string): Promise<boolean> {
  console.log('veritabanindanAdresSil çağrıldı, adresKimligi:', adresKimligi);

  // Yerel depodan temizle
  geciciAdresDeposu = geciciAdresDeposu.filter((a) => {
    const id = a.kimlik || a.id;
    return id !== adresKimligi;
  });
  yerelAdresleriKaydet(geciciAdresDeposu);

  // Misafir deposundan da temizle
  try {
    const misafirAdresHam = localStorage.getItem('afyon_misafir_secili_adres');
    if (misafirAdresHam) {
      const parsed = JSON.parse(misafirAdresHam);
      if (parsed?.kimlik === adresKimligi || parsed?.id === adresKimligi) {
        localStorage.removeItem('afyon_misafir_secili_adres');
      }
    }
  } catch {}

  try {
    await mariaDbBelgeSil('musteri_adresleri', adresKimligi, { yetkiliMi: false });
  } catch (hata) {
    console.error('MariaDB adres silme hatası:', hata);
  }

  return true;
}
