import { useState, useEffect } from 'react';
import { AnaAfisOgesi } from '@/src/veritabani/GercekVeriYardimcisi';
import { canliFirebaseAktifMi } from '@/src/veritabani/FirebaseIstemcisi';
import { koleksiyonGetir, koleksiyonuCanliDinle, belgeKaydet } from '@/src/veritabani/FirebaseKoleksiyonServisi';

export const VARSAYILAN_MOBIL_KAMPANYALAR: AnaAfisOgesi[] = [];

export const useKampanyalar = () => {
  const [kampanyalar, setKampanyalar] = useState<AnaAfisOgesi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    let dinlemeDurdur = () => {};

    const veriGetir = async () => {
      setYukleniyor(true);
      try {
        if (canliFirebaseAktifMi()) {
          const fb = await koleksiyonGetir<AnaAfisOgesi>('kampanyalar');
          setKampanyalar((fb || []).filter((k) => k.aktif_mi !== false && k.aktif !== false));

          dinlemeDurdur = koleksiyonuCanliDinle<AnaAfisOgesi>('kampanyalar', (guncelFb) => {
            setKampanyalar((guncelFb || []).filter((k) => k.aktif_mi !== false && k.aktif !== false));
          });
        } else {
          setKampanyalar([]);
        }
      } catch (err) {
        console.warn("Kampanya getirme hatası:", err);
        setKampanyalar([]);
      } finally {
        setYukleniyor(false);
      }
    };

    veriGetir();
    return () => dinlemeDurdur();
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
