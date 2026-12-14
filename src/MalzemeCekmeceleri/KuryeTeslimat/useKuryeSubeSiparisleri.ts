import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { db, canliFirebaseAktifMi } from '@/src/veritabani/FirebaseIstemcisi';
import { firestoreHatasiniYonet, IslemTipi } from '@/src/veritabani/FirebaseHataYoneticisi';
import { mariaDbSorguDinle, mariaDbSorgula } from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeZiliCal } from './KuryeZilServisi';
import {
  SubeSiparisi,
  subeSiparisiKabulEt,
  subeSiparisiTeslimAl,
  subeSiparisiTeslimEt
} from './SubeSiparisServisi';
import { yerelTamamlananSiparisleriGetir } from './YerelHakedisDeposu';

function yetkiHatasiMi(hata: unknown): boolean {
  if (!hata) return false;
  const mesaj = hata instanceof Error ? hata.message : String(hata);
  return (
    mesaj.includes('permission') ||
    mesaj.includes('insufficient') ||
    (hata as any)?.code === 'permission-denied'
  );
}
function yetkiHatasiniGunlugle(hata: unknown, yol: string): void {
  if (!yetkiHatasiMi(hata)) return;
  try {
    firestoreHatasiniYonet(hata, IslemTipi.LIST, yol);
  } catch {
    // Loglandı, snapshot dinleyicisi çökertilmez
  }
}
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

  // Tamamlanan şube siparişleri MariaDB üzerinden dinlenir (Firestore teslim_edildi dinleyicisi açılmaz)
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

  // Canlı aktif şube siparişleri Firestore'da dinlenir
  useEffect(() => {
    if (!canliFirebaseAktifMi()) {
      setHavuzSiparisleri([]);
      setBenimAktifSiparislerim([]);
      setYukleniyor(false);
      return;
    }

    const subeSiparisKoleksiyonu = collection(db, 'sube_siparisleri');

    // 1. Kurye Havuzu: teslimat_tipi == 'teslimat' ve durum == 'teslime_hazir'
    const havuzSorgusu = query(
      subeSiparisKoleksiyonu,
      where('teslimat_tipi', '==', 'teslimat'),
      where('durum', '==', 'teslime_hazir'),
      limit(30)
    );

    const havuzAboneligi = onSnapshot(
      havuzSorgusu,
      (snap) => {
        const liste = snap.docs.map((d) => ({
          id: d.id,
          ...d.data()
        })) as SubeSiparisi[];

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
      (hata) => {
        setYukleniyor(false);
        yetkiHatasiniGunlugle(hata, 'sube_siparisleri');
        console.warn('Şube sipariş havuzu dinleme hatası:', hata);
      }
    );

    // 2. Kuryenin yoldaki aktif şube görevleri (teslime_hazir zaten havuzSorgusu ile gelir)
    let aktifGorevAboneligi = () => {};

    if (kuryeId) {
      const aktifGorevSorgusu = query(
        subeSiparisKoleksiyonu,
        where('kurye_id', '==', kuryeId),
        where('durum', '==', 'yolda'),
        limit(20)
      );

      aktifGorevAboneligi = onSnapshot(
        aktifGorevSorgusu,
        (snap) => {
          const liste = snap.docs.map((d) => ({
            id: d.id,
            ...d.data()
          })) as SubeSiparisi[];
          setBenimAktifSiparislerim(liste);
        },
        (hata) => {
          yetkiHatasiniGunlugle(hata, 'sube_siparisleri');
          console.warn('Aktif şube görevleri dinleme hatası:', hata);
        }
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
