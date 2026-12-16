import { useState, useEffect } from 'react';
import { KomisyonAyarTipi } from '@/src/veritabani/VeriTipleri';
import { mariaDbKoleksiyonDinle } from '@/src/veritabani/MariaDbIstemcisi';
import { komisyonHesapla as servisKomisyonHesapla } from './komisyonServisi';

export const useKomisyonYonetimi = () => {
  const [ayarlar, setAyarlar] = useState<KomisyonAyarTipi[]>([]);

  useEffect(() => {
    return mariaDbKoleksiyonDinle<KomisyonAyarTipi>('komisyon_ayarlari', (guncel) => {
      setAyarlar(guncel);
    });
  }, []);

  const komisyonHesapla = (
    mutfakId: string,
    toplamTutar: number,
    teslimatUcreti: number = 0
  ) => {
    return servisKomisyonHesapla(toplamTutar, ayarlar, mutfakId, teslimatUcreti);
  };

  return { ayarlar, komisyonHesapla };
};

