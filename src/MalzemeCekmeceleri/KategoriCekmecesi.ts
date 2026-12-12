import { useState, useEffect } from 'react';
import { KategoriTipi } from '@/src/veritabani/VeriTipleri';
import { koleksiyonuCanliDinle } from '@/src/veritabani/FirebaseKoleksiyonServisi';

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

    const dinlemeDurdur = koleksiyonuCanliDinle<KategoriTipi>('kategoriler', (guncelFb) => {
      if (!aktif) return;
      setKategoriler(veriSirala(guncelFb || []));
      setYukleniyor(false);
    });

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, []);

  return { kategoriler, yukleniyor };
};
