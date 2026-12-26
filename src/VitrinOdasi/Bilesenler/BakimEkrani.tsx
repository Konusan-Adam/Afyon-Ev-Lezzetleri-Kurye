import React from 'react';
import { Wrench, Clock, RotateCcw, LogOut, ShieldCheck } from 'lucide-react';

export interface BakimEkraniProps {
  baslik?: string;
  mesaj?: string;
  tahminiSure?: string;
  hataKodu?: string;
  mod?: 'bakim' | 'hata';
  onYenile?: () => void;
  onOturumuSifirla?: () => void;
}

export const BakimEkrani: React.FC<BakimEkraniProps> = ({
  baslik,
  mesaj,
  tahminiSure,
  hataKodu,
  mod = 'bakim',
  onYenile,
  onOturumuSifirla
}) => {
  const hataModuMu = mod === 'hata';
  const gosterilenBaslik =
    baslik ||
    (hataModuMu
      ? 'Kısa Süreli Bakım Çalışması'
      : 'Sistemimiz Güncelleniyor');
  const gosterilenMesaj =
    mesaj ||
    (hataModuMu
      ? 'Beklenmeyen bir ekran aksaklığı tespit edildi. Teknik ekibimiz otomatik olarak bilgilendirildi; kısa süre içinde tekrar deneyebilirsiniz.'
      : 'Size daha iyi ve hızlı hizmet verebilmek için kısa bir bakım çalışması yapıyoruz. Anlayışınız için teşekkür ederiz.');

  const yenile = () => {
    if (onYenile) {
      onYenile();
      return;
    }
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  };

  return (
    <div className="min-h-dvh bg-[#0C020E] text-gray-100 font-sans flex items-center justify-center p-5 relative overflow-hidden">
      {/* Arka Plan Yumuşak Parıltı */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-72 h-72 rounded-full bg-purple-700/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 w-72 h-72 rounded-full bg-amber-500/15 blur-3xl" />

      <div className="relative w-full max-w-md bg-[#180A1F]/95 border border-[#4B1D55] rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
        {/* İkon */}
        <div className="mx-auto relative w-16 h-16">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-500/25 to-purple-600/25 border border-amber-500/40 flex items-center justify-center shadow-inner">
            <Wrench className="w-8 h-8 text-amber-300" />
          </div>
          <span className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-amber-400 border-2 border-[#180A1F] animate-pulse" />
        </div>

        {/* Üst Marka & Başlık */}
        <div className="space-y-2">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-400/90">
            Afyon Ev Lezzetleri Kurye
          </p>
          <h1 className="font-sans text-xl sm:text-2xl font-black text-white leading-snug">
            {gosterilenBaslik}
          </h1>
          <p className="text-xs sm:text-sm text-purple-200/85 leading-relaxed">
            {gosterilenMesaj}
          </p>
        </div>

        {/* Tahmini Süre Kutusu */}
        {tahminiSure && (
          <div className="px-4 py-3 rounded-2xl bg-[#120617] border border-amber-500/35 flex items-center justify-center gap-2 text-xs text-amber-200">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Tahmini Süre: <strong className="text-white">{tahminiSure}</strong>
            </span>
          </div>
        )}

        {/* Hata Modu Referans Kodu */}
        {hataModuMu && hataKodu && (
          <div className="px-3.5 py-2.5 rounded-2xl bg-[#120617] border border-[#3E1646] flex items-center justify-center gap-2 text-[11px] text-purple-200/80">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>
              Hata bildirimi iletildi • Kod:{' '}
              <strong className="text-amber-300 font-mono">{hataKodu}</strong>
            </span>
          </div>
        )}

        {/* Aksiyon Butonları */}
        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            onClick={yenile}
            className="flex-1 py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-[#180A1F] font-black text-xs flex items-center justify-center gap-2 cursor-pointer transition-all shadow-md"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Tekrar Dene</span>
          </button>

          {onOturumuSifirla && (
            <button
              type="button"
              onClick={onOturumuSifirla}
              className="py-3 px-4 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              <LogOut className="w-4 h-4" />
              <span>Oturumu Sıfırla</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
