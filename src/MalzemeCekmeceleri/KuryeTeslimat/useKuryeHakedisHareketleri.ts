import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  mariaDbBelgeDinle,
  mariaDbSorguDinle
} from '@/src/veritabani/MariaDbIstemcisi';
import { yerelHakedisHareketleriniGetir } from './YerelHakedisDeposu';
import { kuryeKimligiEslesiyorMu } from './kuryeKimlikServisi';

export interface HakedisHareketKaydi {
  id: string;
  rol?: string;
  rol_tipi?: string;
  tip?: string;
  hareket_tipi?: string;
  tur?: string;
  yon?: string;
  durum?: string;
  talep_id?: string;
  siparis_id?: string;
  siparis_kodu?: string;
  alici_id?: string;
  kurye_id?: string;
  tutar: number;
  net_tutar?: number;
  odenen_tutar?: number;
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

export function hakedisHareketiOdemeCikisiMi(
  hareket: Partial<HakedisHareketKaydi> | null | undefined
): boolean {
  if (!hareket) return false;
  const tip = String(hareket.tip || hareket.hareket_tipi || hareket.tur || '').trim().toLowerCase();
  const yon = String(hareket.yon || '').trim().toLowerCase();
  if (tip === 'odeme_cikisi' || tip === 'odeme' || tip === 'cekim_odemesi' || yon === 'borc') {
    return true;
  }
  return Number(hareket.tutar) < 0;
}

export function useKuryeHakedisHareketleri(kuryeId: string) {
  const [tumHareketler, setTumHareketler] = useState<HakedisHareketKaydi[]>(() =>
    yerelHakedisHareketleriniGetir()
  );
  const [canliKullaniciVerisi, setCanliKullaniciVerisi] = useState<any | null>(null);
  const kuryeSorguListeRef = useRef<HakedisHareketKaydi[]>([]);
  const aliciSorguListeRef = useRef<HakedisHareketKaydi[]>([]);

  const hareketleriBirlestir = useCallback(() => {
    const harita = new Map<string, HakedisHareketKaydi>();
    yerelHakedisHareketleriniGetir().forEach((h) => {
      if (h?.id) harita.set(h.id, h);
    });
    for (const kaynak of [kuryeSorguListeRef.current, aliciSorguListeRef.current]) {
      kaynak.forEach((h) => {
        if (h?.id) {
          const onceki = harita.get(h.id) || {};
          harita.set(h.id, { ...onceki, ...h });
        }
      });
    }
    const sirali = Array.from(harita.values()).sort((a, b) =>
      String(b.tarih || b.olusturma_tarihi || '').localeCompare(
        String(a.tarih || a.olusturma_tarihi || '')
      )
    );
    setTumHareketler(sirali);
  }, []);

  useEffect(() => {
    let aktif = true;
    kuryeSorguListeRef.current = [];
    aliciSorguListeRef.current = [];

    const kolDurdur = kuryeId
      ? mariaDbSorguDinle<HakedisHareketKaydi>(
          'hakedis_hareketleri',
          { alan: 'kurye_id', deger: kuryeId, maks: 80 },
          (liste) => {
            if (!aktif) return;
            kuryeSorguListeRef.current = liste || [];
            hareketleriBirlestir();
          },
          20000
        )
      : () => {};

    const aliciDurdur = kuryeId
      ? mariaDbSorguDinle<HakedisHareketKaydi>(
          'hakedis_hareketleri',
          { alan: 'alici_id', deger: kuryeId, maks: 80 },
          (liste) => {
            if (!aktif) return;
            aliciSorguListeRef.current = liste || [];
            hareketleriBirlestir();
          },
          25000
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

    const yerelYenile = () => hareketleriBirlestir();
    window.addEventListener('afyon_hakedis_guncellendi', yerelYenile);

    return () => {
      aktif = false;
      kolDurdur();
      aliciDurdur();
      kullaniciDurdur();
      window.removeEventListener('afyon_hakedis_guncellendi', yerelYenile);
    };
  }, [kuryeId, hareketleriBirlestir]);

  const kuryeHareketleri = useMemo(() => {
    const telefon = String(canliKullaniciVerisi?.telefon || '');
    return tumHareketler.filter((h) => {
      const kuryeEslesiyor =
        kuryeKimligiEslesiyorMu(h.kurye_id, kuryeId, telefon) ||
        kuryeKimligiEslesiyorMu(h.alici_id, kuryeId, telefon);
      const rol = String(h.rol || h.rol_tipi || '').toLowerCase();
      if (rol === 'mutfak' || rol === 'sube') return false;
      const kuryeRolu =
        !rol ||
        rol === 'kurye' ||
        h.tip === 'teslimat_kazanci' ||
        hakedisHareketiOdemeCikisiMi(h);
      return kuryeEslesiyor && kuryeRolu;
    });
  }, [tumHareketler, kuryeId, canliKullaniciVerisi?.telefon]);

  return { kuryeHareketleri, canliKullaniciVerisi };
}
