import React from 'react';
import {
  UYGULAMA_KIMLIGI,
  sistemHatasiBildir
} from '@/src/MalzemeCekmeceleri/SistemDurumu/sistemDurumuServisi';
import { BakimEkrani } from './BakimEkrani';

interface HataSiniriProps {
  children: React.ReactNode;
}

interface HataSiniriDurumu {
  hataVar: boolean;
  hataKodu: string;
}

export class HataSiniri extends React.Component<HataSiniriProps, HataSiniriDurumu> {
  constructor(props: HataSiniriProps) {
    super(props);
    this.state = {
      hataVar: false,
      hataKodu: ''
    };
  }

  static getDerivedStateFromError(): HataSiniriDurumu {
    return {
      hataVar: true,
      hataKodu: 'REACT_ERROR_BOUNDARY'
    };
  }

  componentDidCatch(hata: Error, bilgi: React.ErrorInfo): void {
    console.error('[Uygulama Hata Sınırı]:', hata, bilgi?.componentStack);
    const mesaj = String(hata?.message || 'Beklenmeyen bir uygulama hatası oluştu.');
    const kaynak = String(
      bilgi?.componentStack?.trim().split('\n')[0]?.trim() ||
        (typeof window !== 'undefined' ? window.location.pathname : 'ErrorBoundary')
    );

    void sistemHatasiBildir({
      hata_kodu: 'REACT_ERROR_BOUNDARY',
      mesaj,
      kaynak,
      uygulama: UYGULAMA_KIMLIGI
    });
  }

  sayfayiYenile = () => {
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  oturumuSifirlaVeYenile = () => {
    try {
      localStorage.removeItem('afyon_oturum_kullanici');
      localStorage.removeItem('afyon_aktif_kullanici_v1');
      localStorage.removeItem('afyon_kurye_secili_zil_v1');
    } catch {
      // Yoksay
    }
    this.sayfayiYenile();
  };

  render() {
    if (this.state.hataVar) {
      return (
        <BakimEkrani
          mod="hata"
          hataKodu={this.state.hataKodu}
          onYenile={this.sayfayiYenile}
          onOturumuSifirla={this.oturumuSifirlaVeYenile}
        />
      );
    }

    return this.props.children;
  }
}
