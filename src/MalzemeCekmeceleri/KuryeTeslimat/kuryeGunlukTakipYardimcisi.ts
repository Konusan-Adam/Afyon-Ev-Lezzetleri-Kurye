const VARSAYILAN_GUNLUK_HEDEF = 10;

export function bugununAnahtariGetir(): string {
  const simdi = new Date();
  const yil = simdi.getFullYear();
  const ay = String(simdi.getMonth() + 1).padStart(2, '0');
  const gun = String(simdi.getDate()).padStart(2, '0');
  return `${yil}-${ay}-${gun}`;
}

export function teslimatTarihiCozumle(teslimat: any): Date | null {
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

export function bugununTeslimatlariniSuz(teslimEdilenler: any[]): any[] {
  const simdi = new Date();
  const bugunBaslangic = new Date(
    simdi.getFullYear(),
    simdi.getMonth(),
    simdi.getDate()
  ).getTime();

  return (teslimEdilenler || []).filter((t) => {
    const tarih = teslimatTarihiCozumle(t);
    if (!tarih) return false;
    return tarih.getTime() >= bugunBaslangic;
  });
}

function hedefAnahtari(kuryeId: string): string {
  return `afyon_kurye_gunluk_hedef_${kuryeId || 'genel'}`;
}

function bahsisAnahtari(kuryeId: string): string {
  return `afyon_kurye_gunluk_bahsis_${kuryeId || 'genel'}_${bugununAnahtariGetir()}`;
}

export function gunlukHedefOku(kuryeId: string): number {
  if (typeof window === 'undefined') return VARSAYILAN_GUNLUK_HEDEF;
  try {
    const ham = Number(localStorage.getItem(hedefAnahtari(kuryeId)));
    if (Number.isFinite(ham) && ham >= 1 && ham <= 100) {
      return Math.round(ham);
    }
  } catch {
    // Depolama okunamazsa varsayılan dön
  }
  return VARSAYILAN_GUNLUK_HEDEF;
}

export function gunlukHedefKaydet(kuryeId: string, yeniHedef: number): number {
  const sinirli = Math.max(1, Math.min(100, Math.round(Number(yeniHedef) || VARSAYILAN_GUNLUK_HEDEF)));
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(hedefAnahtari(kuryeId), String(sinirli));
    } catch {
      // Depolama yazılamazsa bellek içinde devam et
    }
  }
  return sinirli;
}

export function gunlukBahsisOku(kuryeId: string): number {
  if (typeof window === 'undefined') return 0;
  try {
    const ham = Number(localStorage.getItem(bahsisAnahtari(kuryeId)));
    if (Number.isFinite(ham) && ham >= 0) {
      return Math.round(ham * 100) / 100;
    }
  } catch {
    // Yoksay
  }
  return 0;
}

export function gunlukBahsisKaydet(kuryeId: string, tutar: number): number {
  const sinirli = Math.max(0, Math.round((Number(tutar) || 0) * 100) / 100);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(bahsisAnahtari(kuryeId), String(sinirli));
    } catch {
      // Yoksay
    }
  }
  return sinirli;
}
