import { useState, useEffect } from 'react';
import { AnaAfisOgesi } from '@/src/veritabani/GercekVeriYardimcisi';
import {
  CANLI_POLLING_MS,
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonDinle
} from '@/src/veritabani/MariaDbIstemcisi';

export const VARSAYILAN_MOBIL_KAMPANYALAR: AnaAfisOgesi[] = [];

export const useKampanyalar = () => {
  const [kampanyalar, setKampanyalar] = useState<AnaAfisOgesi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    let aktif = true;
    const dinlemeDurdur = mariaDbKoleksiyonDinle<AnaAfisOgesi>(
      'kampanyalar',
      (guncelVeri) => {
        if (!aktif) return;
        setKampanyalar((guncelVeri || []).filter((k) => k.aktif_mi !== false && k.aktif !== false));
        setYukleniyor(false);
      },
      200,
      CANLI_POLLING_MS,
      undefined,
      { yetkiliMi: false }
    );

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, []);

  const kampanyalariKaydet = async (yeniListe: AnaAfisOgesi[]): Promise<boolean> => {
    try {
      for (const kampanya of yeniListe) {
        await mariaDbBelgeKaydet('kampanyalar', kampanya.id, kampanya);
      }
      return true;
    } catch (e) {
      console.error("Kampanya kaydetme hatası:", e);
      return false;
    }
  };

  return { kampanyalar, yukleniyor, kampanyalariKaydet };
};
