import { KomisyonAyarTipi } from '@/src/veritabani/VeriTipleri';

export interface KomisyonHesapSonucu {
  urunTutari: number;
  teslimatUcreti: number;
  komisyonOrani: number;
  komisyonTutari: number;
  platformBedeli: number;
  netHakedis: number;
}

export const komisyonHesapla = (
  toplamTutar: number,
  ayarlar: KomisyonAyarTipi[],
  mutfakId: string,
  teslimatUcreti: number = 0
): KomisyonHesapSonucu => {
  const guvenliToplam = Math.max(0, Number(toplamTutar) || 0);
  const guvenliTeslimat = Math.max(0, Number(teslimatUcreti) || 0);
  const urunTutari = Math.max(
    0,
    Math.round((guvenliToplam - guvenliTeslimat) * 100) / 100
  );

  // 1. Mutfak özel ayarı var mı?
  const mutfakAyari = ayarlar.find(
    (a) => a.tip === 'mutfak' && a.hedefId === mutfakId && a.aktif_mi
  );
  // 2. Genel ayar?
  const genelAyar = ayarlar.find((a) => a.tip === 'genel' && a.aktif_mi);

  const aktifAyar = mutfakAyari || genelAyar;

  if (!aktifAyar) {
    return {
      urunTutari,
      teslimatUcreti: guvenliTeslimat,
      komisyonOrani: 0,
      komisyonTutari: 0,
      platformBedeli: 0,
      netHakedis: urunTutari
    };
  }

  const komisyonOrani = Number(aktifAyar.oran) || 0;
  const komisyonTutari =
    Math.round(((urunTutari * komisyonOrani) / 100) * 100) / 100;
  const platformBedeli = Number(aktifAyar.platformSabitUcret) || 0;
  const netHakedis = Math.max(
    0,
    Math.round((urunTutari - komisyonTutari - platformBedeli) * 100) / 100
  );

  return {
    urunTutari,
    teslimatUcreti: guvenliTeslimat,
    komisyonOrani,
    komisyonTutari,
    platformBedeli,
    netHakedis
  };
};

