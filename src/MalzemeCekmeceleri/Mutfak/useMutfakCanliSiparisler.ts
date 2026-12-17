import { useState, useEffect, useRef } from 'react';
import { CANLI_POLLING_MS, mariaDbAktifSiparislerDinle } from '@/src/veritabani/MariaDbIstemcisi';
import { mutfakZiliCal } from './MutfakZilServisi';

export interface CanliSiparisTipi {
  id: string;
  siparisKodu?: string;
  pinKodu?: string;
  musteriAdi?: string;
  asama?: string;
  durum?: string;
  tutar?: number;
  urunler?: any[];
  olusturmaTarihi?: string;
}

export const useMutfakCanliSiparisler = (mutfakId?: string) => {
  const [siparisler, setSiparisler] = useState<CanliSiparisTipi[]>([]);
  const oncekiSayiRef = useRef<number>(0);

  useEffect(() => {
    const abonelikBitir = mariaDbAktifSiparislerDinle<CanliSiparisTipi>(
      { koleksiyon: 'siparisler', mutfakId, maks: 60 },
      (hamSiparisler) => {
        const yeniSiparisler = (hamSiparisler || []).filter((s) => {
          const d = String(s?.durum || '').toLowerCase();
          return (
            d === 'beklemede' ||
            d === 'hazirlaniyor' ||
            d === 'paketlendi' ||
            d === 'teslime_hazir' ||
            d === 'kuryede' ||
            d === 'yolda' ||
            d === ''
          );
        });

        if (oncekiSayiRef.current > 0 && yeniSiparisler.length > oncekiSayiRef.current) {
          const enSon = yeniSiparisler[yeniSiparisler.length - 1] || yeniSiparisler[0];
          const baslik = 'Yeni Mutfak Siparişi Geldi! 🍲';
          const detay = enSon?.musteriAdi
            ? `${enSon.musteriAdi} yeni bir sipariş verdi (${enSon.tutar || 0} ₺).`
            : 'Yeni bir tencere siparişi alındı.';
          mutfakZiliCal(baslik, detay);
        }
        oncekiSayiRef.current = yeniSiparisler.length;
        setSiparisler(yeniSiparisler);
      },
      CANLI_POLLING_MS
    );

    return () => abonelikBitir();
  }, [mutfakId]);

  return { siparisler, toplamSiparisSayisi: siparisler.length };
};
