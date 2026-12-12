import { useState, useEffect } from 'react';
import { YemekTipi } from '@/src/veritabani/VeriTipleri';
import { koleksiyonuCanliDinle } from '@/src/veritabani/FirebaseKoleksiyonServisi';

export const useYemekler = (secilenKategoriSlug?: string) => {
  const [yemekler, setYemekler] = useState<YemekTipi[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    let aktif = true;
    const veriFiltrele = (hamListe: YemekTipi[]) => {
      const yayindakiYemekler = hamListe.filter((y: any) => {
        if (y.stokta_var_mi === false) return false;
        if (y.tukendi_mi === true) return false;
        if (y.onay_durumu === 'beklemede' || y.onay_durumu === 'reddedildi') return false;
        if (y.onayli_mi === false) return false;
        return true;
      });
      if (!secilenKategoriSlug || secilenKategoriSlug === 'tumu') {
        return yayindakiYemekler;
      }
      return yayindakiYemekler.filter((y) => y.kategori === secilenKategoriSlug);
    };

    const dinlemeDurdur = koleksiyonuCanliDinle<YemekTipi>('yemekler', (guncelFb) => {
      if (!aktif) return;
      setYemekler(veriFiltrele(guncelFb || []));
      setHata(null);
      setYukleniyor(false);
    });

    return () => {
      aktif = false;
      dinlemeDurdur();
    };
  }, [secilenKategoriSlug]);

  return { yemekler, yukleniyor, hata };
};
