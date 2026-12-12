import { useState, useEffect } from 'react';
import { MutfakTipi } from '@/src/veritabani/VeriTipleri';
import { koleksiyonuCanliDinle } from '@/src/veritabani/FirebaseKoleksiyonServisi';

export const useMutfaklar = () => {
  const [mutfaklar, setMutfaklar] = useState<MutfakTipi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    let aktif = true;
    const onayliSüz = (liste: MutfakTipi[]) => {
      return (liste || []).filter((m: any) => {
        if (!m) return false;
        if (m.askida_mi === true) return false;
        if (m.onay_durumu === 'reddedildi') return false;
        if (m.onayli_mi === false) return false;
        return true;
      });
    };

    const dinlemeDurdur = koleksiyonuCanliDinle<MutfakTipi>('mutfaklar', (guncelMutfaklar) => {
      if (!aktif) return;
      setMutfaklar(onayliSüz(guncelMutfaklar || []));
      setHata(null);
      setYukleniyor(false);
    });

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, []);

  return { mutfaklar, yukleniyor, hata };
};
