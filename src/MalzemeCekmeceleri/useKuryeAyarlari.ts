import { useState, useEffect } from 'react';
import { KuryeAyarlari } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeDinle,
  mariaDbBelgeKaydet
} from '@/src/veritabani/MariaDbIstemcisi';

const GENEL_AYARLAR_ID = 'genel_ayarlar';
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

export function kuryeAyarlariniCoz(hamVeri: any): KuryeAyarlari {
  if (!hamVeri || typeof hamVeri !== 'object') {
    return VARSAYILAN_KURYE_AYARLARI;
  }
  const adayMin = Number(
    hamVeri.min_cekim_tutari ??
      hamVeri.minimum_cekim_tutari ??
      hamVeri.min_hakedis_tutari ??
      hamVeri.minCekimTutari ??
      hamVeri.min_cekim ??
      hamVeri.kurye_min_cekim_tutari ??
      hamVeri.kurye_min_cekim
  );
  const minCekim = Number.isFinite(adayMin) && adayMin > 0 ? Math.round(adayMin) : 300;
  return {
    ...VARSAYILAN_KURYE_AYARLARI,
    ...hamVeri,
    min_cekim_tutari: minCekim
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
    const yerelGuncellemeDinle = () => {
      setAyarlar(kuryeAyarlariniGetir());
    };
    window.addEventListener('afyon_kurye_ayarlari_guncellendi', yerelGuncellemeDinle);

    const dinlemeDurdur = mariaDbBelgeDinle<KuryeAyarlari>(
      'genel_ayarlar',
      GENEL_AYARLAR_ID,
      (guncel) => {
        if (guncel) {
          const birlestirilmis = kuryeAyarlariniCoz(guncel);
          setAyarlar(birlestirilmis);
          try {
            localStorage.setItem(YEREL_KURYE_AYARLARI_KEY, JSON.stringify(birlestirilmis));
          } catch {}
        }
      },
      30000
    );

    return () => {
      window.removeEventListener('afyon_kurye_ayarlari_guncellendi', yerelGuncellemeDinle);
      dinlemeDurdur();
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
