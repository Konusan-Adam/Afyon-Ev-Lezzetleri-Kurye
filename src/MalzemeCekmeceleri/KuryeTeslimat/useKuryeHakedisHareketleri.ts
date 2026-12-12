import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  mariaDbBelgeDinle,
  mariaDbSorguDinle
} from '@/src/veritabani/MariaDbIstemcisi';
import { yerelHakedisHareketleriniGetir } from './YerelHakedisDeposu';

export interface HakedisHareketKaydi {
  id: string;
  rol?: string;
  rol_tipi?: string;
  tip?: string;
  siparis_id?: string;
  siparis_kodu?: string;
  kurye_id?: string;
  tutar: number;
  kurye_payi?: number;
  kurye_ucreti?: number;
  teslimat_ucreti?: number;
  urun_tutari?: number;
  toplam_tutar?: number;
  komisyon_tutari?: number;
  net_hakedis?: number;
  aciklama?: string;
  tarih?: string;
  olusturma_tarihi?: string;
}

export function useKuryeHakedisHareketleri(kuryeId: string) {
  const [tumHareketler, setTumHareketler] = useState<HakedisHareketKaydi[]>(() =>
    yerelHakedisHareketleriniGetir()
  );
  const [canliKullaniciVerisi, setCanliKullaniciVerisi] = useState<any | null>(null);

  const hareketleriBirlestir = useCallback((uzakListe: HakedisHareketKaydi[]) => {
    const harita = new Map<string, HakedisHareketKaydi>();
    yerelHakedisHareketleriniGetir().forEach((h) => {
      if (h?.id) harita.set(h.id, h);
    });
    uzakListe.forEach((h) => {
      if (h?.id) {
        const onceki = harita.get(h.id) || {};
        harita.set(h.id, { ...onceki, ...h });
      }
    });
    const sirali = Array.from(harita.values()).sort((a, b) =>
      String(b.tarih || b.olusturma_tarihi || '').localeCompare(
        String(a.tarih || a.olusturma_tarihi || '')
      )
    );
    setTumHareketler(sirali);
  }, []);

  useEffect(() => {
    let aktif = true;

    const kolDurdur = kuryeId
      ? mariaDbSorguDinle<HakedisHareketKaydi>(
          'hakedis_hareketleri',
          { alan: 'kurye_id', deger: kuryeId, maks: 60 },
          (liste) => {
            if (aktif) hareketleriBirlestir(liste);
          },
          20000
        )
      : () => {};

    const kullaniciDurdur = kuryeId
      ? mariaDbBelgeDinle<any>(
          'kullanicilar',
          kuryeId,
          (veri) => {
            if (aktif && veri) setCanliKullaniciVerisi(veri);
          },
          25000
        )
      : () => {};

    const yerelYenile = () => hareketleriBirlestir([]);
    window.addEventListener('afyon_hakedis_guncellendi', yerelYenile);

    return () => {
      aktif = false;
      kolDurdur();
      kullaniciDurdur();
      window.removeEventListener('afyon_hakedis_guncellendi', yerelYenile);
    };
  }, [kuryeId, hareketleriBirlestir]);

  const kuryeHareketleri = useMemo(() => {
    return tumHareketler.filter((h) => {
      const kuryeEslesiyor = h.kurye_id === kuryeId;
      const rol = String(h.rol || h.rol_tipi || '').toLowerCase();
      const kuryeRolu = !rol || rol === 'kurye' || h.tip === 'teslimat_kazanci';
      return kuryeEslesiyor && kuryeRolu;
    });
  }, [tumHareketler, kuryeId]);

  return { kuryeHareketleri, canliKullaniciVerisi };
}
