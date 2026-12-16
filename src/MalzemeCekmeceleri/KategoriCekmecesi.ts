import { useState, useEffect } from 'react';
import { KategoriTipi } from '@/src/veritabani/VeriTipleri';
import { CANLI_POLLING_MS, mariaDbKoleksiyonDinle } from '@/src/veritabani/MariaDbIstemcisi';

export const useKategoriler = () => {
  const [kategoriler, setKategoriler] = useState<KategoriTipi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  useEffect(() => {
    let aktif = true;
    const veriSirala = (liste: KategoriTipi[]) => {
      const gorulen = new Set<string>();
      const tekiller: KategoriTipi[] = [];
      for (const k of liste) {
        if (!k) continue;
        const anahtar = (k.id === 'hepsi' || k.ad === 'Tümü') ? 'hepsi' : (k.id || k.ad);
        if (!gorulen.has(anahtar)) {
          gorulen.add(anahtar);
          tekiller.push(k);
        }
      }
      return tekiller.sort((a, b) => (a.sira ?? 0) - (b.sira ?? 0));
    };

    const dinlemeDurdur = mariaDbKoleksiyonDinle<KategoriTipi>(
      'kategoriler',
      (guncelVeri) => {
        if (!aktif) return;
        setKategoriler(veriSirala(guncelVeri || []));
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

  return { kategoriler, yukleniyor };
};
