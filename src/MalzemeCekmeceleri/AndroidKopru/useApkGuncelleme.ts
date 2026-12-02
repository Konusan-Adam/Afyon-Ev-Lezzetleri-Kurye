import { useCallback, useEffect, useState } from 'react';
import {
  androidApkGuncelleIndirVeKur,
  androidUygulamaSurumuGetir
} from './AndroidKopruServisi';
import { apkKaynakAyarlariniGetir } from './ApkKaynakAyarServisi';
import {
  uzakApkSurumuAra,
  type ApkMetaBilgisi,
  type YeniApkSurumBilgisi
} from './GitHubApkKaynagi';

export type { ApkMetaBilgisi, YeniApkSurumBilgisi };

export function useApkGuncelleme() {
  const [guncellemeVar, setGuncellemeVar] = useState(false);
  const [yeniSurumBilgisi, setYeniSurumBilgisi] = useState<YeniApkSurumBilgisi | null>(null);
  const [kontrolEdiliyor, setKontrolEdiliyor] = useState(false);
  const [indiriliyor, setIndiriliyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');
  const [kapatildi, setKapatildi] = useState(false);

  const guncellemeKontrolEt = useCallback(async () => {
    setKontrolEdiliyor(true);
    setHataMesaji('');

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
      const yerelSurum = String(nativeBilgi?.surumAdi || yerelMeta?.version || '1.0.0');
      const yerelZaman = Number(yerelMeta?.builtTimestamp || 0);

      const ayarlar = await apkKaynakAyarlariniGetir();
      const bulunan = await uzakApkSurumuAra(ayarlar, {
        yerelKod,
        yerelSurum,
        yerelZaman
      });

      if (bulunan) {
        setYeniSurumBilgisi(bulunan);
        setGuncellemeVar(true);
        return;
      }

      setGuncellemeVar(false);
    } catch {
      setGuncellemeVar(false);
    } finally {
      setKontrolEdiliyor(false);
    }
  }, []);

  useEffect(() => {
    guncellemeKontrolEt();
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
    kontrolEdiliyor,
    indiriliyor,
    hataMesaji,
    simdiGuncelle,
    uyariyiKapat,
    yenidenKontrolEt: guncellemeKontrolEt
  };
}
