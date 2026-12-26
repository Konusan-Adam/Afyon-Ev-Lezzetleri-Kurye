import {
  gercekMesafeMetreHesapla,
  tahminiSureDakikaHesapla
} from '@/src/MalzemeCekmeceleri/CanliTakip/mesafeVeSureHesaplayici';
import { kuryeKimligiEslesiyorMu } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import { noktaKonumCozumle } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/PaketBilgiYardimcisi';

export interface SiraliRotaDuragi {
  anahtar: string;
  kayit: any;
  kaynakTipi: 'mutfak' | 'sube';
  siparisKodu: string;
  asamaEtiketi: 'Alış' | 'Teslim';
  baslik: string;
  adres: string;
  enlem: number;
  boylam: number;
  gercekKoordinatMi: boolean;
  adimMesafeMetre: number;
  adimSureDakika: number;
}

export interface CokluRotaSonucu {
  duraklar: SiraliRotaDuragi[];
  toplamMesafeMetre: number;
  tahminiToplamSureDk: number;
  gercekKuryeKonumuMu: boolean;
  eksikKoordinatSayisi: number;
  cokluGoogleMapsLinki: string;
}

const AFYON_MERKEZ = { enlem: 38.7569, boylam: 30.5387 };

function siparisAlindiMi(kayit: any): boolean {
  const durum = String(kayit?.durum || '').toLowerCase().trim();
  const asama = String(kayit?.asama || '').toLowerCase().trim();
  return (
    durum === 'yolda' ||
    durum === 'kuryede' ||
    asama === 'kuryede' ||
    asama === 'kurye_geliyor_musteriye' ||
    kayit?.kurye_teslim_aldi_mi === true
  );
}

interface AdayDurak {
  anahtar: string;
  kayit: any;
  kaynakTipi: 'mutfak' | 'sube';
  siparisKodu: string;
  asamaEtiketi: 'Alış' | 'Teslim';
  baslik: string;
  adres: string;
  enlem: number;
  boylam: number;
  gercekKoordinatMi: boolean;
  oncelik: number;
}

