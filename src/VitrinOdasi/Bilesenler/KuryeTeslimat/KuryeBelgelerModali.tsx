import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Upload,
  X
} from 'lucide-react';
import type { Kullanici } from '@/src/veritabani/VeriTipleri';
import {
  KURYE_FAALIYET_BELGESI_DURUMLARI,
  P1_YETKI_BELGESI_DURUMLARI
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import {
  BELGE_BEYAN_SECENEKLERI,
  EHLIYET_SECENEKLERI,
  kuryeBelgeBilgileriniKaydet,
  kuryeBelgeDurumuHesapla
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeBelgeServisi';
import {
  gorselUrlGuvenliYap,
  sunucuyaGorselYukle
} from '@/src/MalzemeCekmeceleri/sunucuGorselYukleyici';

interface KuryeBelgelerModaliProps {
  kuryeId: string;
  aktifKullanici: Kullanici;
  onKapat: () => void;
  onGuncellendi: (guncelKullanici: Kullanici, mesaj: string) => void;
}

export const KuryeBelgelerModali: React.FC<KuryeBelgelerModaliProps> = ({
  kuryeId,
  aktifKullanici,
  onKapat,
  onGuncellendi
}) => {
  const [ehliyetDurumu, setEhliyetDurumu] = useState<string>(
    aktifKullanici.ehliyet_durumu || EHLIYET_SECENEKLERI[0]
  );
  const [belgeBeyani, setBelgeBeyani] = useState<string>(
    aktifKullanici.belge_beyani || BELGE_BEYAN_SECENEKLERI[0]
  );
  const [p1BelgeDurumu, setP1BelgeDurumu] = useState<string>(
    aktifKullanici.p1_belge_durumu || P1_YETKI_BELGESI_DURUMLARI[0]
  );
  const [p1BelgeNo, setP1BelgeNo] = useState<string>(aktifKullanici.p1_belge_no || '');
  const [faaliyetDurumu, setFaaliyetDurumu] = useState<string>(
    aktifKullanici.kurye_faaliyet_belge_durumu || KURYE_FAALIYET_BELGESI_DURUMLARI[0]
  );
  const [faaliyetNo, setFaaliyetNo] = useState<string>(
    aktifKullanici.kurye_faaliyet_belge_no || ''
  );
  const [ehliyetGorselUrl, setEhliyetGorselUrl] = useState<string>(
    aktifKullanici.ehliyet_gorsel_url || ''
  );
  const [p1BelgeGorselUrl, setP1BelgeGorselUrl] = useState<string>(
    aktifKullanici.p1_belge_gorsel_url || ''
  );
  const [faaliyetBelgeGorselUrl, setFaaliyetBelgeGorselUrl] = useState<string>(
    aktifKullanici.faaliyet_belge_gorsel_url || ''
  );
  const [yuklenenAlan, setYuklenenAlan] = useState<string | null>(null);
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');

  useEffect(() => {
    const tusDinle = (olay: KeyboardEvent) => {
      if (olay.key === 'Escape') onKapat();
    };
    document.addEventListener('keydown', tusDinle);
    return () => document.removeEventListener('keydown', tusDinle);
  }, [onKapat]);

  const anlikDurum = kuryeBelgeDurumuHesapla({
    ...aktifKullanici,
    ehliyet_gorsel_url: ehliyetGorselUrl,
    p1_belge_gorsel_url: p1BelgeGorselUrl,
    faaliyet_belge_gorsel_url: faaliyetBelgeGorselUrl
  });

  const belgeGorselYukle = async (
    e: React.ChangeEvent<HTMLInputElement>,
    hedef: 'ehliyet' | 'p1' | 'faaliyet'
  ) => {
    const dosya = e.target.files?.[0];
    e.target.value = '';
    if (!dosya) return;
    setHataMesaji('');
    setYuklenenAlan(hedef);
    try {
      const sonuc = await sunucuyaGorselYukle(dosya, 'belgeler');
      if (!sonuc.basarili || !sonuc.url) {
        setHataMesaji(sonuc.hata || 'Belge görseli yüklenemedi.');
        return;
      }
      if (hedef === 'ehliyet') setEhliyetGorselUrl(sonuc.url);
      if (hedef === 'p1') setP1BelgeGorselUrl(sonuc.url);
      if (hedef === 'faaliyet') setFaaliyetBelgeGorselUrl(sonuc.url);
    } catch {
      setHataMesaji('Belge görseli yüklenirken beklenmeyen bir hata oluştu.');
    } finally {
      setYuklenenAlan(null);
    }
  };

  const handleKaydet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (kaydediliyor || yuklenenAlan !== null) return;
    setHataMesaji('');
    setKaydediliyor(true);
    try {
      const sonuc = await kuryeBelgeBilgileriniKaydet(
        kuryeId,
        {
          ehliyet_durumu: ehliyetDurumu,
          belge_beyani: belgeBeyani,
          p1_belge_durumu: p1BelgeDurumu,
          p1_belge_no: p1BelgeNo,
          kurye_faaliyet_belge_durumu: faaliyetDurumu,
          kurye_faaliyet_belge_no: faaliyetNo,
          ehliyet_gorsel_url: ehliyetGorselUrl,
          p1_belge_gorsel_url: p1BelgeGorselUrl,
          faaliyet_belge_gorsel_url: faaliyetBelgeGorselUrl
        },
        aktifKullanici
      );
      if (!sonuc.basarili || !sonuc.kullanici) {
        setHataMesaji(sonuc.mesaj);
        return;
      }
      onGuncellendi(sonuc.kullanici, sonuc.mesaj);
      onKapat();
    } finally {
      setKaydediliyor(false);
    }
  };

  const belgeKartlari = [
    {
      id: 'ehliyet' as const,
      etiket: anlikDurum.ehliyetGerekliMi ? 'Ehliyet Fotoğrafı (Zorunlu)' : 'Ehliyet Fotoğrafı (İsteğe Bağlı)',
      url: ehliyetGorselUrl
    },
    {
      id: 'p1' as const,
      etiket: 'P1* Yetki Belgesi (Zorunlu)',
      url: p1BelgeGorselUrl
    },
    {
      id: 'faaliyet' as const,
      etiket: 'Kurye Faaliyet Belgesi (Zorunlu)',
      url: faaliyetBelgeGorselUrl
    }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kurye Belgelerim ve Evrak Yükleme"
      onClick={onKapat}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <form
        onSubmit={handleKaydet}
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg bg-[#180A1F] border-t sm:border border-[#4B1D55] rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto text-xs"
      >
        <div className="w-10 h-1 rounded-full bg-purple-400/30 mx-auto -mt-1 sm:hidden" />

        {/* Başlık */}
        <div className="flex items-center justify-between pb-3 border-b border-[#3E1646]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shrink-0">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-black text-white truncate">
                Belgelerim &amp; Evraklar
              </h2>
              <p className="text-[11px] text-purple-200/75 truncate">
                İş kabul edebilmek için eksik belgelerinizi yükleyin
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onKapat}
            aria-label="Belgeler penceresini kapat"
            className="w-9 h-9 rounded-xl bg-[#240B2C] hover:bg-[#34123F] border border-[#4D1E57] text-purple-200 flex items-center justify-center cursor-pointer transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Durum Özeti */}
        <div
          className={`p-3 rounded-2xl border flex items-center gap-2.5 ${
            anlikDurum.onayliMi
              ? 'bg-emerald-950/50 border-emerald-500/45 text-emerald-200'
              : anlikDurum.belgelerTamMi
              ? 'bg-sky-950/50 border-sky-500/45 text-sky-200'
              : 'bg-amber-950/60 border-amber-500/45 text-amber-200'
          }`}
        >
          {anlikDurum.onayliMi ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Clock className="w-4 h-4 shrink-0" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">
              {anlikDurum.onayliMi
                ? 'Hesabınız Onaylı — İş Alabilirsiniz'
                : anlikDurum.belgelerTamMi
                ? `Belgeler Tamam (${anlikDurum.yuklenenSayisi}/${anlikDurum.toplamGerekli}) — Patron Onayı Bekleniyor`
                : `Belgeler Eksik (${anlikDurum.yuklenenSayisi}/${anlikDurum.toplamGerekli})`}
            </p>
            {!anlikDurum.belgelerTamMi && (
              <p className="text-[11px] opacity-90 mt-0.5">
                Eksik: {anlikDurum.eksikBelgeler.join(', ')}
              </p>
            )}
          </div>
        </div>

        {hataMesaji && (
          <div className="p-3 rounded-2xl bg-rose-950/75 border border-rose-500/50 text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{hataMesaji}</span>
          </div>
        )}

        {/* Görsel Yükleme Kartları */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {belgeKartlari.map((belge) => (
            <label
              key={belge.id}
              className={`relative overflow-hidden flex flex-col items-center justify-center gap-2 p-3 rounded-2xl border text-center cursor-pointer transition-colors ${
                belge.url
                  ? 'bg-emerald-950/40 border-emerald-500/50 text-emerald-200'
                  : 'bg-[#110415] hover:bg-[#220C2A] border-[#4B1D55] text-purple-200'
              }`}
            >
              {belge.url ? (
                <img
                  src={gorselUrlGuvenliYap(belge.url)}
                  alt={belge.etiket}
                  className="w-full h-16 object-cover rounded-xl border border-emerald-500/35 pointer-events-none"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-[#240B2C] border border-[#4B1D55] flex items-center justify-center text-amber-300 pointer-events-none">
                  <Upload className="w-4 h-4" />
                </div>
              )}
              <span className="text-[11px] font-bold leading-tight pointer-events-none">
                {yuklenenAlan === belge.id
                  ? 'Yükleniyor...'
                  : belge.url
                  ? `${belge.etiket.split(' (')[0]} Yüklendi (Değiştir)`
                  : belge.etiket}
              </span>
              <input
                type="file"
                accept="image/*"
                disabled={yuklenenAlan !== null}
                onChange={(e) => belgeGorselYukle(e, belge.id)}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
            </label>
          ))}
        </div>

        {/* Belge Beyan ve Numaraları */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block font-bold text-purple-200">Ehliyet Durumu</label>
            <select
              value={ehliyetDurumu}
              onChange={(e) => setEhliyetDurumu(e.target.value)}
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
            >
              {EHLIYET_SECENEKLERI.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-purple-200">Sabıka / Belge Beyanı</label>
            <select
              value={belgeBeyani}
              onChange={(e) => setBelgeBeyani(e.target.value)}
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
            >
              {BELGE_BEYAN_SECENEKLERI.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block font-bold text-purple-200">P1* Yetki Belgesi</label>
            <select
              value={p1BelgeDurumu}
              onChange={(e) => setP1BelgeDurumu(e.target.value)}
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
            >
              {P1_YETKI_BELGESI_DURUMLARI.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-purple-200">P1 Belge No (Varsa)</label>
            <input
              type="text"
              value={p1BelgeNo}
              onChange={(e) => setP1BelgeNo(e.target.value.toUpperCase())}
              placeholder="Örn: UAB.P1.03.12345"
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1">
            <label className="block font-bold text-purple-200">Kurye Faaliyet Belgesi</label>
            <select
              value={faaliyetDurumu}
              onChange={(e) => setFaaliyetDurumu(e.target.value)}
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
            >
              {KURYE_FAALIYET_BELGESI_DURUMLARI.map((sec) => (
                <option key={sec} value={sec}>
                  {sec}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-purple-200">Faaliyet Belge No (Varsa)</label>
            <input
              type="text"
              value={faaliyetNo}
              onChange={(e) => setFaaliyetNo(e.target.value.toUpperCase())}
              placeholder="Belge numarası"
              className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={onKapat}
            className="py-2.5 px-4 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 font-bold cursor-pointer transition-colors"
          >
            Kapat
          </button>
          <button
            type="submit"
            disabled={kaydediliyor || yuklenenAlan !== null}
            className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-[#180A1F] font-black cursor-pointer disabled:opacity-50 transition-all shadow-lg shadow-amber-500/20"
          >
            {kaydediliyor ? 'Kaydediliyor...' : 'Belgeleri Kaydet ve Onaya Gönder'}
          </button>
        </div>
      </form>
    </div>
  );
};
