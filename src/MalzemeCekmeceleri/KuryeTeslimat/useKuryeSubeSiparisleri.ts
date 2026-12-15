import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANLI_POLLING_MS,
  mariaDbSorguDinle,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeZiliCal } from './KuryeZilServisi';
import {
  SubeSiparisi,
  subeSiparisiKabulEt,
  subeSiparisiTeslimAl,
  subeSiparisiTeslimEt
} from './SubeSiparisServisi';
import { yerelTamamlananSiparisleriGetir } from './YerelHakedisDeposu';

export const useKuryeSubeSiparisleri = (
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = ''
) => {
  const [havuzSiparisleri, setHavuzSiparisleri] = useState<SubeSiparisi[]>([]);
  const [benimAktifSiparislerim, setBenimAktifSiparislerim] = useState<SubeSiparisi[]>([]);
  const [tamamlananArsivSube, setTamamlananArsivSube] = useState<SubeSiparisi[]>(() =>
    yerelTamamlananSiparisleriGetir().filter(
      (s) =>
        s?.kurye_id === kuryeId &&
        (s?.kaynak_koleksiyon === 'sube_siparisleri' || Boolean(s?.sube_id))
    )
  );
  const [yukleniyor, setYukleniyor] = useState<boolean>(true);

  const bilinenHavuzIdleriRef = useRef<Set<string>>(new Set());
  const ilkHavuzYuklendiRef = useRef<boolean>(false);

  // Tamamlanan şube siparişleri MariaDB üzerinden dinlenir
  useEffect(() => {
    if (!kuryeId) {
      setTamamlananArsivSube([]);
      return;
    }

    const tamamlananSubeFiltrele = (liste: any[]) =>
      liste.filter(
        (s) =>
          s?.kurye_id === kuryeId &&
          (s?.kaynak_koleksiyon === 'sube_siparisleri' || Boolean(s?.sube_id)) &&
          String(s?.durum || '').toLowerCase() !== 'iptal' &&
          String(s?.durum || '').toLowerCase() !== 'iptal_edildi'
      ) as SubeSiparisi[];

    const yerelVeSunucudanYenile = async () => {
      const yerel = tamamlananSubeFiltrele(yerelTamamlananSiparisleriGetir());
      if (yerel.length > 0) {
        setTamamlananArsivSube(yerel);
      }
      const sunucu = await mariaDbSorgula<any>('tamamlanan_siparisler', {
        alan: 'kurye_id',
        deger: kuryeId,
        maks: 50
      });
      if (sunucu.length > 0) {
        setTamamlananArsivSube(tamamlananSubeFiltrele(sunucu));
      }
    };

    const abonelikDurdur = mariaDbSorguDinle<any>(
      'tamamlanan_siparisler',
      { alan: 'kurye_id', deger: kuryeId, maks: 50 },
      (liste) => {
        setTamamlananArsivSube(tamamlananSubeFiltrele(liste));
      },
      30000
    );

    window.addEventListener('afyon_hakedis_guncellendi', yerelVeSunucudanYenile);

    return () => {
      abonelikDurdur();
      window.removeEventListener('afyon_hakedis_guncellendi', yerelVeSunucudanYenile);
    };
  }, [kuryeId]);

  // Canlı aktif şube siparişleri MariaDB üzerinden 7 sn'de bir (sekme gizliyken durur) sorgulanır
  useEffect(() => {
    // 1. Kurye Havuzu: durum == 'teslime_hazir' ve teslimat_tipi == 'teslimat'
    const havuzAboneligi = mariaDbSorguDinle<SubeSiparisi>(
      'sube_siparisleri',
      { alan: 'durum', deger: 'teslime_hazir', maks: 30 },
      (hamListe) => {
        const liste = (hamListe || []).filter(
          (s) => !s?.teslimat_tipi || s.teslimat_tipi === 'teslimat'
        );

        if (ilkHavuzYuklendiRef.current) {
          for (const siparis of liste) {
            const sahipsiz = !siparis.kurye_id || siparis.kurye_id === '';
            if (sahipsiz && !bilinenHavuzIdleriRef.current.has(siparis.id)) {
              kuryeZiliCal(
                'Yeni Şube Paketi Hazır! 🏪',
                `${siparis.sube_adi || 'Şube'} — #${siparis.siparis_kodu || siparis.id} kurye bekliyor.`
              );
            }
          }
        }

        bilinenHavuzIdleriRef.current = new Set(liste.map((s) => s.id));
        ilkHavuzYuklendiRef.current = true;
        setHavuzSiparisleri(liste);
        setYukleniyor(false);
      },
      CANLI_POLLING_MS
    );

    // 2. Kuryenin yoldaki aktif şube görevleri
    let aktifGorevAboneligi = () => {};

    if (kuryeId) {
      aktifGorevAboneligi = mariaDbSorguDinle<SubeSiparisi>(
        'sube_siparisleri',
        { alan: 'kurye_id', deger: kuryeId, maks: 25 },
        (hamListe) => {
          const yoldakiler = (hamListe || []).filter((s) => s?.durum === 'yolda');
          setBenimAktifSiparislerim(yoldakiler);
        },
        CANLI_POLLING_MS
      );
    }

    return () => {
      havuzAboneligi();
      aktifGorevAboneligi();
    };
  }, [kuryeId]);

  const teslimEdilenSubeSiparisleri = useMemo(() => {
    const harita = new Map<string, SubeSiparisi>();
    for (const s of tamamlananArsivSube) {
      const anahtar = s.siparis_kodu || s.id;
      if (anahtar) {
        harita.set(anahtar, { ...s, durum: 'teslim_edildi' });
      }
    }
    return Array.from(harita.values());
  }, [tamamlananArsivSube]);

  const aktifSubeSiparisleri = useMemo(() => {
    const harita = new Map<string, SubeSiparisi>();

    for (const siparis of havuzSiparisleri) {
      const sahipsiz = !siparis.kurye_id || siparis.kurye_id === '';
      const benimUzerimde = siparis.kurye_id === kuryeId;
      if (sahipsiz || benimUzerimde) {
        harita.set(siparis.id, siparis);
      }
    }

    for (const siparis of benimAktifSiparislerim) {
      harita.set(siparis.id, siparis);
    }

    return Array.from(harita.values()).sort((a, b) => {
      const aBenim = a.kurye_id === kuryeId ? 0 : 1;
      const bBenim = b.kurye_id === kuryeId ? 0 : 1;
      return aBenim - bBenim;
    });
  }, [havuzSiparisleri, benimAktifSiparislerim, kuryeId]);

  const kabulEt = async (siparisId: string) => {
    return await subeSiparisiKabulEt(siparisId, kuryeId, kuryeAdi, kuryeTelefon);
  };

  const teslimAl = async (siparisId: string, girilenPin?: string) => {
    return await subeSiparisiTeslimAl(siparisId, kuryeId, kuryeAdi, kuryeTelefon, girilenPin);
  };

  const teslimEt = async (
    siparisId: string,
    girilenPin?: string,
    dogrulamaYontemi?: 'pin' | 'qr'
  ) => {
    const siparis = aktifSubeSiparisleri.find(
      (s) => s.id === siparisId || s.siparis_kodu === siparisId
    );
    const hedefId = siparis?.id || siparisId;
    return await subeSiparisiTeslimEt(hedefId, {
      siparisKodu: siparis?.siparis_kodu || hedefId,
      kuryeId,
      kuryeAdi,
      kuryeTelefon,
      tutar: Number(siparis?.toplam_tutar ?? 0),
      girilenPin,
      dogrulamaYontemi
    });
  };

  return {
    aktifSubeSiparisleri,
    teslimEdilenSubeSiparisleri,
    yukleniyor,
    kabulEt,
    teslimAl,
    teslimEt
  };
};
