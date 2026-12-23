import React, { useState } from 'react';
import {
  Bike,
  CheckCircle2,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Store
} from 'lucide-react';
import { SubeSiparisi } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/SubeSiparisServisi';
import { kuryeKimligiEslesiyorMu } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';

export interface SubeSiparisKartiProps {
  siparis: SubeSiparisi;
  kuryeId: string;
  onKabulEt: (siparisId: string) => Promise<{ basarili: boolean; mesaj: string }>;
  onTeslimAl: (
    siparisId: string,
    girilenPin?: string
  ) => Promise<{ basarili: boolean; mesaj: string }>;
  onTeslimEt: (
    siparisId: string,
    girilenPin?: string,
    dogrulamaYontemi?: 'pin' | 'qr'
  ) => Promise<{ basarili: boolean; mesaj: string }>;
  onQrAc?: (siparisId: string, siparisKodu: string) => void;
  onHaritaAc: (siparis: SubeSiparisi) => void;
  kilitliMod?: boolean;
  kilitButonMetni?: string;
  onBelgeYukleAc?: () => void;
}

export const SubeSiparisKarti: React.FC<SubeSiparisKartiProps> = ({
  siparis,
  kuryeId,
  onKabulEt,
  onTeslimAl,
  onTeslimEt,
  onQrAc,
  onHaritaAc,
  kilitliMod = false,
  kilitButonMetni = 'Belgelerini Yükle — Bu İşi Kaçırma',
  onBelgeYukleAc
}) => {
  const [pinGirdisi, setPinGirdisi] = useState('');
  const [musteriPinGirdisi, setMusteriPinGirdisi] = useState('');
  const [islemde, setIslemde] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');

  const siparisKodu = siparis.siparis_kodu || siparis.id;
  const subeAdi = siparis.sube_adi || 'Afyon Ev Lezzetleri Şubesi';
  const musteriAdi = siparis.musteri_adi || 'Müşteri';
  const musteriTelefon = siparis.musteri_telefon || '';
  const teslimatAdresi = siparis.teslimat_adresi_metni || 'Adres belirtilmedi';
  const hamPin =
    siparis.pin_kodu ??
    (siparis as any).pinKodu ??
    (siparis as any).teslimat_kodu ??
    (siparis as any).pin;
  const pinKodu = hamPin !== undefined && hamPin !== null ? String(hamPin).trim() : '';
  const durum = (siparis.durum || '').toLowerCase();
  const benimUzerimde = kuryeKimligiEslesiyorMu(siparis.kurye_id, kuryeId);
  const yoldaMi = durum === 'yolda' || durum === 'kuryede';

  const handleKabulEt = async () => {
    setIslemde(true);
    setHataMesaji('');
    try {
      const sonuc = await onKabulEt(siparis.id);
      if (!sonuc.basarili) {
        setHataMesaji(sonuc.mesaj);
      }
    } finally {
      setIslemde(false);
    }
  };

  const handleTeslimAl = async (e: React.FormEvent) => {
    e.preventDefault();
    setIslemde(true);
    setHataMesaji('');
    try {
      const sonuc = await onTeslimAl(siparis.id, pinGirdisi);
      if (!sonuc.basarili) {
        setHataMesaji(sonuc.mesaj);
      } else {
        setPinGirdisi('');
      }
    } finally {
      setIslemde(false);
    }
  };

  const handleTeslimEt = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pinKodu && !musteriPinGirdisi.trim()) {
      setHataMesaji('Lütfen müşterinin teslimat PIN kodunu giriniz veya QR kodunu okutunuz.');
      return;
    }
    setIslemde(true);
    setHataMesaji('');
    try {
      const sonuc = await onTeslimEt(siparis.id, musteriPinGirdisi.trim(), 'pin');
      if (!sonuc.basarili) {
        setHataMesaji(sonuc.mesaj);
      } else {
        setMusteriPinGirdisi('');
      }
    } finally {
      setIslemde(false);
    }
  };

  const kacanIsGorunumu = kilitliMod && !benimUzerimde;

  return (
    <div
      className={`bg-[#1D0A20] border rounded-2xl p-4 sm:p-5 transition-all shadow-md font-sans ${
        kacanIsGorunumu
          ? 'border-amber-500/55 hover:border-amber-400/75 shadow-amber-950/30'
          : 'border-emerald-500/35 hover:border-emerald-400/60'
      }`}
    >
      {/* Üst Başlık */}
      <div className="flex items-center justify-between flex-wrap gap-2 pb-3 border-b border-purple-900/70">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] px-2.5 py-0.5 rounded-full font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            🏪 Şube Siparişi
          </span>
          <span className="text-amber-400 font-mono font-bold text-sm">#{siparisKodu}</span>
          <span
            className={`text-[10px] px-2.5 py-0.5 rounded-full font-semibold border ${
              benimUzerimde
                ? yoldaMi
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                  : 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                : kacanIsGorunumu
                ? 'bg-rose-500/20 text-amber-200 border-amber-500/45'
                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
            }`}
          >
            {benimUzerimde
              ? yoldaMi
                ? '🛵 Müşteriye Teslimatta'
                : '🏪 Kurye Geliyor (Şubeden Alınacak)'
              : kacanIsGorunumu
              ? 'Kaçan İş • Belge Gerekli'
              : '📢 Şube Havuzunda Teslime Hazır'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {pinKodu && !yoldaMi && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono font-bold text-xs flex items-center gap-1">
              <KeyRound className="w-3 h-3" />
              <span>Şube PIN: {pinKodu}</span>
            </span>
          )}
          {typeof siparis.toplam_tutar === 'number' && siparis.toplam_tutar > 0 && (
            <span className="text-sm font-black font-mono text-emerald-400">
              {siparis.toplam_tutar} ₺
            </span>
          )}
        </div>
      </div>

      {/* Şube ve Müşteri Adres Bilgileri */}
      <div className="py-3 space-y-2 text-xs">
        <div className="flex items-start gap-2.5 text-purple-100">
          <Store className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white">{subeAdi}</span>
            <p className="text-[11px] text-purple-200/70">Teslim Alınacak Şube</p>
          </div>
        </div>

        <div className="flex items-start gap-2.5 text-purple-100">
          <MapPin className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold text-white">{musteriAdi}</span>
            <p className="text-[11px] text-purple-200/70 leading-relaxed mt-0.5">{teslimatAdresi}</p>
          </div>
        </div>

        {Array.isArray(siparis.urunler) && siparis.urunler.length > 0 && (
          <div className="p-2.5 rounded-xl bg-[#120614] border border-purple-900/70 text-[11px] text-purple-100">
            <span className="text-emerald-400 font-semibold">Ürünler: </span>
            {siparis.urunler
              .map((u) => `${u.adet ?? u.miktar ?? 1}x ${u.urun_adi || u.ad || u.urun_id || 'Ürün'}`)
              .join(', ')}
          </div>
        )}

        {siparis.siparis_notu && (
          <div className="p-2.5 rounded-xl bg-[#120614] border border-purple-900/70 text-[11px] text-amber-300/90 italic">
            Not: &quot;{siparis.siparis_notu}&quot;
          </div>
        )}
      </div>

      {hataMesaji && (
        <div className="mb-3 p-2 rounded-xl bg-rose-950/80 border border-rose-800 text-rose-200 text-xs">
          {hataMesaji}
        </div>
      )}

      {/* Aksiyon Alanı */}
      <div className="pt-2 border-t border-purple-900/70 space-y-2">
        {!benimUzerimde ? (
          kacanIsGorunumu ? (
            <button
              type="button"
              onClick={() => onBelgeYukleAc?.()}
              className="w-full py-2.5 px-4 rounded-xl bg-amber-950/75 hover:bg-amber-900/80 border border-amber-500/60 text-amber-200 font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all"
            >
              <span>{kilitButonMetni}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={islemde}
              onClick={handleKabulEt}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-[#18071C] font-black text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              <Bike className="w-4 h-4" />
              <span>{islemde ? 'Kabul Ediliyor...' : 'İşi Kabul Et (Şubeye Git) 🛵'}</span>
            </button>
          )
        ) : !yoldaMi ? (
          <form onSubmit={handleTeslimAl} className="space-y-2">
            <div className="relative">
              <KeyRound className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={8}
                value={pinGirdisi}
                onChange={(e) => setPinGirdisi(e.target.value)}
                placeholder="İsteğe bağlı şube PIN doğrulama"
                className="w-full bg-[#120614] border border-purple-900 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none focus:border-amber-400 font-mono tracking-wider"
              />
            </div>
            <button
              type="submit"
              disabled={islemde}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-500 text-white font-black text-xs shadow-md shadow-purple-600/20 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{islemde ? 'İşleniyor...' : 'Şubeden Teslim Aldım (Yola Çık) 📦'}</span>
            </button>
          </form>
        ) : (
          <div className="space-y-2.5">
            <div className={`grid ${onQrAc ? 'grid-cols-3' : 'grid-cols-2'} gap-2`}>
              <button
                type="button"
                onClick={() => onHaritaAc(siparis)}
                className="py-2.5 px-3 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Navigation className="w-3.5 h-3.5 text-amber-400" />
                <span>Harita</span>
              </button>

              {musteriTelefon ? (
                <a
                  href={`tel:${musteriTelefon}`}
                  className="py-2.5 px-3 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all text-center"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Ara</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="py-2.5 px-3 rounded-xl bg-[#140616] text-purple-300/40 border border-purple-900/50 text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>No Yok</span>
                </button>
              )}

              {onQrAc && (
                <button
                  type="button"
                  onClick={() => onQrAc(siparis.id, siparisKodu)}
                  className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR Tara</span>
                </button>
              )}
            </div>

            {pinKodu ? (
              <form onSubmit={handleTeslimEt} className="flex gap-2">
                <div className="relative flex-1">
                  <KeyRound className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={8}
                    value={musteriPinGirdisi}
                    onChange={(e) => setMusteriPinGirdisi(e.target.value)}
                    placeholder="Müşteri PIN Kodu"
                    className="w-full bg-[#120614] border border-purple-900 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none focus:border-amber-400 font-mono tracking-wider"
                  />
                </div>
                <button
                  type="submit"
                  disabled={islemde}
                  className="py-2 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
                >
                  {islemde ? 'Doğrulanıyor...' : 'Teslim Et ✅'}
                </button>
              </form>
            ) : (
              <button
                type="button"
                disabled={islemde}
                onClick={() => handleTeslimEt()}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs shadow-md shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{islemde ? 'Tamamlanıyor...' : 'Müşteriye Teslim Et ✅'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
