import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Mail, Save } from 'lucide-react';
import {
  epostaGecerliMi,
  epostaNormalizeEt
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';

interface KuryeEpostaUyariKartiProps {
  onEpostaKaydet: (yeniEposta: string) => Promise<{ basarili: boolean; mesaj?: string }>;
}

export const KuryeEpostaUyariKarti: React.FC<KuryeEpostaUyariKartiProps> = ({
  onEpostaKaydet
}) => {
  const [eposta, setEposta] = useState('');
  const [kaydediliyor, setKaydediliyor] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');

  const gonder = async (olay: React.FormEvent) => {
    olay.preventDefault();
    if (kaydediliyor) return;
    setHataMesaji('');

    const temizEposta = epostaNormalizeEt(eposta);
    if (!epostaGecerliMi(temizEposta)) {
      setHataMesaji('Lütfen geçerli bir e-posta adresi giriniz.');
      return;
    }

    setKaydediliyor(true);
    try {
      const sonuc = await onEpostaKaydet(temizEposta);
      if (!sonuc.basarili) {
        setHataMesaji(sonuc.mesaj || 'E-posta adresi kaydedilemedi.');
      } else {
        setEposta('');
      }
    } finally {
      setKaydediliyor(false);
    }
  };

  return (
    <section
      aria-label="Fatura ve hakediş e-posta ekleme uyarısı"
      className="p-4 rounded-2xl bg-amber-950/35 border border-amber-500/45 space-y-3 shadow-md"
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center text-amber-400 shrink-0">
          <AlertTriangle className="w-5 h-5" />
        </div>
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-extrabold text-white">
              Fatura &amp; Hakediş E-postanız Eksik
            </h2>
            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/45 text-[10px] font-bold text-amber-300">
              Zorunlu
            </span>
          </div>
          <p className="text-xs text-purple-100/80 leading-relaxed">
            Hakediş faturaları, e-Arşiv belgeleri, ödeme dekontları ve hesap bildirimlerinin
            ulaşması için e-posta adresinizi ekleyin.
          </p>
        </div>
      </div>

      <form
        onSubmit={gonder}
        className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
      >
        <div className="relative flex-1">
          <Mail className="w-4 h-4 text-fuchsia-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="email"
            value={eposta}
            onChange={(e) => setEposta(e.target.value)}
            placeholder="ornek@eposta.com"
            autoComplete="email"
            required
            className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-[#16081D] border border-[#4D1E57] focus:border-amber-400 outline-none text-xs text-white placeholder:text-purple-300/45 transition-colors"
          />
        </div>

        <button
          type="submit"
          disabled={kaydediliyor}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors disabled:opacity-60"
        >
          <Save className="w-4 h-4 shrink-0" />
          <span>{kaydediliyor ? 'Kaydediliyor...' : 'E-posta Ekle'}</span>
        </button>
      </form>

      {hataMesaji && (
        <p className="text-xs text-rose-300 flex items-center gap-1.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{hataMesaji}</span>
        </p>
      )}
    </section>
  );
};
