import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CANLI_POLLING_MS,
  mariaDbAktifSiparislerDinle,
  mariaDbKoleksiyonGetir,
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
import { kuryeKimligiEslesiyorMu, siparisSahipsizMi } from './kuryeKimlikServisi';

export const useKuryeSubeSiparisleri = (
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = '',
  moladaMi: boolean = false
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
  const moladaMiRef = useRef<boolean>(moladaMi);
  moladaMiRef.current = moladaMi;

  // Tamamlanan şube siparişleri PHP API üzerinden dinlenir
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

  // Canlı aktif şube siparişleri islem=aktif_siparisler_getir (son_zaman ile) ve arka planda kesintisiz sorgulanır
  useEffect(() => {
    const subeTeslimatUygunMu = (s: any): boolean => {
      const d = String(s?.durum || '').toLowerCase();
      const a = String(s?.asama || '').toLowerCase();
      const t = String(s?.teslimat_tipi || '').toLowerCase();
      const hazir = d === 'teslime_hazir' || d === 'paketlendi' || a === 'teslime_hazir' || a === 'paketlendi';
      const teslimatUygun = !t || t === 'teslimat' || t === 'kurye' || t === 'adrese_teslim' || t === 'paket';
      return hazir && teslimatUygun;
    };

    const dogrudanSubeHavuzunuCek = async () => {
      try {
        const liste = await mariaDbKoleksiyonGetir<SubeSiparisi>('sube_siparisleri', 80, { yetkiliMi: true });
        if (Array.isArray(liste) && liste.length > 0) {
          const hazir = liste.filter(subeTeslimatUygunMu);
          setHavuzSiparisleri(hazir);
          if (kuryeId) {
            const yoldakiler = liste.filter((s) => {
              const d = String(s?.durum || '').toLowerCase();
              const a = String((s as any)?.asama || '').toLowerCase();
              const yoldaMi = d === 'yolda' || d === 'kuryede' || a === 'yolda' || a === 'kuryede';
              return yoldaMi && kuryeKimligiEslesiyorMu(s?.kurye_id, kuryeId, kuryeTelefon);
            });
            setBenimAktifSiparislerim(yoldakiler);
          }
          setYukleniyor(false);
        }
      } catch (err) {
        console.warn('Doğrudan şube sipariş havuzu sorgu uyarısı:', err);
      }
    };

    // İlk anda doğrudan sorgu ile anında havuzu doldur
    dogrudanSubeHavuzunuCek();

    // Açık şube sipariş havuzu kuryeId filtresi olmadan çekilir
    const subeAboneligi = mariaDbAktifSiparislerDinle<SubeSiparisi>(
      { koleksiyon: 'sube_siparisleri', maks: 80 },
      (hamListe) => {
        const hazirHavuz = (hamListe || []).filter(subeTeslimatUygunMu);

        if (ilkHavuzYuklendiRef.current && !moladaMiRef.current) {
          for (const siparis of hazirHavuz) {
            const sahipsiz = siparisSahipsizMi(siparis.kurye_id);
            if (sahipsiz && !bilinenHavuzIdleriRef.current.has(siparis.id)) {
              kuryeZiliCal(
                'Yeni Şube Paketi Hazır! 🏪',
                `${siparis.sube_adi || 'Şube'} — #${siparis.siparis_kodu || siparis.id} kurye bekliyor.`
              );
            }
          }
        }

        bilinenHavuzIdleriRef.current = new Set(hazirHavuz.map((s) => s.id));
        ilkHavuzYuklendiRef.current = true;
        setHavuzSiparisleri(hazirHavuz);

        if (kuryeId) {
          const yoldakiler = (hamListe || []).filter((s) => {
            const d = String(s?.durum || '').toLowerCase();
            const a = String((s as any)?.asama || '').toLowerCase();
            const yoldaMi = d === 'yolda' || d === 'kuryede' || a === 'yolda' || a === 'kuryede';
            return yoldaMi && kuryeKimligiEslesiyorMu(s?.kurye_id, kuryeId, kuryeTelefon);
          });
          setBenimAktifSiparislerim(yoldakiler);
        } else {
          setBenimAktifSiparislerim([]);
        }

        setYukleniyor(false);
      },
      CANLI_POLLING_MS
    );

    const yerelOlayDinle = () => {
      dogrudanSubeHavuzunuCek();
    };

    window.addEventListener('afyon_siparis_durum_degisti', yerelOlayDinle);
    window.addEventListener('afyon_siparis_eklendi', yerelOlayDinle);

    return () => {
      subeAboneligi();
      window.removeEventListener('afyon_siparis_durum_degisti', yerelOlayDinle);
      window.removeEventListener('afyon_siparis_eklendi', yerelOlayDinle);
    };
  }, [kuryeId, kuryeTelefon]);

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
      const sahipsiz = siparisSahipsizMi(siparis.kurye_id);
      const benimUzerimde = kuryeKimligiEslesiyorMu(siparis.kurye_id, kuryeId, kuryeTelefon);
      if (sahipsiz || benimUzerimde) {
        harita.set(siparis.id, siparis);
      }
    }

    for (const siparis of benimAktifSiparislerim) {
      harita.set(siparis.id, siparis);
    }

    return Array.from(harita.values()).sort((a, b) => {
      const aBenim = kuryeKimligiEslesiyorMu(a.kurye_id, kuryeId, kuryeTelefon) ? 0 : 1;
      const bBenim = kuryeKimligiEslesiyorMu(b.kurye_id, kuryeId, kuryeTelefon) ? 0 : 1;
      return aBenim - bBenim;
    });
  }, [havuzSiparisleri, benimAktifSiparislerim, kuryeId, kuryeTelefon]);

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
