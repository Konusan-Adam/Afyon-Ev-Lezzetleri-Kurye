export function guvenliHttpsAdresiMi(adres: string): boolean {
  try {
    const url = new URL(adres);
    return url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function surumParcalariniCoz(surumMetni: string): number[] {
  const temiz = String(surumMetni || '').trim().replace(/^v/i, '');
  if (!temiz) return [];
  const anaKisim = temiz.split(/[-+]/)[0] || '';
  return anaKisim
    .split('.')
    .map((parca) => {
      const eslesme = parca.match(/\d+/);
      return eslesme ? Number(eslesme[0]) : 0;
    });
}

export function surumDahaYeniMi(uzakSurum: string, yerelSurum: string): boolean {
  const uzakParcalar = surumParcalariniCoz(uzakSurum);
  const yerelParcalar = surumParcalariniCoz(yerelSurum);
  if (uzakParcalar.length === 0 || yerelParcalar.length === 0) return false;

  const uzunluk = Math.max(uzakParcalar.length, yerelParcalar.length);
  for (let i = 0; i < uzunluk; i++) {
    const uzakDeger = uzakParcalar[i] ?? 0;
    const yerelDeger = yerelParcalar[i] ?? 0;
    if (uzakDeger > yerelDeger) return true;
    if (uzakDeger < yerelDeger) return false;
  }
  return false;
}

export interface SurumKarsilastirmaGirdisi {
  yerelKod: number;
  yerelSurum: string;
  yerelZaman: number;
  uzakKod: number;
  uzakSurum: string;
  uzakZaman: number;
}

export function guncellemeGerekliMi(girdi: SurumKarsilastirmaGirdisi): boolean {
  if (girdi.uzakKod > 0 && girdi.yerelKod > 0) {
    if (girdi.uzakKod > girdi.yerelKod) return true;
    if (girdi.uzakKod < girdi.yerelKod) return false;
  }

  if (girdi.uzakSurum && girdi.yerelSurum) {
    if (surumDahaYeniMi(girdi.uzakSurum, girdi.yerelSurum)) return true;
    if (surumDahaYeniMi(girdi.yerelSurum, girdi.uzakSurum)) return false;
  }

  if (girdi.uzakKod > 0 && girdi.yerelKod > 0 && girdi.uzakKod === girdi.yerelKod) {
    return false;
  }

  return girdi.yerelZaman > 0 && girdi.uzakZaman > girdi.yerelZaman + 5000;
}
