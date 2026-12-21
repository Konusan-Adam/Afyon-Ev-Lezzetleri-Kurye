import React, { useEffect } from 'react';
import {
  Settings,
  Bell,
  ShieldCheck,
  FileCheck2,
  BatteryCharging,
  LogOut,
  X,
  Volume2,
  ChevronRight,
  Bike,
  Download
} from 'lucide-react';
import { TezgahBildirimCubugu } from '../TezgahBildirimCubugu';
import { kuryeZiliCal } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/KuryeZilServisi';
import { androidPilOptimizasyonuIste } from '@/src/MalzemeCekmeceleri/AndroidKopru/AndroidKopruServisi';

interface KuryeAyarlarModaliProps {
  kuryeAdi?: string;
  kuryeDetay?: string;
  onKapat: () => void;
  onBelgelerAc: () => void;
  belgeUyarisi?: boolean;
  belgeDurumMetni?: string;
  onZilSecAc: () => void;
  onHizliOnayAc: () => void;
  onSozlesmelereGit: () => void;
  onCikisYap: () => void;
  androidIcinde: boolean;
  pilMuafiyetiVar: boolean;
  onPilDurumuGuncelle: () => void;
  uygulamaSurumu?: string;
  guncellemeKontrolEdiliyor?: boolean;
  onGuncellemeKontrolEt?: () => void;
  mesajGoster: (mesaj: string) => void;
}

