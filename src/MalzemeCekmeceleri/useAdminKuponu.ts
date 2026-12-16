import { useState, useEffect } from 'react';
import {
  mariaDbBelgeDinle,
  mariaDbBelgeKaydet
} from '@/src/veritabani/MariaDbIstemcisi';

export interface AdminKuponAyarTipi {
  kod: string;
  baslik: string;
  indirimTipi: 'yuzde' | 'tutar';
  indirimOrani: number;
  minSepetTutari: number;
  maksimumIndirim: number;
  aktif: boolean;
  tekKullanimlikMi: boolean;
}

const VARSAYILAN_KUPON: AdminKuponAyarTipi = {
  kod: 'AFYONLEZZET',
  baslik: 'İlk Siparişe Özel %20 İndirim',
  indirimTipi: 'yuzde',
  indirimOrani: 20,
  minSepetTutari: 150,
  maksimumIndirim: 100,
  aktif: true,
  tekKullanimlikMi: true,
};

const KUPON_ANAHTARI = 'afyon_admin_kupon_ayari';

export const useAdminKuponu = () => {
  const [kupon, setKupon] = useState<AdminKuponAyarTipi>(() => {
    try {
      const kayitli = localStorage.getItem(KUPON_ANAHTARI);
      return kayitli ? { ...VARSAYILAN_KUPON, ...JSON.parse(kayitli) } : VARSAYILAN_KUPON;
    } catch {
      return VARSAYILAN_KUPON;
    }
  });

  useEffect(() => {
    let aktif = true;
    const uygula = (veri: any) => {
      if (!aktif || !veri || !veri.kod) return;
      const birlestirilmis = { ...VARSAYILAN_KUPON, ...veri };
      setKupon(birlestirilmis);
      localStorage.setItem(KUPON_ANAHTARI, JSON.stringify(birlestirilmis));
    };

    const dinlemeDurdur = mariaDbBelgeDinle<any>('sistem_ayarlari', 'kupon_ayari', uygula, 30000, {
      yetkiliMi: false
    });

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, []);

  const kuponGuncelle = async (yeni: AdminKuponAyarTipi) => {
    setKupon(yeni);
    localStorage.setItem(KUPON_ANAHTARI, JSON.stringify(yeni));
    window.dispatchEvent(new Event('afyon_admin_kupon_guncellendi'));

    try {
      await mariaDbBelgeKaydet('sistem_ayarlari', 'kupon_ayari', yeni);
    } catch (err) {
      console.warn('MariaDB kupon kaydetme hatası:', err);
    }
  };

  return { kupon, kuponGuncelle };
};
