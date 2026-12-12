import { useState, useEffect, useCallback, useRef } from 'react';
import { limit, where } from 'firebase/firestore';
import { canliFirebaseAktifMi } from '@/src/veritabani/FirebaseIstemcisi';
import { mariaDbSorguDinle, mariaDbSorgula } from '@/src/veritabani/MariaDbIstemcisi';
import { yerelSiparisleriGetir } from '@/src/MalzemeCekmeceleri/useMusteriSiparisleri';
import { siparisIptalEt } from '@/src/MalzemeCekmeceleri/MutfakYonetimi/siparisIptalIslemleri';
import {
  kuryePaketiUzerineAl,
  kuryePaketiTeslimAldi,
  kuryePinDogrulaVeTeslimEt,
  kuryeZamanAsimiKontrolEt
} from './KuryePinServisi';
import { guvenliSorguDinle } from './GuvenliFirestoreYardimcisi';
import { yerelTamamlananSiparisleriGetir } from './YerelHakedisDeposu';

export const useKuryeCanliPaketler = (
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = ''
) => {
  const [paketler, setPaketler] = useState<any[]>([]);
  const [yukleniyor, setYukleniyor] = useState(true);

  const aktifHavuzRef = useRef<any[]>([]);
  const kuryeSiparisleriRef = useRef<any[]>([]);
  const tamamlananArsivRef = useRef<any[]>([]);

  const listeleriBirlestir = useCallback(() => {
    const harita = new Map<string, any>();

    yerelSiparisleriGetir().forEach((s) => {
      const kod = s.siparis_kodu || s.siparisKodu || s.id;
      if (kod) harita.set(kod, s);
    });

    yerelTamamlananSiparisleriGetir().forEach((s) => {
      if (s?.kaynak_koleksiyon === 'sube_siparisleri' || s?.sube_id) return;
      const kod = s.siparis_kodu || s.siparisKodu || s.id;
      if (kod) {
        const onceki = harita.get(kod) || {};
        harita.set(kod, { ...onceki, ...s, durum: 'teslim_edildi', asama: 'teslim_edildi' });
      }
    });

    for (const fbSip of [...aktifHavuzRef.current, ...kuryeSiparisleriRef.current]) {
      const kod = fbSip.siparis_kodu || fbSip.siparisKodu || fbSip.id;
      if (kod) {
        const onceki = harita.get(kod) || {};
        harita.set(kod, { ...onceki, ...fbSip });
      }
    }

    for (const tSip of tamamlananArsivRef.current) {
      if (tSip?.kaynak_koleksiyon === 'sube_siparisleri' || tSip?.sube_id) continue;
      const durumKucuk = String(tSip?.durum || '').toLowerCase();
      if (durumKucuk === 'iptal' || durumKucuk === 'iptal_edildi') continue;
      const kod = tSip.siparis_kodu || tSip.siparisKodu || tSip.id;
      if (kod) {
        const onceki = harita.get(kod) || {};
        harita.set(kod, {
          ...onceki,
          ...tSip,
          durum: 'teslim_edildi',
          asama: 'teslim_edildi'
        });
      }
    }

    setPaketler(Array.from(harita.values()));
    setYukleniyor(false);
  }, []);

  const tamamlananArsiviCek = useCallback(async () => {
    if (!kuryeId) return;
    const liste = await mariaDbSorgula<any>('tamamlanan_siparisler', {
      alan: 'kurye_id',
      deger: kuryeId,
      maks: 50
    });
    tamamlananArsivRef.current = liste;
    listeleriBirlestir();
  }, [kuryeId, listeleriBirlestir]);

  useEffect(() => {
    listeleriBirlestir();

    let aktifHavuzAbonelik = () => {};
    let kuryeSiparisAbonelik = () => {};
    let tamamlananAbonelik = () => {};

    if (kuryeId) {
      tamamlananAbonelik = mariaDbSorguDinle<any>(
        'tamamlanan_siparisler',
        { alan: 'kurye_id', deger: kuryeId, maks: 50 },
        (liste) => {
          tamamlananArsivRef.current = liste;
          listeleriBirlestir();
        },
        20000
      );
    }

    if (canliFirebaseAktifMi()) {
      aktifHavuzAbonelik = guvenliSorguDinle<any>(
        'siparisler',
        [where('durum', 'in', ['paketlendi', 'yolda']), limit(40)],
        (liste) => {
          aktifHavuzRef.current = liste;
          listeleriBirlestir();
        }
      );

      if (kuryeId) {
        kuryeSiparisAbonelik = guvenliSorguDinle<any>(
          'siparisler',
          [where('kurye_id', '==', kuryeId), limit(40)],
          (liste) => {
            kuryeSiparisleriRef.current = liste;
            listeleriBirlestir();
          }
        );
      }
    }

    // Sadece elde `kurye_geliyor` aşamasında paket varsa 5 dk zaman aşımını kontrol et (boş sorgu atmaz)
    const zamanAsimiInterval = setInterval(() => {
      const bekleyenAdayVarMi = [...aktifHavuzRef.current, ...kuryeSiparisleriRef.current].some(
        (s) => s?.asama === 'kurye_geliyor' && !s?.kurye_teslim_aldi_mi && s?.kurye_alis_zamani
      );
      if (bekleyenAdayVarMi) {
        kuryeZamanAsimiKontrolEt([...aktifHavuzRef.current, ...kuryeSiparisleriRef.current]);
      }
    }, 30000);

    const yerelDurumDinle = () => {
      listeleriBirlestir();
    };
    const hakedisDinle = () => {
      tamamlananArsiviCek();
    };

    window.addEventListener('afyon_siparis_durum_degisti', yerelDurumDinle);
    window.addEventListener('afyon_siparis_eklendi', yerelDurumDinle);
    window.addEventListener('afyon_hakedis_guncellendi', hakedisDinle);

    return () => {
      clearInterval(zamanAsimiInterval);
      aktifHavuzAbonelik();
      kuryeSiparisAbonelik();
      tamamlananAbonelik();
      window.removeEventListener('afyon_siparis_durum_degisti', yerelDurumDinle);
      window.removeEventListener('afyon_siparis_eklendi', yerelDurumDinle);
      window.removeEventListener('afyon_hakedis_guncellendi', hakedisDinle);
    };
  }, [kuryeId, listeleriBirlestir, tamamlananArsiviCek]);

  const paketiAl = async (siparisId: string, tahminiDakika: number = 15) => {
    const sonuc = await kuryePaketiUzerineAl(siparisId, kuryeId, kuryeAdi, kuryeTelefon, tahminiDakika);
    listeleriBirlestir();
    return sonuc;
  };

  const paketiTeslimAldiBildir = async (siparisId: string) => {
    const sonuc = await kuryePaketiTeslimAldi(siparisId, kuryeId);
    listeleriBirlestir();
    return sonuc;
  };

  const teslimEt = async (
    siparisKodu: string,
    pin: string,
    dogrulamaYontemi?: 'pin' | 'qr'
  ) => {
    const sonuc = await kuryePinDogrulaVeTeslimEt(siparisKodu, pin, dogrulamaYontemi);
    listeleriBirlestir();
    return sonuc;
  };

  const paketiIptalEt = async (siparisId: string, gerekce: string, detayNot?: string) => {
    const basarili = await siparisIptalEt(siparisId, gerekce, detayNot, 'kurye', undefined, {
      kuryeId,
      kuryeAdi,
      kuryeTelefon
    });
    listeleriBirlestir();
    return basarili
      ? { basarili: true, mesaj: 'Sipariş kurye tarafından iptal edildi ve zaman damgasıyla kaydedildi.' }
      : { basarili: false, mesaj: 'Sipariş iptal edilemedi.' };
  };

  const aktifPaketler = paketler.filter((p) => {
    const durum = (p.durum || '').toLowerCase();
    const asama = (p.asama || '').toLowerCase();

    const hazirMi =
      durum === 'paketlendi' ||
      durum === 'yolda' ||
      asama === 'paketlendi' ||
      asama === 'kurye_geliyor' ||
      asama === 'kuryede';

    const tamamlandiMi =
      durum === 'teslim_edildi' ||
      durum === 'iptal' ||
      durum === 'iptal_edildi' ||
      asama === 'teslim_edildi' ||
      asama === 'iptal' ||
      asama === 'iptal_edildi';

    if (!hazirMi || tamamlandiMi) return false;

    const sahipsiz = !p.kurye_id || p.kurye_id === '';
    const benimUzerimde = p.kurye_id === kuryeId;
    return sahipsiz || benimUzerimde;
  });

  const teslimEdilenler = paketler.filter((p) => {
    const tamamlandi = p.asama === 'teslim_edildi' || p.durum === 'teslim_edildi';
    return tamamlandi && p.kurye_id === kuryeId;
  });

  return { paketler, aktifPaketler, teslimEdilenler, yukleniyor, paketiAl, paketiTeslimAldiBildir, teslimEt, paketiIptalEt };
};