export const KuryeAyarlarModali: React.FC<KuryeAyarlarModaliProps> = ({
  kuryeAdi,
  kuryeDetay,
  onKapat,
  onBelgelerAc,
  belgeUyarisi = false,
  belgeDurumMetni = 'Tamamlandı',
  onZilSecAc,
  onHizliOnayAc,
  onSozlesmelereGit,
  onCikisYap,
  androidIcinde,
  pilMuafiyetiVar,
  onPilDurumuGuncelle,
  uygulamaSurumu = '1.0.32',
  guncellemeKontrolEdiliyor = false,
  onGuncellemeKontrolEt,
  mesajGoster
}) => {
  useEffect(() => {
    const tusDinle = (olay: KeyboardEvent) => {
      if (olay.key === 'Escape') onKapat();
    };
    document.addEventListener('keydown', tusDinle);
    return () => document.removeEventListener('keydown', tusDinle);
  }, [onKapat]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kurye Ayarları ve Araçlar"
      onClick={onKapat}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md bg-[#180A1F] border-t sm:border border-[#4B1D55] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl max-h-[88dvh] overflow-y-auto"
      >
        {/* Mobil tutamaç çubuğu */}
        <div className="w-10 h-1 rounded-full bg-purple-400/30 mx-auto -mt-1 sm:hidden" />

        {/* Başlık */}
        <div className="flex items-center justify-between pb-3 border-b border-[#3E1646]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
              <Settings className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-white truncate">
                Ayarlar &amp; Araçlar
              </h2>
              <p className="text-[11px] text-purple-200/70 truncate">
                Zil sesleri, belgeler ve hesap yönetimi
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onKapat}
            aria-label="Ayarları kapat"
            className="w-9 h-9 rounded-xl bg-[#240B2C] hover:bg-[#34123F] border border-[#4D1E57] text-purple-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kurye profil özeti */}
        {(kuryeAdi || kuryeDetay) && (
          <div className="p-3 rounded-2xl bg-[#220C2A] border border-[#3E1646] flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-[#6D237A] flex items-center justify-center text-white shrink-0 shadow-inner">
              <Bike className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-extrabold text-white truncate">
                {kuryeAdi || 'Kurye Personeli'}
              </p>
              {kuryeDetay && (
                <p className="text-[11px] text-purple-200/75 truncate mt-0.5">
                  {kuryeDetay}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Seçenekler */}
        <div className="space-y-2">
          {/* Korna & Ses Testi */}
          <div className="p-3.5 rounded-2xl bg-[#200B27] border border-[#3E1646] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                Korna &amp; Ses Testi
              </span>
            </div>
            <div className="shrink-0">
              <TezgahBildirimCubugu
                panelTuru="kurye"
                onSesTesti={() => {
                  kuryeZiliCal('Korna Testi 🛵', 'Kurye arka plan paketi uyarısı hazır.', {
                    sesTestiMi: true
                  });
                  mesajGoster('Kurye korna ve zil sesi çalındı.');
                }}
              />
            </div>
          </div>

          {/* Zil Sesi Seç & Ekle */}
          <button
            type="button"
            onClick={() => {
              onKapat();
              onZilSecAc();
            }}
            className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#200B27] hover:bg-[#2C0F35] border border-[#3E1646] text-amber-300 text-xs font-bold cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Zil Sesi Seç &amp; MP3 Ekle</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-purple-300 shrink-0">
              <span>Özel Zil</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
            </div>
          </button>

          {/* Belgelerim & Evrak Yükleme */}
          <button
            type="button"
            onClick={() => {
              onKapat();
              onBelgelerAc();
            }}
            className={`w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl border text-xs font-bold cursor-pointer transition-all ${
              belgeUyarisi
                ? 'bg-amber-950/45 hover:bg-amber-900/55 border-amber-500/55 text-amber-200'
                : 'bg-[#200B27] hover:bg-[#2C0F35] border-[#3E1646] text-emerald-300'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileCheck2
                className={`w-4 h-4 shrink-0 ${
                  belgeUyarisi ? 'text-amber-400' : 'text-emerald-400'
                }`}
              />
              <span className="truncate">Belgelerim &amp; Evraklar</span>
            </div>
            <div
              className={`flex items-center gap-1 text-[10px] shrink-0 ${
                belgeUyarisi ? 'text-amber-300' : 'text-emerald-400'
              }`}
            >
              <span>{belgeDurumMetni}</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
            </div>
          </button>

          {/* Onaylanan Sözleşmelerim */}
          <button
            type="button"
            onClick={() => {
              onKapat();
              onSozlesmelereGit();
            }}
            className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#200B27] hover:bg-[#2C0F35] border border-[#3E1646] text-amber-300 text-xs font-bold cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <FileCheck2 className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="truncate">Onaylanan Sözleşmelerim</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-purple-300 shrink-0">
              <span>TSR Mühürlü</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
            </div>
          </button>

          {/* Hızlı Sözleşme Onayı */}
          <button
            type="button"
            onClick={() => {
              onKapat();
              onHizliOnayAc();
            }}
            className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#200B27] hover:bg-[#2C0F35] border border-[#3E1646] text-emerald-300 text-xs font-bold cursor-pointer transition-all"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="truncate">Hızlı Taşıma Sözleşmesi Onayı</span>
            </div>
            <div className="flex items-center gap-1 text-[10px] text-emerald-400 shrink-0">
              <span>KVKK</span>
              <ChevronRight className="w-3.5 h-3.5 opacity-70" />
            </div>
          </button>

          {/* Android Pil Muafiyeti */}
          {androidIcinde && !pilMuafiyetiVar && (
            <button
              type="button"
              onClick={() => {
                androidPilOptimizasyonuIste();
                window.setTimeout(() => onPilDurumuGuncelle(), 1500);
              }}
              className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-amber-950/40 hover:bg-amber-900/60 border border-amber-500/50 text-amber-300 text-xs font-bold cursor-pointer transition-all"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <BatteryCharging className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="truncate">Pil Kısıtlamasını Kaldır</span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-amber-300 shrink-0">
                <span>Gerekli</span>
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              </div>
            </button>
          )}

          {/* Uygulama Güncellemesini Kontrol Et */}
          {onGuncellemeKontrolEt && (
            <button
              type="button"
              disabled={guncellemeKontrolEdiliyor}
              onClick={() => {
                onKapat();
                onGuncellemeKontrolEt();
              }}
              className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-[#200B27] hover:bg-[#2C0F35] border border-[#3E1646] text-sky-300 text-xs font-bold cursor-pointer transition-all disabled:opacity-60"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Download className="w-4 h-4 text-sky-400 shrink-0" />
                <span className="truncate">
                  {guncellemeKontrolEdiliyor ? 'Güncelleme Denetleniyor...' : 'Güncellemeyi Kontrol Et'}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-purple-300 shrink-0">
                <span>v{uygulamaSurumu}</span>
                <ChevronRight className="w-3.5 h-3.5 opacity-70" />
              </div>
            </button>
          )}

          {/* Çıkış Yap */}
          <button
            type="button"
            onClick={() => {
              onKapat();
              onCikisYap();
            }}
            className="w-full flex items-center justify-between gap-2 p-3.5 rounded-2xl bg-rose-950/40 hover:bg-rose-900/60 border border-rose-800/50 text-rose-300 text-xs font-bold cursor-pointer transition-all mt-1"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <LogOut className="w-4 h-4 text-rose-400 shrink-0" />
              <span className="truncate">Güvenli Çıkış Yap</span>
            </div>
            <ChevronRight className="w-3.5 h-3.5 opacity-70 shrink-0" />
          </button>
        </div>
      </div>
    </div>
  );
};
