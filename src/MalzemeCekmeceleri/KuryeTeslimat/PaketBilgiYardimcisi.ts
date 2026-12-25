export interface OdemeCozumlemeSonucu {
  tip: 'online' | 'nakit' | 'kart' | 'bilinmiyor';
  tahsilatGerekliMi: boolean;
  kisaEtiket: string;
  etiket: string;
}

export interface HaritaNoktaBilgisi {
  enlem: number;
  boylam: number;
  ad: string;
  adres: string;
  telefon: string;
  gercekKoordinatMi: boolean;
}

const AFYON_MERKEZ_VARSAYILAN = { enlem: 38.7612, boylam: 30.542 };

function gecerliSayi(deger: any): number | null {
  const n = Number(deger);
  return Number.isFinite(n) && Math.abs(n) > 0.01 ? n : null;
}

export function odemeBilgisiCozumle(siparis: any): OdemeCozumlemeSonucu {
  const hamYontem = String(
    siparis?.odeme_yontemi ??
      siparis?.odemeYontemi ??
      siparis?.odeme_tipi ??
      siparis?.odemeTipi ??
      siparis?.odeme_sekli ??
      siparis?.odemeSekli ??
      ''
  )
    .trim()
    .toLowerCase();

  const odemeDurumu = String(siparis?.odeme_durumu ?? siparis?.odemeDurumu ?? '')
    .trim()
    .toLowerCase();

  const kapidaMi =
    siparis?.kapida_odeme_mi === true ||
    siparis?.kapidaOdemeMi === true ||
    hamYontem.includes('kapida') ||
    hamYontem.includes('kapıda');

  if (
    hamYontem.includes('nakit') ||
    hamYontem === 'cash' ||
    (kapidaMi && !hamYontem.includes('kart') && !hamYontem.includes('pos'))
  ) {
    return {
      tip: 'nakit',
      tahsilatGerekliMi: true,
      kisaEtiket: 'Kapıda Nakit',
      etiket: 'Kapıda Nakit Tahsilat'
    };
  }

  if (hamYontem.includes('pos') || (kapidaMi && hamYontem.includes('kart'))) {
    return {
      tip: 'kart',
      tahsilatGerekliMi: true,
      kisaEtiket: 'Kapıda POS',
      etiket: 'Kapıda Kart / POS'
    };
  }

  if (
    hamYontem.includes('online') ||
    hamYontem.includes('iyzico') ||
    hamYontem.includes('paytr') ||
    hamYontem.includes('kredi') ||
    hamYontem.includes('kart') ||
    hamYontem.includes('havale') ||
    hamYontem.includes('eft') ||
    odemeDurumu === 'odendi' ||
    odemeDurumu === 'ödendi' ||
    siparis?.odendi_mi === true
  ) {
    return {
      tip: 'online',
      tahsilatGerekliMi: false,
      kisaEtiket: 'Online Ödendi',
      etiket: 'Online Ödendi (Tahsilat Yok)'
    };
  }

  return {
    tip: 'bilinmiyor',
    tahsilatGerekliMi: false,
    kisaEtiket: 'Tahsilat Belirtilmedi',
    etiket: 'Sipariş Tutarı'
  };
}

export function whatsappMesajLinkiOlustur(
  telefon: string,
  siparisKodu: string,
  musteriAdi?: string
): string {
  const rakamlar = String(telefon || '').replace(/\D/g, '');
  if (rakamlar.length < 10) return '';

  let uluslararasi = rakamlar;
  if (rakamlar.length === 10) {
    uluslararasi = `90${rakamlar}`;
  } else if (rakamlar.length === 11 && rakamlar.startsWith('0')) {
    uluslararasi = `90${rakamlar.slice(1)}`;
  } else if (!rakamlar.startsWith('90') && rakamlar.length > 10) {
    uluslararasi = `90${rakamlar.slice(-10)}`;
  }

  const selam = musteriAdi ? `Merhaba ${musteriAdi},` : 'Merhaba,';
  const metin = `${selam} Afyon Ev Lezzetleri #${siparisKodu} nolu siparişinizle yoldayım, kısa süre içinde adresinizde olacağım.`;
  return `https://wa.me/${uluslararasi}?text=${encodeURIComponent(metin)}`;
}

export function noktaKonumCozumle(paket: any): {
  baslangicNoktasi: HaritaNoktaBilgisi | null;
  musteriNoktasi: HaritaNoktaBilgisi;
} {
  const mEnlem =
    gecerliSayi(paket?.musteri_konum?.enlem) ??
    gecerliSayi(paket?.musteriKonum?.enlem) ??
    gecerliSayi(paket?.musteri_enlem) ??
    gecerliSayi(paket?.enlem);
  const mBoylam =
    gecerliSayi(paket?.musteri_konum?.boylam) ??
    gecerliSayi(paket?.musteriKonum?.boylam) ??
    gecerliSayi(paket?.musteri_boylam) ??
    gecerliSayi(paket?.boylam);

  const gercekMusteriKoordinati = mEnlem !== null && mBoylam !== null;
  const musteriNoktasi: HaritaNoktaBilgisi = {
    enlem: mEnlem ?? AFYON_MERKEZ_VARSAYILAN.enlem,
    boylam: mBoylam ?? AFYON_MERKEZ_VARSAYILAN.boylam,
    ad: String(paket?.musteriAdi || paket?.musteri_adi || 'Müşteri'),
    adres: String(
      paket?.teslimat_adresi_metni ||
        paket?.teslimatAdresiMetni ||
        paket?.adres ||
        'Afyonkarahisar'
    ),
    telefon: String(paket?.musteri_telefon || paket?.telefon || ''),
    gercekKoordinatMi: gercekMusteriKoordinati
  };

  const bEnlem =
    gecerliSayi(paket?.mutfak_konum?.enlem) ??
    gecerliSayi(paket?.sube_konum?.enlem) ??
    gecerliSayi(paket?.mutfak_enlem) ??
    gecerliSayi(paket?.sube_enlem);
  const bBoylam =
    gecerliSayi(paket?.mutfak_konum?.boylam) ??
    gecerliSayi(paket?.sube_konum?.boylam) ??
    gecerliSayi(paket?.mutfak_boylam) ??
    gecerliSayi(paket?.sube_boylam);

  const baslangicAd = String(
    paket?.sube_adi || paket?.mutfak_adi || paket?.mutfakAdi || 'Mutfak / Şube'
  );
  const baslangicAdres = String(
    paket?.sube_adresi || paket?.mutfak_adresi || paket?.isletme_adresi || ''
  );
  const baslangicTelefon = String(
    paket?.sube_telefon || paket?.mutfak_telefon || paket?.isletme_telefon || ''
  );

  const baslangicNoktasi: HaritaNoktaBilgisi | null =
    bEnlem !== null && bBoylam !== null
      ? {
          enlem: bEnlem,
          boylam: bBoylam,
          ad: baslangicAd,
          adres: baslangicAdres,
          telefon: baslangicTelefon,
          gercekKoordinatMi: true
        }
      : null;

  return { baslangicNoktasi, musteriNoktasi };
}
