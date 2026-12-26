import React, { useEffect, useMemo, useState } from 'react';
import { Target, Trophy, Pencil, Check, Plus, RotateCcw, Coins } from 'lucide-react';
import { teslimatKuryePayiniGetir } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/TeslimatHakedisHesaplayici';
import {
  bugununTeslimatlariniSuz,
  gunlukBahsisKaydet,
  gunlukBahsisOku,
  gunlukHedefKaydet,
  gunlukHedefOku
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeGunlukTakipYardimcisi';

export interface KuryeGunlukHedefKartiProps {
  kuryeId: string;
  teslimEdilenler: any[];
  tabanKuryeUcreti: number;
}

export const KuryeGunlukHedefKarti: React.FC<KuryeGunlukHedefKartiProps> = ({
  kuryeId,
  teslimEdilenler,
  tabanKuryeUcreti
}) => {
  const [hedef, setHedef] = useState<number>(() => gunlukHedefOku(kuryeId));
  const [hedefDuzenleAcik, setHedefDuzenleAcik] = useState(false);
  const [hedefGirdisi, setHedefGirdisi] = useState<string>(String(gunlukHedefOku(kuryeId)));

  const [bahsis, setBahsis] = useState<number>(() => gunlukBahsisOku(kuryeId));
  const [bahsisPaneliAcik, setBahsisPaneliAcik] = useState(false);
  const [bahsisGirdisi, setBahsisGirdisi] = useState('');

  useEffect(() => {
    const kayitliHedef = gunlukHedefOku(kuryeId);
    setHedef(kayitliHedef);
    setHedefGirdisi(String(kayitliHedef));
    setBahsis(gunlukBahsisOku(kuryeId));
  }, [kuryeId]);

  const { bugunSayisi, bugunPrim } = useMemo(() => {
    const bugun = bugununTeslimatlariniSuz(teslimEdilenler);
    const prim = bugun.reduce(
      (toplam, t) => toplam + teslimatKuryePayiniGetir(t, tabanKuryeUcreti),
      0
    );
    return { bugunSayisi: bugun.length, bugunPrim: prim };
  }, [teslimEdilenler, tabanKuryeUcreti]);

  const yuzde = Math.min(100, Math.round((bugunSayisi / Math.max(1, hedef)) * 100));
  const kalanPaket = Math.max(0, hedef - bugunSayisi);
  const hedefTamamlandiMi = bugunSayisi >= hedef;
  const toplamKazanc = bugunPrim + bahsis;

  const hedefiKaydet = (e: React.FormEvent) => {
    e.preventDefault();
    const guncel = gunlukHedefKaydet(kuryeId, Number(hedefGirdisi));
    setHedef(guncel);
    setHedefGirdisi(String(guncel));
    setHedefDuzenleAcik(false);
  };

  const bahsisEkle = (eklenecek: number) => {
    if (!Number.isFinite(eklenecek) || eklenecek <= 0) return;
    const guncel = gunlukBahsisKaydet(kuryeId, bahsis + eklenecek);
    setBahsis(guncel);
    setBahsisGirdisi('');
  };

  const bahsisSifirla = () => {
    const guncel = gunlukBahsisKaydet(kuryeId, 0);
    setBahsis(guncel);
    setBahsisGirdisi('');
  };

  return (
    <div
      className={`p-4 rounded-3xl border shadow-md space-y-3 transition-colors ${
        hedefTamamlandiMi
          ? 'bg-emerald-950/35 border-emerald-500/45'
          : 'bg-[#180A1F] border-[#3E1646]'
      }`}
    >
      {/* Üst Satır */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              hedefTamamlandiMi
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {hedefTamamlandiMi ? (
              <Trophy className="w-4 h-4" />
            ) : (
              <Target className="w-4 h-4" />
            )}
          </div>
          <div className="min-w-0">
            <h3 className="text-xs font-extrabold text-white truncate">
              Günlük Hedef & Kazanç
            </h3>
            <p className="text-[11px] text-purple-200/75">
              {hedefTamamlandiMi ? (
                <span className="text-emerald-300 font-bold">
                  Hedef tamamlandı! ({bugunSayisi}/{hedef} paket)
                </span>
              ) : (
                <span>
                  {bugunSayisi}/{hedef} paket • Hedefe{' '}
                  <strong className="text-rose-300">{kalanPaket}</strong> kaldı
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setHedefDuzenleAcik((onceki) => !onceki)}
            className="px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-purple-700/50 text-[11px] font-bold text-purple-200 flex items-center gap-1 cursor-pointer transition-colors"
            title="Günlük hedefi değiştir"
          >
            <Pencil className="w-3 h-3" />
            <span>Hedef: {hedef}</span>
          </button>

          <button
            type="button"
            onClick={() => setBahsisPaneliAcik((onceki) => !onceki)}
            className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors ${
              bahsisPaneliAcik
                ? 'bg-amber-500 text-[#180A1F] border-amber-400'
                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-300'
            }`}
            title="Nakit bahşiş notu ekle"
          >
            <Coins className="w-3 h-3" />
            <span>Bahşiş</span>
          </button>
        </div>
      </div>

      {/* Hedef Düzenleme Satırı */}
      {hedefDuzenleAcik && (
        <form
          onSubmit={hedefiKaydet}
          className="flex items-center gap-2 bg-[#120617] p-2 rounded-2xl border border-purple-800/60"
        >
          <span className="text-[11px] text-purple-200 pl-1.5 whitespace-nowrap">
            Günlük paket:
          </span>
          <input
            type="number"
            min={1}
            max={100}
            value={hedefGirdisi}
            onChange={(e) => setHedefGirdisi(e.target.value)}
            className="w-20 px-2.5 py-1.5 rounded-xl bg-[#1C0922] border border-purple-700/70 text-white text-xs font-bold text-center outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="ml-auto px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Kaydet</span>
          </button>
        </form>
      )}

      {/* İlerleme Çubuğu (Alt hedef öncesi kırmızı/kehribar, hedef sonrası yeşil) */}
      <div className="space-y-1.5">
        <div className="h-2.5 w-full rounded-full bg-[#120617] overflow-hidden border border-purple-900/60">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              hedefTamamlandiMi
                ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                : 'bg-gradient-to-r from-rose-500 to-amber-500'
            }`}
            style={{ width: `${yuzde}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 text-[11px] flex-wrap">
          <span className="text-purple-200/80">
            Prim:{' '}
            <strong className="text-emerald-300 font-mono">
              +{bugunPrim.toLocaleString('tr-TR')} ₺
            </strong>
          </span>
          <span className="text-purple-200/80">
            Bahşiş:{' '}
            <strong className="text-amber-300 font-mono">
              +{bahsis.toLocaleString('tr-TR')} ₺
            </strong>
          </span>
          <span className="text-purple-100 font-bold">
            Toplam:{' '}
            <strong className="text-emerald-400 font-mono">
              {toplamKazanc.toLocaleString('tr-TR')} ₺
            </strong>
          </span>
        </div>
      </div>

      {/* Bahşiş Ekleme Paneli */}
      {bahsisPaneliAcik && (
        <div className="p-2.5 rounded-2xl bg-[#120617] border border-amber-500/30 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5">
              {[10, 20, 50].map((tutar) => (
                <button
                  key={tutar}
                  type="button"
                  onClick={() => bahsisEkle(tutar)}
                  className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 text-[11px] font-bold cursor-pointer transition-colors"
                >
                  +{tutar} ₺
                </button>
              ))}
            </div>
            {bahsis > 0 && (
              <button
                type="button"
                onClick={bahsisSifirla}
                className="px-2 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Sıfırla</span>
              </button>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              bahsisEkle(Number(bahsisGirdisi.replace(',', '.')));
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              inputMode="decimal"
              placeholder="Özel tutar (örn. 35)"
              value={bahsisGirdisi}
              onChange={(e) => setBahsisGirdisi(e.target.value)}
              className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-[#1C0922] border border-purple-700/70 text-white text-xs placeholder:text-purple-300/40 outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#180A1F] text-[11px] font-black flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ekle</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
