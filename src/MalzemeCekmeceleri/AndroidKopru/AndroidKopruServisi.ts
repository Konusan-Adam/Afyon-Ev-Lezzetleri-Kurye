export interface AfyonKuryeAndroidKopru {
  oturumAyarla?: (kuryeId: string, kuryeAdi: string, rol: string) => void;
  konumProfiliAyarla?: (telefon: string, aracTipi: string, plaka: string, aktifSiparisId: string) => void;
  gorevDurumuAyarla?: (gorevde: boolean) => void;
  molaDurumuAyarla?: (moladaMi: boolean) => void;
  oturumKapat?: () => void;
  zilAyarla?: (seciliKimlik: string, sesSeviyesi: number, ozelSesVeriUrl: string) => void;
  zilCal?: (baslik: string, detay: string, kesintisiz: boolean, sureSn: number) => void;
  zilSustur?: () => void;
  pilMuafiyetiVarMi?: () => boolean;
  pilOptimizasyonuIste?: () => void;
  konumIzniIste?: () => void;
  konumDurumuOku?: () => string;
  uygulamaSurumu?: () => string;
  apkGuncelleIndirVeKur?: (indirmeUrl: string) => void;
}

export type KonumIzniDurumu = 'verildi' | 'reddedildi' | 'kapali';

export interface CihazGpsDurumu {
  gps_acik_mi: boolean;
  konum_izni: KonumIzniDurumu;
  gps_durum_mesaji: string;
}

export interface AndroidUygulamaBilgisi {
  paketAdi: string;
  surumAdi: string;
  surumKodu: number;
}

declare global {
  interface Window {
    AfyonKuryeAndroid?: AfyonKuryeAndroidKopru;
  }
}

function kopruGetir(): AfyonKuryeAndroidKopru | null {
  if (typeof window === 'undefined') return null;
  return window.AfyonKuryeAndroid ?? null;
}

export function androidOrtamiMi(): boolean {
  return kopruGetir() !== null;
}

export function androidOturumAyarla(kuryeId: string, kuryeAdi: string, rol: string = 'kurye'): void {
  try {
    kopruGetir()?.oturumAyarla?.(kuryeId, kuryeAdi, rol);
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidKonumProfiliAyarla(
  telefon: string,
  aracTipi: string = 'Motosiklet',
  plaka: string = '',
  aktifSiparisId: string = ''
): void {
  try {
    kopruGetir()?.konumProfiliAyarla?.(telefon, aracTipi, plaka, aktifSiparisId);
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidGorevDurumuAyarla(gorevde: boolean): void {
  try {
    kopruGetir()?.gorevDurumuAyarla?.(Boolean(gorevde));
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidMolaDurumuAyarla(moladaMi: boolean): boolean {
  try {
    const kopru = kopruGetir();
    if (typeof kopru?.molaDurumuAyarla !== 'function') {
      return false;
    }
    kopru.molaDurumuAyarla(Boolean(moladaMi));
    return true;
  } catch {
    return false;
  }
}

export function androidOturumKapat(): void {
  try {
    kopruGetir()?.oturumKapat?.();
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidZilAyarla(
  seciliKimlik: string,
  sesSeviyesi: number,
  ozelSesVeriUrl: string = ''
): void {
  try {
    const guvenliSeviye = Math.max(0.2, Math.min(1.0, Number(sesSeviyesi) || 0.9));
    kopruGetir()?.zilAyarla?.(seciliKimlik, guvenliSeviye, ozelSesVeriUrl);
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidZilCal(
  baslik: string,
  detay: string,
  kesintisiz: boolean = true,
  sureSn: number = 20
): void {
  try {
    kopruGetir()?.zilCal?.(baslik, detay, kesintisiz, sureSn);
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidZilSustur(): void {
  try {
    kopruGetir()?.zilSustur?.();
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidPilMuafiyetiVarMi(): boolean {
  try {
    const kopru = kopruGetir();
    if (!kopru?.pilMuafiyetiVarMi) return true;
    return Boolean(kopru.pilMuafiyetiVarMi());
  } catch {
    return true;
  }
}

export function androidPilOptimizasyonuIste(): void {
  try {
    kopruGetir()?.pilOptimizasyonuIste?.();
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidKonumIzniIste(): void {
  try {
    kopruGetir()?.konumIzniIste?.();
  } catch {
    // Tarayıcı ortamında sessiz geçiş
  }
}

export function androidKonumDurumuOku(): CihazGpsDurumu | null {
  try {
    const kopru = kopruGetir();
    if (typeof kopru?.konumDurumuOku !== 'function') return null;
    const ham = kopru.konumDurumuOku();
    if (!ham) return null;
    const veri = JSON.parse(ham);
    const izin: KonumIzniDurumu =
      veri.konum_izni === 'verildi' || veri.konum_izni === 'reddedildi' || veri.konum_izni === 'kapali'
        ? veri.konum_izni
        : veri.gps_acik_mi
          ? 'verildi'
          : 'kapali';
    const gpsAcikMi = Boolean(veri.gps_acik_mi) && izin === 'verildi';
    const durumMesaji =
      typeof veri.gps_durum_mesaji === 'string'
        ? veri.gps_durum_mesaji
        : gpsAcikMi
          ? ''
          : izin === 'reddedildi'
            ? 'İzin reddedildi'
            : 'Konum servisi kapalı';
    return {
      gps_acik_mi: gpsAcikMi,
      konum_izni: izin,
      gps_durum_mesaji: durumMesaji
    };
  } catch {
    return null;
  }
}

export function androidUygulamaSurumuGetir(): AndroidUygulamaBilgisi | null {
  try {
    const kopru = kopruGetir();
    if (!kopru?.uygulamaSurumu) return null;
    const ham = kopru.uygulamaSurumu();
    if (!ham) return null;
    const cozumlenmis = JSON.parse(ham);
    return {
      paketAdi: String(cozumlenmis.paketAdi || 'com.afyonevlezzetleri.kurye'),
      surumAdi: String(cozumlenmis.surumAdi || '1.0.0'),
      surumKodu: Number(cozumlenmis.surumKodu || 102)
    };
  } catch {
    return null;
  }
}

export function androidApkGuncelleIndirVeKur(indirmeUrl: string): boolean {
  try {
    const kopru = kopruGetir();
    if (!kopru?.apkGuncelleIndirVeKur) return false;
    kopru.apkGuncelleIndirVeKur(indirmeUrl);
    return true;
  } catch {
    return false;
  }
}