export function siraliRotaDuraklariniOlustur(
  aktifSubeSiparisleri: any[],
  aktifPaketler: any[],
  kuryeId: string,
  kuryeKonum?: { enlem: number; boylam: number } | null
): CokluRotaSonucu {
  const adaylar: AdayDurak[] = [];

  const ekle = (kayit: any, kaynakTipi: 'mutfak' | 'sube') => {
    if (!kayit || !kuryeKimligiEslesiyorMu(kayit?.kurye_id, kuryeId)) return;

    const siparisKodu = String(kayit?.siparis_kodu || kayit?.siparisKodu || kayit?.id || '');
    const { baslangicNoktasi, musteriNoktasi } = noktaKonumCozumle(kayit);
    const alindiMi = siparisAlindiMi(kayit);
    const alisHedefiMi = !alindiMi && Boolean(baslangicNoktasi);
    const hedef = alisHedefiMi && baslangicNoktasi ? baslangicNoktasi : musteriNoktasi;

    adaylar.push({
      anahtar: `${kaynakTipi}-${kayit?.id || siparisKodu}`,
      kayit,
      kaynakTipi,
      siparisKodu,
      asamaEtiketi: alisHedefiMi ? 'Alış' : 'Teslim',
      baslik: hedef.ad,
      adres: hedef.adres || 'Afyonkarahisar',
      enlem: hedef.enlem,
      boylam: hedef.boylam,
      gercekKoordinatMi: hedef.gercekKoordinatMi,
      // Elde taşınan (Teslim) paketler ile koordinatı belli duraklara öncelik ver
      oncelik: hedef.gercekKoordinatMi ? 0 : 1
    });
  };

  for (const s of aktifSubeSiparisleri || []) ekle(s, 'sube');
  for (const p of aktifPaketler || []) ekle(p, 'mutfak');

  const gercekKuryeKonumuMu =
    Boolean(kuryeKonum) &&
    Number.isFinite(kuryeKonum?.enlem) &&
    Number.isFinite(kuryeKonum?.boylam) &&
    Math.abs(Number(kuryeKonum?.enlem)) > 0.01 &&
    Math.abs(Number(kuryeKonum?.boylam)) > 0.01;

  let mevcutEnlem = gercekKuryeKonumuMu ? Number(kuryeKonum!.enlem) : AFYON_MERKEZ.enlem;
  let mevcutBoylam = gercekKuryeKonumuMu ? Number(kuryeKonum!.boylam) : AFYON_MERKEZ.boylam;

  const kalanlar = [...adaylar];
  const duraklar: SiraliRotaDuragi[] = [];
  let toplamMesafeMetre = 0;

  while (kalanlar.length > 0) {
    let enIyiIndeks = 0;
    let enKisaMesafe = Number.POSITIVE_INFINITY;

    for (let i = 0; i < kalanlar.length; i++) {
      const aday = kalanlar[i];
      const mesafe = gercekMesafeMetreHesapla(
        mevcutEnlem,
        mevcutBoylam,
        aday.enlem,
        aday.boylam
      );
      const agirlikliMesafe = aday.oncelik === 0 ? mesafe : mesafe + 50000;
      if (agirlikliMesafe < enKisaMesafe) {
        enKisaMesafe = agirlikliMesafe;
        enIyiIndeks = i;
      }
    }

    const secilen = kalanlar.splice(enIyiIndeks, 1)[0];
    const adimMesafeMetre = gercekMesafeMetreHesapla(
      mevcutEnlem,
      mevcutBoylam,
      secilen.enlem,
      secilen.boylam
    );
    const adimSureDakika = tahminiSureDakikaHesapla(adimMesafeMetre);

    duraklar.push({
      anahtar: secilen.anahtar,
      kayit: secilen.kayit,
      kaynakTipi: secilen.kaynakTipi,
      siparisKodu: secilen.siparisKodu,
      asamaEtiketi: secilen.asamaEtiketi,
      baslik: secilen.baslik,
      adres: secilen.adres,
      enlem: secilen.enlem,
      boylam: secilen.boylam,
      gercekKoordinatMi: secilen.gercekKoordinatMi,
      adimMesafeMetre,
      adimSureDakika
    });

    if (secilen.gercekKoordinatMi) {
      toplamMesafeMetre += adimMesafeMetre;
      mevcutEnlem = secilen.enlem;
      mevcutBoylam = secilen.boylam;
    }
  }

  const tahminiToplamSureDk = tahminiSureDakikaHesapla(toplamMesafeMetre);
  const eksikKoordinatSayisi = duraklar.filter((d) => !d.gercekKoordinatMi).length;

  const gercekDuraklar = duraklar.filter((d) => d.gercekKoordinatMi);
  let cokluGoogleMapsLinki = '';
  if (gercekDuraklar.length >= 2) {
    const baslangic = `${
      gercekKuryeKonumuMu ? Number(kuryeKonum!.enlem) : AFYON_MERKEZ.enlem
    },${gercekKuryeKonumuMu ? Number(kuryeKonum!.boylam) : AFYON_MERKEZ.boylam}`;
    const enSonIndeks = Math.min(gercekDuraklar.length - 1, 9);
    const sonDurak = gercekDuraklar[enSonIndeks];
    const araDuraklar = gercekDuraklar
      .slice(0, enSonIndeks)
      .map((d) => `${d.enlem},${d.boylam}`)
      .join('|');
    const parametreler = new URLSearchParams({
      api: '1',
      origin: baslangic,
      destination: `${sonDurak.enlem},${sonDurak.boylam}`,
      travelmode: 'driving'
    });
    if (araDuraklar) {
      parametreler.set('waypoints', araDuraklar);
    }
    cokluGoogleMapsLinki = `https://www.google.com/maps/dir/?${parametreler.toString()}`;
  }

  return {
    duraklar,
    toplamMesafeMetre,
    tahminiToplamSureDk,
    gercekKuryeKonumuMu,
    eksikKoordinatSayisi,
    cokluGoogleMapsLinki
  };
}
