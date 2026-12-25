import React, { useState } from 'react';
import {
  Bike,
  CheckCircle2,
  KeyRound,
  MapPin,
  Navigation,
  Phone,
  QrCode,
  Store,
  MessageCircle,
  Banknote,
  CreditCard
} from 'lucide-react';
import { SubeSiparisi } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/SubeSiparisServisi';
import { kuryeKimligiEslesiyorMu } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import { teslimatKuryePayiniGetir } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/TeslimatHakedisHesaplayici';
import {
  noktaKonumCozumle,
  odemeBilgisiCozumle,
  whatsappMesajLinkiOlustur
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/PaketBilgiYardimcisi';

export interface SubeSiparisKartiProps {
  siparis: SubeSiparisi;
  kuryeId: string;
  tabanKuryeUcreti?: number;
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
  tabanKuryeUcreti,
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
  const toplamTutar = Number(siparis.toplam_tutar || 0);
  const kuryePrimi = teslimatKuryePayiniGetir(siparis, tabanKuryeUcreti);
  const odemeBilgisi = odemeBilgisiCozumle(siparis);
  const { baslangicNoktasi } = noktaKonumCozumle(siparis);
  const subeTelefon = baslangicNoktasi?.telefon || String((siparis as any).sube_telefon || '');
  const subeAdresi = baslangicNoktasi?.adres || String((siparis as any).sube_adresi || '');
  const whatsappLinki = whatsappMesajLinkiOlustur(musteriTelefon, String(siparisKodu), musteriAdi);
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

        <div className="flex items-center gap-2 flex-wrap">
          {pinKodu && !yoldaMi && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono font-bold text-xs flex items-center gap-1">
              <KeyRound className="w-3 h-3" />
              <span>Şube PIN: {pinKodu}</span>
            </span>
          )}
          <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono font-extrabold text-xs">
            +{kuryePrimi.toLocaleString('tr-TR')} ₺ Prim
          </span>
          {toplamTutar > 0 && (
            <span className="text-xs font-bold font-mono text-purple-200/80">
              {toplamTutar.toLocaleString('tr-TR')} ₺
            </span>
          )}
        </div>
      </div>

      {/* Ödeme & Tahsilat Bilgilendirmesi */}
      <div
        className={`mt-3 px-3 py-2 rounded-xl border text-[11px] font-bold flex items-center justify-between gap-2 ${
          odemeBilgisi.tahsilatGerekliMi
            ? 'bg-amber-950/45 border-amber-500/45 text-amber-200'
            : odemeBilgisi.tip === 'online'
            ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200'
            : 'bg-[#140618] border-[#3E1646] text-purple-200/85'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {odemeBilgisi.tahsilatGerekliMi ? (
            <Banknote className="w-4 h-4 text-amber-400 shrink-0" />
          ) : (
            <CreditCard className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span className="truncate">{odemeBilgisi.etiket}</span>
        </div>
        {odemeBilgisi.tahsilatGerekliMi && toplamTutar > 0 && (
          <span className="font-mono font-black text-amber-300 shrink-0">
            {toplamTutar.toLocaleString('tr-TR')} ₺ Al
          </span>
        )}
      </div>

      {/* Şube ve Müşteri Adres Bilgileri */}
      <div className="py-3 space-y-2.5 text-xs">
        <div className="flex items-start justify-between gap-2 text-purple-100">
          <div className="flex items-start gap-2.5 min-w-0">
            <Store className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <span className="font-semibold text-white">{subeAdi}</span>
              <p className="text-[11px] text-purple-200/70">
                {subeAdresi || 'Teslim Alınacak Şube'}
              </p>
            </div>
          </div>
          {subeTelefon && (
            <a
              href={`tel:${subeTelefon}`}
              className="shrink-0 px-2.5 py-1 rounded-lg bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-[11px] font-bold text-amber-300 flex items-center gap-1"
            >
              <Phone className="w-3 h-3" />
              <span>Şubeyi Ara</span>
            </a>
          )}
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
            <button
              type="button"
              onClick={() => onHaritaAc(siparis)}
              className="w-full py-2 px-3 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
            >
              <Navigation className="w-3.5 h-3.5 text-amber-400" />
              <span>Şube &amp; Teslimat Haritası</span>
            </button>
          </form>
        ) : (
          <div className="space-y-2.5">
            <div className={`grid ${onQrAc ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'} gap-2`}>
              <button
                type="button"
                onClick={() => onHaritaAc(siparis)}
                className="py-2.5 px-2.5 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-all"
              >
                <Navigation className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span>Harita</span>
              </button>

              {musteriTelefon ? (
                <a
                  href={`tel:${musteriTelefon}`}
                  className="py-2.5 px-2.5 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all text-center"
                >
                  <Phone className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>Ara</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="py-2.5 px-2.5 rounded-xl bg-[#140616] text-purple-300/40 border border-purple-900/50 text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <Phone className="w-3.5 h-3.5 shrink-0" />
                  <span>No Yok</span>
                </button>
              )}

              {whatsappLinki ? (
                <a
                  href={whatsappLinki}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="py-2.5 px-2.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900/70 border border-emerald-500/45 text-emerald-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition-all text-center"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>WhatsApp</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="py-2.5 px-2.5 rounded-xl bg-[#140616] text-purple-300/40 border border-purple-900/50 text-xs flex items-center justify-center gap-1.5 cursor-not-allowed"
                >
                  <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>Mesaj Yok</span>
                </button>
              )}

              {onQrAc && (
                <button
                  type="button"
                  onClick={() => onQrAc(siparis.id, siparisKodu)}
                  className="py-2.5 px-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition-all"
                >
                  <QrCode className="w-3.5 h-3.5 shrink-0" />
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
