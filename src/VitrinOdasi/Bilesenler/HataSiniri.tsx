import React from 'react';
import { AlertTriangle, RotateCcw, LogOut } from 'lucide-react';

interface HataSiniriProps {
  children: React.ReactNode;
}

interface HataSiniriDurumu {
  hataVar: boolean;
  hataMesaji: string;
}

export class HataSiniri extends React.Component<HataSiniriProps, HataSiniriDurumu> {
  constructor(props: HataSiniriProps) {
    super(props);
    this.state = {
      hataVar: false,
      hataMesaji: ''
    };
  }

  static getDerivedStateFromError(hata: Error): HataSiniriDurumu {
    return {
      hataVar: true,
      hataMesaji: hata?.message || 'Beklenmeyen bir uygulama hatası oluştu.'
    };
  }

  componentDidCatch(hata: Error, bilgi: React.ErrorInfo): void {
    console.error('[Uygulama Hata Sınırı]:', hata, bilgi?.componentStack);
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
        <div className="min-h-dvh bg-[#0C020E] text-gray-100 font-sans flex items-center justify-center p-5">
          <div className="w-full max-w-md bg-[#180A1F] border-2 border-[#4B1D55] rounded-3xl p-6 text-center space-y-4 shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 mx-auto flex items-center justify-center">
              <AlertTriangle className="w-7 h-7 text-rose-400" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-sans text-lg font-black text-white">
                Geçici Bir Teknik Aksaklık Oluştu
              </h1>
              <p className="text-xs text-purple-200/80 leading-relaxed">
                Ekran görüntülenirken beklenmeyen bir sorun yaşandı. Sayfayı yenileyerek kaldığınız
                yerden devam edebilirsiniz.
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#110415] border border-[#3E1646] text-[11px] text-rose-200/90 break-words">
              {this.state.hataMesaji}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={this.sayfayiYenile}
                className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#180A1F] font-black text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Sayfayı Yenile</span>
              </button>
              <button
                type="button"
                onClick={this.oturumuSifirlaVeYenile}
                className="py-2.5 px-4 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Oturumu Sıfırla</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
