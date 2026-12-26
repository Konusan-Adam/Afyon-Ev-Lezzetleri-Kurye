import React, { useEffect, useState } from 'react';
import {
  UYGULAMA_KIMLIGI,
  sistemHatasiBildir,
  useSistemDurumu
} from '@/src/MalzemeCekmeceleri/SistemDurumu/sistemDurumuServisi';
import { BakimEkrani } from './BakimEkrani';

interface SistemDurumuKapisiProps {
  children: React.ReactNode;
}

function yoksayilacakHataMi(mesaj: string): boolean {
  const kucuk = mesaj.toLowerCase();
  return (
    kucuk.includes('resizeobserver loop') ||
    kucuk === 'script error.' ||
    kucuk.includes('script error')
  );
}

export const SistemDurumuKapisi: React.FC<SistemDurumuKapisiProps> = ({
  children
}) => {
  const { bakimModuAktif, baslik, mesaj, tahminiSure } = useSistemDurumu();
  const [pencereHatasi, setPencereHatasi] = useState<{
    var: boolean;
    hataKodu: string;
  }>({ var: false, hataKodu: '' });

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const hataDinleyici = (olay: ErrorEvent) => {
      // Yalnızca gerçek JS çalışma zamanı hatalarını yakala (kırık görsel vb. kaynak hatalarını yoksay)
      if (olay.target && olay.target !== window) return;

      const hataMesaji = String(
        olay.error?.message || olay.message || 'Beklenmeyen ekran hatası'
      ).trim();

      if (!hataMesaji || yoksayilacakHataMi(hataMesaji)) {
        return;
      }

      const kaynakKonumu = [
        olay.filename || window.location.pathname || 'window.error',
        olay.lineno ? `:${olay.lineno}` : '',
        olay.colno ? `:${olay.colno}` : ''
      ].join('');

      const hataKodu = 'WINDOW_ERROR';
      void sistemHatasiBildir({
        hata_kodu: hataKodu,
        mesaj: hataMesaji,
        kaynak: kaynakKonumu,
        uygulama: UYGULAMA_KIMLIGI
      });

      setPencereHatasi({ var: true, hataKodu });
    };

    window.addEventListener('error', hataDinleyici);
    return () => {
      window.removeEventListener('error', hataDinleyici);
    };
  }, []);

  const sayfayiYenile = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  const oturumuSifirlaVeYenile = () => {
    try {
      localStorage.removeItem('afyon_oturum_kullanici');
      localStorage.removeItem('afyon_aktif_kullanici_v1');
      localStorage.removeItem('afyon_kurye_secili_zil_v1');
    } catch {
      // Yoksay
    }
    sayfayiYenile();
  };

  if (bakimModuAktif) {
    return (
      <BakimEkrani
        mod="bakim"
        baslik={baslik || undefined}
        mesaj={mesaj || undefined}
        tahminiSure={tahminiSure || undefined}
        onYenile={sayfayiYenile}
      />
    );
  }

  if (pencereHatasi.var) {
    return (
      <BakimEkrani
        mod="hata"
        hataKodu={pencereHatasi.hataKodu}
        onYenile={sayfayiYenile}
        onOturumuSifirla={oturumuSifirlaVeYenile}
      />
    );
  }

  return <>{children}</>;
};
