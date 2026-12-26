import React, { useMemo, useState } from 'react';
import {
  Route,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  MapPin,
  Store,
  AlertTriangle,
  Navigation,
  Clock
} from 'lucide-react';
import { siraliRotaDuraklariniOlustur } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/rotaSiralamaYardimcisi';

export interface CokluPaketRotaKartiProps {
  aktifSubeSiparisleri: any[];
  aktifPaketler: any[];
  kuryeId: string;
  kuryeKonum?: { enlem: number; boylam: number } | null;
  onHaritaAc: (kayit: any) => void;
}

function mesafeMetni(metre: number): string {
  return metre >= 1000 ? `${(metre / 1000).toFixed(1)} km` : `${metre} m`;
}

export const CokluPaketRotaKarti: React.FC<CokluPaketRotaKartiProps> = ({
  aktifSubeSiparisleri,
  aktifPaketler,
  kuryeId,
  kuryeKonum,
  onHaritaAc
}) => {
  const [acik, setAcik] = useState(true);

  const rotaSonucu = useMemo(
    () =>
      siraliRotaDuraklariniOlustur(
        aktifSubeSiparisleri,
        aktifPaketler,
        kuryeId,
        kuryeKonum
      ),
    [aktifSubeSiparisleri, aktifPaketler, kuryeId, kuryeKonum]
  );

  // Sadece kuryenin üzerinde 2 veya daha fazla aktif paket varsa görünür
  if (rotaSonucu.duraklar.length < 2) {
    return null;
  }

  return (
    <div className="p-4 rounded-3xl bg-[#180A1F] border border-amber-500/40 shadow-lg space-y-3">
      {/* Başlık */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <button
          type="button"
          onClick={() => setAcik((o) => !o)}
          className="flex items-center gap-2.5 text-left min-w-0 cursor-pointer"
        >
          <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
            <Route className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
              <span>Akıllı Rota Sırası ({rotaSonucu.duraklar.length} Durak)</span>
              {acik ? (
                <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-amber-400" />
              )}
            </h3>
            <p className="text-[11px] text-purple-200/75 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1">
                <Navigation className="w-3 h-3 text-amber-400" />
                {mesafeMetni(rotaSonucu.toplamMesafeMetre)}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3 h-3 text-emerald-400" />
                ~{rotaSonucu.tahminiToplamSureDk} dk
              </span>
              {!rotaSonucu.gercekKuryeKonumuMu && (
                <span className="text-amber-300/90">(Merkez bazlı)</span>
              )}
            </p>
          </div>
        </button>

        {rotaSonucu.cokluGoogleMapsLinki && (
          <a
            href={rotaSonucu.cokluGoogleMapsLinki}
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#180A1F] text-[11px] font-black flex items-center gap-1.5 shadow-sm transition-colors shrink-0"
          >
            <span>Tüm Rota</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Eksik GPS Uyarısı */}
      {acik && rotaSonucu.eksikKoordinatSayisi > 0 && (
        <div className="px-3 py-2 rounded-xl bg-amber-950/70 border border-amber-500/35 text-amber-200 text-[11px] flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            {rotaSonucu.eksikKoordinatSayisi} durakta GPS koordinatı eksik — bu duraklar listenin sonuna alındı.
          </span>
        </div>
      )}

      {/* Sıralı Durak Listesi */}
      {acik && (
        <div className="space-y-2">
          {rotaSonucu.duraklar.map((durak, indeks) => {
            const alisMi = durak.asamaEtiketi === 'Alış';
            return (
              <div
                key={durak.anahtar}
                className="p-2.5 rounded-2xl bg-[#120617] border border-purple-800/50 flex items-center justify-between gap-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                      alisMi
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {indeks + 1}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md inline-flex items-center gap-1 ${
                          alisMi
                            ? 'bg-amber-500/15 text-amber-300'
                            : 'bg-emerald-500/15 text-emerald-300'
                        }`}
                      >
                        {alisMi ? (
                          <Store className="w-2.5 h-2.5" />
                        ) : (
                          <MapPin className="w-2.5 h-2.5" />
                        )}
                        {durak.asamaEtiketi}
                      </span>
                      <span className="text-xs font-bold text-white truncate">
                        #{durak.siparisKodu} — {durak.baslik}
                      </span>
                      {!durak.gercekKoordinatMi && (
                        <span className="text-[10px] font-bold text-rose-300 bg-rose-500/15 px-1.5 py-0.5 rounded-md">
                          GPS yok
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-purple-200/70 truncate mt-0.5">
                      {durak.adres}
                      {durak.gercekKoordinatMi
                        ? ` • ${mesafeMetni(durak.adimMesafeMetre)} (~${durak.adimSureDakika} dk)`
                        : ''}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onHaritaAc(durak.kayit)}
                  className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-purple-100 text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                >
                  Harita
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
