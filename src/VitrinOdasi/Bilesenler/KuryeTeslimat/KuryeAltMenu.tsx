import React, { useEffect, useRef, useState } from 'react';
import { Bike, CheckCircle2, Settings, Wallet } from 'lucide-react';

export type KuryeSekmeTipi = 'aktif_paketler' | 'gecmis' | 'kazanc' | 'sozlesmeler';

export interface KuryeAltMenuProps {
  aktifSekme: KuryeSekmeTipi;
  onSekmeDegistir: (sekme: KuryeSekmeTipi) => void;
  aktifPaketSayisi: number;
  teslimEdilenSayisi: number;
  ayarlarAcik: boolean;
  onAyarlarAc: () => void;
  ayarlarUyarisi?: boolean;
}

export const KuryeAltMenu: React.FC<KuryeAltMenuProps> = ({
  aktifSekme,
  onSekmeDegistir,
  aktifPaketSayisi,
  teslimEdilenSayisi,
  ayarlarAcik,
  onAyarlarAc,
  ayarlarUyarisi = false
}) => {
  const [gorunur, setGorunur] = useState(true);
  const sonKaydirmaYRef = useRef<number>(0);

  // Sekme değiştiğinde alt menü her zaman görünür olsun
  useEffect(() => {
    setGorunur(true);
  }, [aktifSekme, ayarlarAcik]);

  // Yukarı kaydırırken görünür, aşağı kaydırırken gizlenir
  useEffect(() => {
    if (typeof window === 'undefined') return;

    sonKaydirmaYRef.current = window.scrollY;
    let islemde = false;

    const kaydirmaDinle = () => {
      if (islemde) return;
      islemde = true;

      window.requestAnimationFrame(() => {
        const guncelY = window.scrollY;
        const fark = guncelY - sonKaydirmaYRef.current;
        const kaydirilabilirMi =
          document.documentElement.scrollHeight > window.innerHeight + 24;
        const sayfaDibindeMi =
          window.innerHeight + guncelY >= document.documentElement.scrollHeight - 24;

        if (!kaydirilabilirMi || guncelY <= 36 || sayfaDibindeMi) {
          setGorunur(true);
        } else if (fark > 8 && guncelY > 56) {
          setGorunur(false);
        } else if (fark < -6) {
          setGorunur(true);
        }

        sonKaydirmaYRef.current = guncelY;
        islemde = false;
      });
    };

    window.addEventListener('scroll', kaydirmaDinle, { passive: true });
    return () => {
      window.removeEventListener('scroll', kaydirmaDinle);
    };
  }, []);

  const ogeler: Array<{
    id: KuryeSekmeTipi | 'ayarlar';
    etiket: string;
    ikon: React.ReactNode;
    rozet?: number;
    rozetRenk?: string;
    uyariNoktasi?: boolean;
  }> = [
    {
      id: 'aktif_paketler',
      etiket: 'Dağıtım',
      ikon: <Bike className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />,
      rozet: aktifPaketSayisi,
      rozetRenk: 'bg-amber-400 text-[#180A1F]'
    },
    {
      id: 'gecmis',
      etiket: 'Teslimat',
      ikon: <CheckCircle2 className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />,
      rozet: teslimEdilenSayisi,
      rozetRenk: 'bg-emerald-400 text-[#0B1E16]'
    },
    {
      id: 'kazanc',
      etiket: 'Cüzdan',
      ikon: <Wallet className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />
    },
    {
      id: 'ayarlar',
      etiket: 'Ayarlar',
      ikon: <Settings className="w-[18px] h-[18px] sm:w-4 sm:h-4 shrink-0" />,
      uyariNoktasi: ayarlarUyarisi
    }
  ];

  return (
    <nav
      aria-label="Kurye Alt Menü"
      className={`fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-40 transition-all duration-300 ease-out ${
        gorunur
          ? 'translate-y-0 opacity-100'
          : 'translate-y-[140%] opacity-0 pointer-events-none'
      }`}
    >
      <div className="bg-[#180A1F]/95 backdrop-blur-xl border border-[#4B1D55] rounded-2xl p-1.5 shadow-2xl shadow-black/70 grid grid-cols-4 gap-1">
        {ogeler.map((oge) => {
          const secili =
            oge.id === 'ayarlar'
              ? ayarlarAcik || aktifSekme === 'sozlesmeler'
              : !ayarlarAcik && aktifSekme === oge.id;

          return (
            <button
              key={oge.id}
              type="button"
              onClick={() => {
                if (oge.id === 'ayarlar') {
                  onAyarlarAc();
                } else {
                  onSekmeDegistir(oge.id);
                }
              }}
              className={`relative flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 py-2 px-1.5 sm:px-2.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                secili
                  ? 'bg-gradient-to-r from-[#6D237A] to-[#4E1659] text-white border border-amber-400/40 shadow-md shadow-purple-950/60'
                  : 'text-purple-200/75 hover:text-white hover:bg-[#260F2E] border border-transparent'
              }`}
            >
              <span className={`relative inline-flex ${secili ? 'text-amber-300' : 'text-purple-300'}`}>
                {oge.ikon}
                {typeof oge.rozet === 'number' && oge.rozet > 0 && (
                  <span
                    className={`sm:hidden absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-black leading-none flex items-center justify-center border border-[#180A1F] ${
                      oge.rozetRenk || 'bg-amber-400 text-black'
                    }`}
                  >
                    {oge.rozet > 99 ? '99+' : oge.rozet}
                  </span>
                )}
                {oge.uyariNoktasi && (
                  <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-amber-400 border border-[#180A1F]" />
                )}
              </span>

              <span className="truncate leading-tight">{oge.etiket}</span>

              {typeof oge.rozet === 'number' && oge.rozet > 0 && (
                <span
                  className={`hidden sm:inline-flex px-1.5 py-0.5 rounded-full text-[10px] font-black leading-none ${
                    oge.rozetRenk || 'bg-amber-400 text-black'
                  }`}
                >
                  {oge.rozet > 99 ? '99+' : oge.rozet}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
