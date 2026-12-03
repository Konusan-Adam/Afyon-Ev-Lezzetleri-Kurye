import React, { useState } from 'react';
import { CheckCircle2, FileBadge2, Loader2, ShieldCheck, Trash2, Upload } from 'lucide-react';
import {
  KURYE_FAALIYET_BELGESI_DURUMLARI,
  P1_YETKI_BELGESI_DURUMLARI
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import { sunucuyaGorselYukle } from '@/src/MalzemeCekmeceleri/sunucuGorselYukleyici';

export interface KuryeResmiBelgeAlaniProps {
  p1BelgeDurumu: string;
  onP1BelgeDurumuDegistir: (deger: string) => void;
  p1BelgeNo: string;
  onP1BelgeNoDegistir: (deger: string) => void;
  faaliyetBelgeDurumu: string;
  onFaaliyetBelgeDurumuDegistir: (deger: string) => void;
  faaliyetBelgeNo: string;
  onFaaliyetBelgeNoDegistir: (deger: string) => void;
  p1BelgeGorselUrl: string;
  onP1BelgeGorselUrlDegistir: (url: string) => void;
  faaliyetBelgeGorselUrl: string;
  onFaaliyetBelgeGorselUrlDegistir: (url: string) => void;
  ehliyetGorselUrl: string;
  onEhliyetGorselUrlDegistir: (url: string) => void;
}

type BelgeYuvaAnahtari = 'p1' | 'faaliyet' | 'ehliyet';

export const KuryeResmiBelgeAlani: React.FC<KuryeResmiBelgeAlaniProps> = ({
  p1BelgeDurumu,
  onP1BelgeDurumuDegistir,
  p1BelgeNo,
  onP1BelgeNoDegistir,
  faaliyetBelgeDurumu,
  onFaaliyetBelgeDurumuDegistir,
  faaliyetBelgeNo,
  onFaaliyetBelgeNoDegistir,
  p1BelgeGorselUrl,
  onP1BelgeGorselUrlDegistir,
  faaliyetBelgeGorselUrl,
  onFaaliyetBelgeGorselUrlDegistir,
  ehliyetGorselUrl,
  onEhliyetGorselUrlDegistir
}) => {
  const [yuklenenYuva, setYuklenenYuva] = useState<BelgeYuvaAnahtari | null>(null);
  const [yuklemeHatasi, setYuklemeHatasi] = useState('');

  const p1NoGerekli = p1BelgeDurumu.includes('Mevcut') || p1BelgeDurumu.includes('Bağlı');
  const faaliyetNoGerekli = faaliyetBelgeDurumu.includes('Mevcut');

  const belgeGorseliSecildi = async (
    yuva: BelgeYuvaAnahtari,
    dosya: File | undefined,
    urlGuncelle: (url: string) => void
  ) => {
    if (!dosya) return;
    setYuklemeHatasi('');
    setYuklenenYuva(yuva);
    try {
      const sonuc = await sunucuyaGorselYukle(dosya, 'belgeler');
      if (!sonuc.basarili || !sonuc.url) {
        setYuklemeHatasi(sonuc.hata || 'Belge görseli yüklenemedi.');
        return;
      }
      urlGuncelle(sonuc.url);
    } finally {
      setYuklenenYuva(null);
    }
  };

  const gorselSlotlari: Array<{
    anahtar: BelgeYuvaAnahtari;
    etiket: string;
    url: string;
    guncelle: (url: string) => void;
  }> = [
    {
      anahtar: 'p1',
      etiket: 'P1 / P1* Belgesi',
      url: p1BelgeGorselUrl,
      guncelle: onP1BelgeGorselUrlDegistir
    },
    {
      anahtar: 'faaliyet',
      etiket: 'Faaliyet Belgesi',
      url: faaliyetBelgeGorselUrl,
      guncelle: onFaaliyetBelgeGorselUrlDegistir
    },
    {
      anahtar: 'ehliyet',
      etiket: 'Ehliyet / Kimlik',
      url: ehliyetGorselUrl,
      guncelle: onEhliyetGorselUrlDegistir
    }
  ];

  return (
    <div className="p-4 rounded-2xl bg-[#110415] border border-[#4B1D55] space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold text-emerald-300">
          <FileBadge2 className="w-4 h-4 shrink-0 text-emerald-400" />
          <span>Yeni Yönetmelik Kurye Belgeleri</span>
        </div>
        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-purple-200/80">
          <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
          <span>UAB / P1* Uyumlu</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label className="block font-bold text-purple-200">P1 / P1* Yetki Belgesi</label>
          <select
            value={p1BelgeDurumu}
            onChange={(e) => onP1BelgeDurumuDegistir(e.target.value)}
            className="w-full bg-[#180A1F] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
          >
            {P1_YETKI_BELGESI_DURUMLARI.map((secenek) => (
              <option key={secenek} value={secenek}>
                {secenek}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label className="block font-bold text-purple-200">Kurye Faaliyet Belgesi</label>
          <select
            value={faaliyetBelgeDurumu}
            onChange={(e) => onFaaliyetBelgeDurumuDegistir(e.target.value)}
            className="w-full bg-[#180A1F] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
          >
            {KURYE_FAALIYET_BELGESI_DURUMLARI.map((secenek) => (
              <option key={secenek} value={secenek}>
                {secenek}
              </option>
            ))}
          </select>
        </div>
      </div>

      {(p1NoGerekli || faaliyetNoGerekli) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {p1NoGerekli && (
            <div className="space-y-1">
              <label className="block font-bold text-purple-200">
                P1 / P1* Belge No (Zorunlu)
              </label>
              <input
                type="text"
                required
                value={p1BelgeNo}
                onChange={(e) => onP1BelgeNoDegistir(e.target.value.toUpperCase())}
                placeholder="Örn: P1Y-03-123456"
                className="w-full bg-[#180A1F] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
              />
            </div>
          )}

          {faaliyetNoGerekli && (
            <div className="space-y-1">
              <label className="block font-bold text-purple-200">
                Faaliyet Belgesi No (Zorunlu)
              </label>
              <input
                type="text"
                required
                value={faaliyetBelgeNo}
                onChange={(e) => onFaaliyetBelgeNoDegistir(e.target.value.toUpperCase())}
                placeholder="Örn: KFB-2026-00412"
                className="w-full bg-[#180A1F] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
              />
            </div>
          )}
        </div>
      )}

      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-[11px] text-purple-200/85">
          <span className="font-bold">Belge Fotoğrafları (Admin Onayı İçin)</span>
          <span className="text-[10px] text-purple-300/70">JPG / PNG / WEBP</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {gorselSlotlari.map((slot) => {
            const yukleniyorMu = yuklenenYuva === slot.anahtar;
            const yuklendiMi = Boolean(slot.url);
            return (
              <div
                key={slot.anahtar}
                className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                  yuklendiMi
                    ? 'bg-emerald-950/35 border-emerald-500/45'
                    : 'bg-[#180A1F] border-[#3E1646] hover:border-amber-400/50'
                }`}
              >
                <label className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer">
                  <input
                    type="file"
                    accept="image/*"
                    disabled={yukleniyorMu}
                    className="hidden"
                    onChange={(e) => {
                      const secilen = e.target.files?.[0];
                      void belgeGorseliSecildi(slot.anahtar, secilen, slot.guncelle);
                      e.currentTarget.value = '';
                    }}
                  />
                  {yukleniyorMu ? (
                    <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                  ) : yuklendiMi ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : (
                    <Upload className="w-4 h-4 text-amber-300 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-white truncate">
                      {slot.etiket}
                    </div>
                    <div className="text-[10px] text-purple-300/75 truncate">
                      {yukleniyorMu
                        ? 'Yükleniyor...'
                        : yuklendiMi
                        ? 'Görsel eklendi'
                        : 'Fotoğraf seç'}
                    </div>
                  </div>
                </label>

                {yuklendiMi && !yukleniyorMu && (
                  <button
                    type="button"
                    onClick={() => slot.guncelle('')}
                    aria-label={`${slot.etiket} görselini kaldır`}
                    className="p-1 rounded-lg bg-white/5 hover:bg-rose-500/20 text-purple-200 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {yuklemeHatasi && (
          <p className="text-[11px] text-rose-300 font-semibold">{yuklemeHatasi}</p>
        )}
      </div>
    </div>
  );
};
