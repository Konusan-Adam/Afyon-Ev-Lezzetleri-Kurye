import React, { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronRight, Inbox } from 'lucide-react';
import { type SistemBildirimiKaydi } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useSistemBildirimleri';

interface KuryeSistemBildirimZiliProps {
  bildirimler: SistemBildirimiKaydi[];
  okunmamisSayisi: number;
  onBildirimTiklandi: (bildirim: SistemBildirimiKaydi) => void;
  onTumunuOkunduYap: () => void;
}

function tarihMetniBicimle(tarihMetni?: string): string {
  if (!tarihMetni) return '';
  const ms = Date.parse(tarihMetni);
  if (!Number.isFinite(ms)) return '';
  const farkDk = Math.floor((Date.now() - ms) / 60000);
  if (farkDk < 1) return 'Az önce';
  if (farkDk < 60) return `${farkDk} dk önce`;
  const farkSaat = Math.floor(farkDk / 60);
  if (farkSaat < 24) return `${farkSaat} sa önce`;
  return new Date(ms).toLocaleDateString('tr-TR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const KuryeSistemBildirimZili: React.FC<KuryeSistemBildirimZiliProps> = ({
  bildirimler,
  okunmamisSayisi,
  onBildirimTiklandi,
  onTumunuOkunduYap
}) => {
  const [acik, setAcik] = useState(false);
  const kapsayiciRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!acik) return;
    const disariTiklandi = (olay: MouseEvent) => {
      if (kapsayiciRef.current && !kapsayiciRef.current.contains(olay.target as Node)) {
        setAcik(false);
      }
    };
    const tusDinle = (olay: KeyboardEvent) => {
      if (olay.key === 'Escape') setAcik(false);
    };
    document.addEventListener('mousedown', disariTiklandi);
    document.addEventListener('keydown', tusDinle);
    return () => {
      document.removeEventListener('mousedown', disariTiklandi);
      document.removeEventListener('keydown', tusDinle);
    };
  }, [acik]);

  const ogelereTikla = (bildirim: SistemBildirimiKaydi) => {
    onBildirimTiklandi(bildirim);
    setAcik(false);
  };

  return (
    <div className="relative" ref={kapsayiciRef}>
      <button
        type="button"
        onClick={() => setAcik((prev) => !prev)}
        className={`relative w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all ${
          okunmamisSayisi > 0
            ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/60 text-amber-300 shadow-sm shadow-amber-950/50'
            : 'bg-[#240B2C] hover:bg-[#34123F] border-[#4D1E57] text-purple-200'
        }`}
        aria-label="Sistem Bildirimleri"
        title="Sistem Bildirimleri"
      >
        <Bell className={`w-4 h-4 ${okunmamisSayisi > 0 ? 'animate-pulse' : ''}`} />
        {okunmamisSayisi > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black leading-none flex items-center justify-center border-2 border-[#140519] shadow">
            {okunmamisSayisi > 99 ? '99+' : okunmamisSayisi}
          </span>
        )}
      </button>

      {acik && (
        <div className="absolute right-0 mt-2 w-[min(90vw,22rem)] bg-[#1B0822] border border-[#4D1E57] rounded-2xl shadow-2xl shadow-black/80 overflow-hidden z-50">
          <div className="px-3.5 py-2.5 bg-[#250C2F] border-b border-[#3E1646] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Bell className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-xs font-extrabold text-white truncate">
                Sistem Bildirimleri
              </span>
              {okunmamisSayisi > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[10px] font-black">
                  {okunmamisSayisi} yeni
                </span>
              )}
            </div>

            {okunmamisSayisi > 0 && (
              <button
                type="button"
                onClick={onTumunuOkunduYap}
                className="flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:text-amber-200 cursor-pointer shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Tümünü Oku</span>
              </button>
            )}
          </div>

          <div className="max-h-[60vh] overflow-y-auto divide-y divide-[#31103A]">
            {bildirimler.length === 0 ? (
              <div className="py-8 px-4 text-center space-y-2">
                <Inbox className="w-7 h-7 text-purple-400/70 mx-auto" />
                <p className="text-xs font-semibold text-purple-200/75">
                  Şu an aktif sistem bildirimi bulunmuyor.
                </p>
              </div>
            ) : (
              bildirimler.map((bildirim) => {
                const eylem = String(bildirim.tiklama_eylemi || '').trim().toLowerCase();
                const gorevEylemiMi = eylem === 'kurye_gorevleri' || eylem === 'siparislerim';
                const tarihMetni = tarihMetniBicimle(bildirim.olusturulma_tarihi);

                return (
                  <button
                    key={bildirim.id}
                    type="button"
                    onClick={() => ogelereTikla(bildirim)}
                    className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer flex items-start gap-2.5 ${
                      bildirim.okunduMu
                        ? 'bg-transparent hover:bg-[#250C2E]/60 opacity-80'
                        : 'bg-amber-500/8 hover:bg-amber-500/15'
                    }`}
                  >
                    <span
                      className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                        bildirim.okunduMu ? 'bg-purple-500/40' : 'bg-amber-400'
                      }`}
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <p
                          className={`text-xs leading-snug ${
                            bildirim.okunduMu
                              ? 'font-semibold text-purple-100'
                              : 'font-extrabold text-white'
                          }`}
                        >
                          {bildirim.baslik}
                        </p>
                        {tarihMetni && (
                          <span className="text-[10px] text-purple-300/70 shrink-0">
                            {tarihMetni}
                          </span>
                        )}
                      </div>

                      {bildirim.mesaj && (
                        <p className="text-[11px] text-purple-200/85 leading-relaxed break-words">
                          {bildirim.mesaj}
                        </p>
                      )}

                      {gorevEylemiMi && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 pt-0.5">
                          <span>Aktif Görevlere Git</span>
                          <ChevronRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
