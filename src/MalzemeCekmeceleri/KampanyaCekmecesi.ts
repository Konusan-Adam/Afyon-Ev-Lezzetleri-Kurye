import { useState, useEffect } from 'react';
import { AnaAfisOgesi } from '@/src/veritabani/GercekVeriYardimcisi';
import { koleksiyonuCanliDinle, belgeKaydet } from '@/src/veritabani/FirebaseKoleksiyonServisi';

export const VARSAYILAN_MOBIL_KAMPANYALAR: AnaAfisOgesi[] = [];

export const useKampanyalar = () => {
  const [kampanyalar, setKampanyalar] = useState<AnaAfisOgesi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    let aktif = true;
    const dinlemeDurdur = koleksiyonuCanliDinle<AnaAfisOgesi>('kampanyalar', (guncelFb) => {
      if (!aktif) return;
      setKampanyalar((guncelFb || []).filter((k) => k.aktif_mi !== false && k.aktif !== false));
      setYukleniyor(false);
    });

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, []);

  const kampanyalariKaydet = async (yeniListe: AnaAfisOgesi[]): Promise<boolean> => {
    try {
      for (const kampanya of yeniListe) {
        await belgeKaydet('kampanyalar', kampanya.id, kampanya);
      }
      return true;
    } catch (e) {
      console.error("Kampanya kaydetme hatası:", e);
      return false;
    }
  };

  return { kampanyalar, yukleniyor, kampanyalariKaydet };
};
