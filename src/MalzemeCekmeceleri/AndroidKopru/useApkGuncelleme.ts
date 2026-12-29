import { useCallback, useEffect, useRef, useState } from 'react';
import {
  androidApkGuncelleIndirVeKur,
  androidOrtamiMi,
  androidUygulamaSurumuGetir
} from './AndroidKopruServisi';
import { apkKaynakAyarlariniGetir } from './ApkKaynakAyarServisi';
import {
  uzakApkSurumuAra,
  type ApkMetaBilgisi,
  type YeniApkSurumBilgisi
} from './GitHubApkKaynagi';

export type { ApkMetaBilgisi, YeniApkSurumBilgisi };

const OTOMATIK_KONTROL_ARALIGI_MS = 5 * 60 * 1000;

export function useApkGuncelleme() {
  const [guncellemeVar, setGuncellemeVar] = useState(false);
  const [yeniSurumBilgisi, setYeniSurumBilgisi] = useState<YeniApkSurumBilgisi | null>(null);
  const [yerelSurumBilgisi, setYerelSurumBilgisi] = useState<{
    surumAdi: string;
    surumKodu: number;
  }>(() => {
    const native = androidUygulamaSurumuGetir();
    return {
      surumAdi: native?.surumAdi || '1.0.32',
      surumKodu: Number(native?.surumKodu || 0)
    };
  });
  const [kontrolEdiliyor, setKontrolEdiliyor] = useState(false);
  const [indiriliyor, setIndiriliyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');
  const [kapatildi, setKapatildi] = useState(false);
  const sonKontrolZamaniRef = useRef<number>(0);

  const guncellemeKontrolEt = useCallback(
    async (secenekler?: { manuel?: boolean }): Promise<{
      guncellemeVar: boolean;
      surum?: YeniApkSurumBilgisi | null;
      yerelSurum: string;
    }> => {
      // Yalnızca Android APK (WebView) ortamında güncelleme denetimi yapılır; web tarayıcı önizlemesinde devre dışıdır.
      if (!androidOrtamiMi()) {
        return {
          guncellemeVar: false,
          surum: null,
          yerelSurum: yerelSurumBilgisi.surumAdi
        };
      }

      const simdi = Date.now();
      const manuel = Boolean(secenekler?.manuel);
      if (!manuel && simdi - sonKontrolZamaniRef.current < OTOMATIK_KONTROL_ARALIGI_MS) {
        return {
          guncellemeVar,
          surum: yeniSurumBilgisi,
          yerelSurum: yerelSurumBilgisi.surumAdi
        };
      }
      sonKontrolZamaniRef.current = simdi;
      setKontrolEdiliyor(true);
      setHataMesaji('');
      if (manuel) {
        setKapatildi(false);
      }

      let guncelYerelSurum = yerelSurumBilgisi.surumAdi;
      try {
        let yerelMeta: ApkMetaBilgisi | null = null;
        try {
          const yerelYanit = await fetch('./apk-meta.json', { cache: 'no-store' });
          if (yerelYanit.ok) {
            yerelMeta = await yerelYanit.json();
          }
        } catch {
          // Yerel meta okunamazsa native köprü bilgisi kullanılır
        }

        const nativeBilgi = androidUygulamaSurumuGetir();
        const yerelKod = Number(nativeBilgi?.surumKodu || yerelMeta?.versionCode || 0);
        const yerelSurum = String(nativeBilgi?.surumAdi || yerelMeta?.version || '1.0.32');
        const yerelZaman = Number(yerelMeta?.builtTimestamp || 0);
        guncelYerelSurum = yerelSurum;
        setYerelSurumBilgisi({ surumAdi: yerelSurum, surumKodu: yerelKod });

        const ayarlar = await apkKaynakAyarlariniGetir();
        const bulunan = await uzakApkSurumuAra(ayarlar, {
          yerelKod,
          yerelSurum,
          yerelZaman
        });

        if (bulunan) {
          setYeniSurumBilgisi(bulunan);
          setGuncellemeVar(true);
          return { guncellemeVar: true, surum: bulunan, yerelSurum };
        }

        setGuncellemeVar(false);
        return { guncellemeVar: false, surum: null, yerelSurum };
      } catch {
        setGuncellemeVar(false);
        return { guncellemeVar: false, surum: null, yerelSurum: guncelYerelSurum };
      } finally {
        setKontrolEdiliyor(false);
      }
    },
    [guncellemeVar, yeniSurumBilgisi, yerelSurumBilgisi.surumAdi]
  );

  useEffect(() => {
    guncellemeKontrolEt();
  }, [guncellemeKontrolEt]);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return;
    const odaklanincaKontrolEt = () => {
      if (document.visibilityState === 'visible') {
        guncellemeKontrolEt();
      }
    };
    const periyodik = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        guncellemeKontrolEt();
      }
    }, OTOMATIK_KONTROL_ARALIGI_MS);
    document.addEventListener('visibilitychange', odaklanincaKontrolEt);
    window.addEventListener('focus', odaklanincaKontrolEt);
    return () => {
      window.clearInterval(periyodik);
      document.removeEventListener('visibilitychange', odaklanincaKontrolEt);
      window.removeEventListener('focus', odaklanincaKontrolEt);
    };
  }, [guncellemeKontrolEt]);

  const simdiGuncelle = useCallback(() => {
    if (!yeniSurumBilgisi?.indirmeAdresi) return;
    setIndiriliyor(true);
    setHataMesaji('');

    try {
      const nativeBasladi = androidApkGuncelleIndirVeKur(yeniSurumBilgisi.indirmeAdresi);
      if (!nativeBasladi && typeof document !== 'undefined') {
        const baglanti = document.createElement('a');
        baglanti.href = yeniSurumBilgisi.indirmeAdresi;
        baglanti.download = 'afyon-kurye.apk';
        baglanti.rel = 'noopener noreferrer';
        document.body.appendChild(baglanti);
        baglanti.click();
        document.body.removeChild(baglanti);
      }
    } catch (hata: any) {
      setHataMesaji(hata?.message || 'Güncelleme başlatılamadı.');
    } finally {
      setTimeout(() => setIndiriliyor(false), 3000);
    }
  }, [yeniSurumBilgisi]);

  const uyariyiKapat = useCallback(() => {
    setKapatildi(true);
  }, []);

  return {
    guncellemeVar: guncellemeVar && !kapatildi,
    yeniSurumBilgisi,
    yerelSurumBilgisi,
    kontrolEdiliyor,
    indiriliyor,
    hataMesaji,
    simdiGuncelle,
    uyariyiKapat,
    yenidenKontrolEt: guncellemeKontrolEt
  };
}
