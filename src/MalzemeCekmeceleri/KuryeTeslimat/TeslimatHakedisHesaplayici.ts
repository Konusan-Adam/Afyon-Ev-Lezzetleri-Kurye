import { KomisyonAyarTipi } from '@/src/veritabani/VeriTipleri';
import { komisyonHesapla } from '@/src/MalzemeCekmeceleri/komisyonServisi';
import { kuryeAyarlariniGetir } from '@/src/MalzemeCekmeceleri/useKuryeAyarlari';

export interface AyrilmisSiparisTutarlari {
  toplamTutar: number;
  urunTutari: number;
  teslimatUcreti: number;
  kuryePayi: number;
  komisyonOrani: number;
  komisyonTutari: number;
  platformBedeli: number;
  netHakedis: number;
}

function yuvarla(deger: number): number {
  return Math.round((Number.isFinite(deger) ? deger : 0) * 100) / 100;
}

export function teslimatKuryePayiniGetir(
  siparis: any,
  tabanKuryeUcreti?: number
): number {
  const kayitliKuryePayi = Number(
    siparis?.kurye_payi ?? siparis?.kurye_ucreti ?? siparis?.kuryePayi ?? 0
  );
  if (Number.isFinite(kayitliKuryePayi) && kayitliKuryePayi > 0) {
    return yuvarla(kayitliKuryePayi);
  }

  const teslimatUcreti = Number(
    siparis?.teslimat_ucreti ?? siparis?.teslimatUcreti ?? 0
  );
  if (Number.isFinite(teslimatUcreti) && teslimatUcreti > 0) {
    return yuvarla(teslimatUcreti);
  }

  const taban = Number(
    tabanKuryeUcreti ?? kuryeAyarlariniGetir().taban_ucret ?? 35
  );
  return Math.max(0, yuvarla(taban || 35));
}

export function siparisTutarlariniAyristir(
  siparis: any,
  komisyonAyarlari: KomisyonAyarTipi[] = [],
  tabanKuryeUcreti?: number
): AyrilmisSiparisTutarlari {
  const toplamTutar = Math.max(
    0,
    yuvarla(
      Number(siparis?.toplam_tutar ?? siparis?.tutar ?? siparis?.toplamTutar ?? 0) || 0
    )
  );

  let teslimatUcreti = Math.max(
    0,
    yuvarla(Number(siparis?.teslimat_ucreti ?? siparis?.teslimatUcreti ?? 0) || 0)
  );
  const kayitliUrunTutari = Number(
    siparis?.urun_tutari ?? siparis?.urunTutari ?? 0
  );

  if (
    teslimatUcreti === 0 &&
    Number.isFinite(kayitliUrunTutari) &&
    kayitliUrunTutari > 0 &&
    toplamTutar > kayitliUrunTutari
  ) {
    teslimatUcreti = yuvarla(toplamTutar - kayitliUrunTutari);
  }

  const urunTutari = Math.max(0, yuvarla(toplamTutar - teslimatUcreti));
  const kuryePayi = teslimatKuryePayiniGetir(
    { ...siparis, teslimat_ucreti: teslimatUcreti },
    tabanKuryeUcreti
  );
  const mutfakId = String(siparis?.mutfak_id || siparis?.sube_id || '');

  if (komisyonAyarlari.length > 0) {
    const sonuc = komisyonHesapla(
      toplamTutar,
      komisyonAyarlari,
      mutfakId,
      teslimatUcreti
    );
    return {
      toplamTutar,
      urunTutari: sonuc.urunTutari,
      teslimatUcreti,
      kuryePayi,
      komisyonOrani: sonuc.komisyonOrani,
      komisyonTutari: sonuc.komisyonTutari,
      platformBedeli: sonuc.platformBedeli,
      netHakedis: sonuc.netHakedis
    };
  }

  const platformBedeli = Math.max(
    0,
    yuvarla(Number(siparis?.platform_bedeli ?? 0) || 0)
  );
  let komisyonOrani = Math.max(0, Number(siparis?.komisyon_orani ?? 0) || 0);
  let komisyonTutari = Math.max(
    0,
    yuvarla(Number(siparis?.komisyon_tutari ?? 0) || 0)
  );

  if (komisyonOrani > 0) {
    komisyonTutari = yuvarla((urunTutari * komisyonOrani) / 100);
  } else if (
    komisyonTutari > 0 &&
    teslimatUcreti > 0 &&
    toplamTutar > 0 &&
    !(kayitliUrunTutari > 0)
  ) {
    // Eski kayıt toplam_tutar üzerinden komisyonlandıysa oranını koruyup urun_tutari'na indirge
    const eskiNet = Number(siparis?.net_hakedis ?? 0) || 0;
    const eskiToplamDagilim = komisyonTutari + platformBedeli + eskiNet;
    if (Math.abs(eskiToplamDagilim - toplamTutar) < 0.5) {
      const tahminiOran = komisyonTutari / toplamTutar;
      komisyonOrani = yuvarla(tahminiOran * 100);
      komisyonTutari = yuvarla(urunTutari * tahminiOran);
    }
  }

  komisyonTutari = Math.min(urunTutari, komisyonTutari);
  const netHakedis = Math.max(
    0,
    yuvarla(urunTutari - komisyonTutari - platformBedeli)
  );

  return {
    toplamTutar,
    urunTutari,
    teslimatUcreti,
    kuryePayi,
    komisyonOrani,
    komisyonTutari,
    platformBedeli,
    netHakedis
  };
}
