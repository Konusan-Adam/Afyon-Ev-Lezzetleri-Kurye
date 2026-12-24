import { useState, useEffect } from 'react';
import { KuryeAyarlari } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeDinle,
  mariaDbBelgeKaydet
} from '@/src/veritabani/MariaDbIstemcisi';

const GENEL_AYARLAR_ID = 'genel_ayarlar';
const HAKEDIS_LIMITLERI_ID = 'hakedis_limitleri';
const YEREL_KURYE_AYARLARI_KEY = 'afyon_kurye_ayarlari_v1';

export const VARSAYILAN_KURYE_AYARLARI: KuryeAyarlari = {
  id: GENEL_AYARLAR_ID,
  taban_ucret: 35,
  km_basi_ucret: 4,
  elektrikli_bonusu: 15,
  yagmurlu_hava_carpani: 1.25,
  gece_vardiyasi_primi: 20,
  ucretsiz_teslimat_aktif: true,
  ucretsiz_teslimat_esigi: 2000,
  min_cekim_tutari: 300
};

function pozitifSayiCoz(deger: unknown): number | null {
  if (deger === null || deger === undefined || typeof deger === 'boolean') {
    return null;
  }
  const sayi = typeof deger === 'string' ? Number(deger.trim().replace(',', '.')) : Number(deger);
  return Number.isFinite(sayi) && sayi > 0 ? Math.round(sayi * 100) / 100 : null;
}

export function kuryeAltLimitiCoz(hamVeri: any): number | null {
  if (!hamVeri || typeof hamVeri !== 'object') return null;
  const adaylar = [
    hamVeri.kuryeAltLimit,
    hamVeri.kurye_alt_limit,
    hamVeri.min_cekim_tutari,
    hamVeri.minimum_cekim_tutari,
    hamVeri.min_hakedis_tutari,
    hamVeri.kurye_min_cekim_tutari
  ];
  for (const aday of adaylar) {
    const cozulen = pozitifSayiCoz(aday);
    if (cozulen !== null) return cozulen;
  }
  return null;
}

export function kuryeAyarlariniCoz(
  hamVeri: any,
  varsayilanMin: number = VARSAYILAN_KURYE_AYARLARI.min_cekim_tutari || 300
): KuryeAyarlari {
  if (!hamVeri || typeof hamVeri !== 'object') {
    return { ...VARSAYILAN_KURYE_AYARLARI, min_cekim_tutari: varsayilanMin };
  }
  const minCekim = kuryeAltLimitiCoz(hamVeri);
  return {
    ...VARSAYILAN_KURYE_AYARLARI,
    ...hamVeri,
    min_cekim_tutari: minCekim !== null ? minCekim : varsayilanMin
  };
}

export function kuryeAyarlariniGetir(): KuryeAyarlari {
  try {
    const kayitli = localStorage.getItem(YEREL_KURYE_AYARLARI_KEY);
    if (kayitli) {
      return kuryeAyarlariniCoz(JSON.parse(kayitli));
    }
  } catch {}
  return VARSAYILAN_KURYE_AYARLARI;
}

export function useKuryeAyarlari() {
  const [ayarlar, setAyarlar] = useState<KuryeAyarlari>(kuryeAyarlariniGetir());

  useEffect(() => {
    let aktif = true;
    let aktifAltLimit: number | null = null;

    const yerelGuncellemeDinle = () => {
      setAyarlar(kuryeAyarlariniGetir());
    };
    window.addEventListener('afyon_kurye_ayarlari_guncellendi', yerelGuncellemeDinle);

    const genelDurdur = mariaDbBelgeDinle<KuryeAyarlari>(
      'genel_ayarlar',
      GENEL_AYARLAR_ID,
      (guncel) => {
        if (!guncel || !aktif) return;
        const genelMin = kuryeAltLimitiCoz(guncel);
        setAyarlar((onceki) => {
          const korunanMin =
            aktifAltLimit ?? genelMin ?? onceki.min_cekim_tutari ?? VARSAYILAN_KURYE_AYARLARI.min_cekim_tutari ?? 300;
          const birlesik: KuryeAyarlari = {
            ...VARSAYILAN_KURYE_AYARLARI,
            ...guncel,
            min_cekim_tutari: korunanMin
          };
          try {
            localStorage.setItem(YEREL_KURYE_AYARLARI_KEY, JSON.stringify(birlesik));
          } catch {}
          return birlesik;
        });
      },
      30000
    );

    const limitDurdur = mariaDbBelgeDinle<Record<string, any>>(
      'genel_ayarlar',
      HAKEDIS_LIMITLERI_ID,
      (limitBelgesi) => {
        if (!limitBelgesi || !aktif) return;
        const cozulenLimit = kuryeAltLimitiCoz(limitBelgesi);
        if (cozulenLimit === null) return;
        aktifAltLimit = cozulenLimit;
        setAyarlar((onceki) => {
          if (onceki.min_cekim_tutari === cozulenLimit) return onceki;
          const birlesik: KuryeAyarlari = {
            ...VARSAYILAN_KURYE_AYARLARI,
            ...onceki,
            min_cekim_tutari: cozulenLimit
          };
          try {
            localStorage.setItem(YEREL_KURYE_AYARLARI_KEY, JSON.stringify(birlesik));
          } catch {}
          return birlesik;
        });
      },
      30000
    );

    return () => {
      aktif = false;
      window.removeEventListener('afyon_kurye_ayarlari_guncellendi', yerelGuncellemeDinle);
      genelDurdur();
      limitDurdur();
    };
  }, []);

  const ayarKaydet = async (yeniAyarlar: KuryeAyarlari) => {
    const tamAyar = { ...VARSAYILAN_KURYE_AYARLARI, ...yeniAyarlar, id: GENEL_AYARLAR_ID };
    setAyarlar(tamAyar);
    try {
      localStorage.setItem(YEREL_KURYE_AYARLARI_KEY, JSON.stringify(tamAyar));
      window.dispatchEvent(new Event('afyon_kurye_ayarlari_guncellendi'));
    } catch {}

    await mariaDbBelgeKaydet('genel_ayarlar', GENEL_AYARLAR_ID, tamAyar, true);
  };

  return { ayarlar, ayarKaydet };
}
