import React, { useMemo, useState } from 'react';
import { CheckCircle2, Calendar, PackageCheck, Wallet } from 'lucide-react';
import { teslimatKuryePayiniGetir } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/TeslimatHakedisHesaplayici';

export interface KuryeTeslimatGecmisiProps {
  teslimEdilenler: any[];
  tabanKuryeUcreti: number;
}

type TarihFiltresi = 'bugun' | 'hafta' | 'tumu';

function teslimatTarihiCozumle(teslimat: any): Date | null {
  const ham =
    teslimat?.teslim_tarihi ||
    teslimat?.tamamlanma_tarihi ||
    teslimat?.teslimTarihi ||
    teslimat?.olusturma_tarihi ||
    teslimat?.olusturmaTarihi;

  if (!ham) return null;
  if (ham instanceof Date) {
    return Number.isNaN(ham.getTime()) ? null : ham;
  }

  const metin = String(ham).trim();
  if (!metin) return null;

  // dd.mm.yyyy veya dd.mm.yyyy HH:mm formatı
  const trEslesme = metin.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (trEslesme) {
    const gun = Number(trEslesme[1]);
    const ay = Number(trEslesme[2]) - 1;
    const yil = Number(trEslesme[3]);
    const saat = Number(trEslesme[4] || 0);
    const dk = Number(trEslesme[5] || 0);
    const tarih = new Date(yil, ay, gun, saat, dk);
    return Number.isNaN(tarih.getTime()) ? null : tarih;
  }

  const parsed = new Date(metin);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function tarihBicimlendir(tarih: Date | null): string {
  if (!tarih) return '';
  try {
    return tarih.toLocaleString('tr-TR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  } catch {
    return '';
  }
}

export const KuryeTeslimatGecmisi: React.FC<KuryeTeslimatGecmisiProps> = ({
  teslimEdilenler,
  tabanKuryeUcreti
}) => {
  const [filtre, setFiltre] = useState<TarihFiltresi>('bugun');

  const suzulenTeslimatlar = useMemo(() => {
    if (filtre === 'tumu') return teslimEdilenler;

    const simdi = new Date();
    const bugunBaslangic = new Date(simdi.getFullYear(), simdi.getMonth(), simdi.getDate()).getTime();
    const haftaBaslangic = bugunBaslangic - 6 * 24 * 60 * 60 * 1000;

    return teslimEdilenler.filter((teslimat) => {
      const tarih = teslimatTarihiCozumle(teslimat);
      if (!tarih) return true;
      const ts = tarih.getTime();
      if (filtre === 'bugun') return ts >= bugunBaslangic;
      return ts >= haftaBaslangic;
    });
  }, [teslimEdilenler, filtre]);

  const toplamPrim = useMemo(() => {
    return suzulenTeslimatlar.reduce(
      (toplam, t) => toplam + teslimatKuryePayiniGetir(t, tabanKuryeUcreti),
      0
    );
  }, [suzulenTeslimatlar, tabanKuryeUcreti]);

  const filtreSekmeleri: { id: TarihFiltresi; etiket: string }[] = [
    { id: 'bugun', etiket: 'Bugün' },
    { id: 'hafta', etiket: 'Bu Hafta' },
    { id: 'tumu', etiket: `Tümü (${teslimEdilenler.length})` }
  ];

  return (
    <div className="space-y-3">
      {/* Üst Özet & Tarih Filtreleri */}
      <div className="p-3.5 rounded-2xl bg-[#180A1F] border border-[#3E1646] space-y-3 shadow-sm">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 bg-[#120617] p-1 rounded-xl border border-purple-800/50">
            {filtreSekmeleri.map((s) => {
              const aktif = filtre === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setFiltre(s.id)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    aktif
                      ? 'bg-amber-500 text-[#180A1F] shadow-sm'
                      : 'text-purple-200/80 hover:text-white'
                  }`}
                >
                  {s.etiket}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5 text-purple-200 font-semibold">
              <PackageCheck className="w-3.5 h-3.5 text-purple-400" />
              <span>{suzulenTeslimatlar.length} paket</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-black font-mono">
              <Wallet className="w-3.5 h-3.5" />
              <span>+{toplamPrim.toLocaleString('tr-TR')} ₺</span>
            </span>
          </div>
        </div>
      </div>

      {/* Liste */}
      {suzulenTeslimatlar.length === 0 ? (
        <div className="py-12 px-5 text-center bg-[#180A1F] rounded-3xl border border-[#3E1646] flex flex-col items-center justify-center space-y-2">
          <CheckCircle2 className="w-9 h-9 text-purple-400 mx-auto opacity-75" />
          <h3 className="font-sans font-extrabold text-white text-sm">
            {filtre === 'bugun'
              ? 'Bugün Henüz Tamamlanan Teslimat Yok'
              : filtre === 'hafta'
              ? 'Bu Hafta Tamamlanan Teslimat Bulunamadı'
              : 'Henüz Tamamlanan Teslimat Yok'}
          </h3>
          <p className="text-xs text-purple-200/75">
            Teslim ettiğiniz paketler burada kurye primleriyle birlikte listelenir.
          </p>
        </div>
      ) : (
        suzulenTeslimatlar.map((teslimat: any) => {
          const kuryePayi = teslimatKuryePayiniGetir(teslimat, tabanKuryeUcreti);
          const urunTutari = Number(teslimat.urun_tutari ?? 0);
          const tarih = teslimatTarihiCozumle(teslimat);
          const tarihMetni = tarihBicimlendir(tarih);

          return (
            <div
              key={teslimat.id || teslimat.siparis_kodu}
              className="p-4 rounded-2xl bg-[#180A1F] border border-[#3E1646] hover:border-purple-700/70 transition-all flex justify-between items-center gap-3 text-xs shadow-sm"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-bold text-white truncate">
                    {teslimat.sube_adi
                      ? `🏪 ${teslimat.sube_adi} • `
                      : teslimat.mutfak_adi || teslimat.mutfakAdi
                      ? `👩‍🍳 ${teslimat.mutfak_adi || teslimat.mutfakAdi} • `
                      : ''}
                    #{teslimat.siparis_kodu || teslimat.siparisKodu || teslimat.id} —{' '}
                    {teslimat.musteri_adi || teslimat.musteriAdi || 'Müşteri'}
                  </span>
                </div>
                <p className="text-[11px] text-purple-200/75 truncate">
                  {teslimat.teslimat_adresi_metni ||
                    teslimat.teslimatAdresiMetni ||
                    teslimat.adres ||
                    'Afyonkarahisar'}
                  {urunTutari > 0 ? ` • Ürün: ${urunTutari.toLocaleString('tr-TR')} ₺` : ''}
                </p>
                {tarihMetni && (
                  <p className="text-[10px] text-purple-300/65 flex items-center gap-1">
                    <Calendar className="w-3 h-3" />
                    <span>{tarihMetni}</span>
                  </p>
                )}
              </div>
              <span className="text-emerald-400 font-black font-mono text-sm shrink-0 pl-2">
                +{kuryePayi.toLocaleString('tr-TR')} ₺
              </span>
            </div>
          );
        })
      )}
    </div>
  );
};
