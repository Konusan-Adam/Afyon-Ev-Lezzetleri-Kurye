import { useState, useEffect } from 'react';
import { KomisyonAyarTipi } from '@/src/veritabani/VeriTipleri';
import { koleksiyonuCanliDinle } from '@/src/veritabani/FirebaseKoleksiyonServisi';
import { canliFirebaseAktifMi } from '@/src/veritabani/FirebaseIstemcisi';
import { komisyonHesapla as servisKomisyonHesapla } from './komisyonServisi';

export const useKomisyonYonetimi = () => {
  const [ayarlar, setAyarlar] = useState<KomisyonAyarTipi[]>([]);

  useEffect(() => {
    if (canliFirebaseAktifMi()) {
      return koleksiyonuCanliDinle<KomisyonAyarTipi>('komisyon_ayarlari', (guncel) => {
        setAyarlar(guncel);
      });
    }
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

