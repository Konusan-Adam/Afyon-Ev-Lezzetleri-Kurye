import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import {
  androidKonumDurumuOku,
  type CihazGpsDurumu
} from '@/src/MalzemeCekmeceleri/AndroidKopru/AndroidKopruServisi';

export type KuryeHaritaDurumu = 'bosta' | 'yolda' | 'molada' | 'cevrimdisi';

export interface KuryeKonumGonderiVerisi {
  kuryeId: string;
  kuryeAdi: string;
  telefon?: string;
  aracTipi?: string;
  plaka?: string;
  enlem: number;
  boylam: number;
  hizKmh?: number;
  batarya?: number;
  dogrulukM?: number;
  tamamlandiMi?: boolean;
  /** Yalnızca kuryenin gerçekten teslim aldığı / taşıdığı ('yolda' / 'kuryede') sipariş kimlikleri */
  aktifSiparisIdleri?: string[];
  gpsDurumu?: CihazGpsDurumu;
}

export interface KuryeBaslangicSenkronSonucu {
  durum: KuryeHaritaDurumu;
  tasinanSiparisIdleri: string[];
}

function koordinatGecerliMi(enlem: number, boylam: number): boolean {
  return (
    Number.isFinite(enlem) &&
    Number.isFinite(boylam) &&
    enlem !== 0 &&
    boylam !== 0 &&
    Math.abs(enlem) <= 90 &&
    Math.abs(boylam) <= 180
  );
}

function ilkGecerliSiparisIdAl(siparisIdleri?: string[]): string {
  if (!Array.isArray(siparisIdleri) || siparisIdleri.length === 0) return '';
  for (const id of siparisIdleri) {
    const temiz = String(id || '').trim();
    if (temiz) return temiz;
  }
  return '';
}

function siparisBitmisMi(kayit: any): boolean {
  const durum = String(kayit?.durum || '').toLowerCase().trim();
  const asama = String(kayit?.asama || '').toLowerCase().trim();
  return (
    durum === 'teslim_edildi' ||
    durum === 'iptal' ||
    durum === 'iptal_edildi' ||
    durum === 'reddedildi' ||
    asama === 'teslim_edildi' ||
    asama === 'iptal' ||
    asama === 'iptal_edildi'
  );
}

export function mutfakSiparisiKuryedeMi(kayit: any, kuryeId: string): boolean {
  if (!kayit || !kuryeId || kayit.kurye_id !== kuryeId || siparisBitmisMi(kayit)) {
    return false;
  }
  const durum = String(kayit?.durum || '').toLowerCase().trim();
  const asama = String(kayit?.asama || '').toLowerCase().trim();
  return (
    durum === 'yolda' ||
    durum === 'kuryede' ||
    asama === 'kuryede' ||
    kayit?.kurye_teslim_aldi_mi === true
  );
}

export function subeSiparisiKuryedeMi(kayit: any, kuryeId: string): boolean {
  if (!kayit || !kuryeId || kayit.kurye_id !== kuryeId || siparisBitmisMi(kayit)) {
    return false;
  }
  const durum = String(kayit?.durum || '').toLowerCase().trim();
  return durum === 'yolda' || durum === 'kuryede';
}

export async function tasinanAktifSiparisIdleriniGetir(
  kuryeId: string,
  haricSiparisId?: string
): Promise<string[]> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return [];

  const haricTemiz = String(haricSiparisId || '').trim();

  try {
    const [mutfakSiparisleri, subeSiparisleri] = await Promise.all([
      mariaDbSorgula<any>('siparisler', {
        alan: 'kurye_id',
        deger: temizKuryeId,
        maks: 50
      }),
      mariaDbSorgula<any>('sube_siparisleri', {
        alan: 'kurye_id',
        deger: temizKuryeId,
        maks: 50
      })
    ]);

    const tasinanlar: string[] = [];
    for (const s of mutfakSiparisleri || []) {
      const kayitId = String(s?.id || '').trim();
      const kod = String(s?.siparis_kodu || s?.siparisKodu || '').trim();
      if (haricTemiz && (kayitId === haricTemiz || kod === haricTemiz)) continue;
      if (mutfakSiparisiKuryedeMi(s, temizKuryeId)) {
        tasinanlar.push(kayitId || kod);
      }
    }
    for (const s of subeSiparisleri || []) {
      const kayitId = String(s?.id || '').trim();
      const kod = String(s?.siparis_kodu || '').trim();
      if (haricTemiz && (kayitId === haricTemiz || kod === haricTemiz)) continue;
      if (subeSiparisiKuryedeMi(s, temizKuryeId)) {
        tasinanlar.push(kayitId || kod);
      }
    }
    return tasinanlar.filter(Boolean);
  } catch (hata) {
    console.warn('Aktif taşınan sipariş sorgulama uyarısı:', hata);
    return [];
  }
}

function durumAlanlariOlustur(
  hedefDurum: KuryeHaritaDurumu,
  siparisId: string | null,
  simdi: string
): { kullaniciAlanlari: Record<string, any>; konumAlanlari: Record<string, any> } {
  if (hedefDurum === 'yolda' && siparisId) {
    const temel = {
      durum: 'yolda',
      aktif_mi: true,
      cevrimici_mi: true,
      musait_mi: false,
      molada_mi: false,
      gorevde_mi: true,
      siparis_id: siparisId,
      son_durum_zamani: simdi,
      son_sinyal_zamani: simdi,
      guncellenme_tarihi: simdi
    };
    return {
      kullaniciAlanlari: temel,
      konumAlanlari: {
        ...temel,
        gps_aktif_mi: true,
        tamamlandi_mi: false,
        guncellenme_zamani: simdi
      }
    };
  }

  if (hedefDurum === 'molada') {
    const temel = {
      durum: 'molada',
      aktif_mi: true,
      cevrimici_mi: true,
      musait_mi: false,
      molada_mi: true,
      gorevde_mi: false,
      siparis_id: null,
      son_durum_zamani: simdi,
      son_sinyal_zamani: simdi,
      guncellenme_tarihi: simdi
    };
    return {
      kullaniciAlanlari: temel,
      konumAlanlari: {
        ...temel,
        gps_aktif_mi: false,
        tamamlandi_mi: false,
        guncellenme_zamani: simdi
      }
    };
  }

  if (hedefDurum === 'cevrimdisi') {
    const temel = {
      durum: 'cevrimdisi',
      aktif_mi: false,
      cevrimici_mi: false,
      musait_mi: false,
      molada_mi: false,
      gorevde_mi: false,
      siparis_id: siparisId || null,
      son_durum_zamani: simdi,
      son_sinyal_zamani: simdi,
      guncellenme_tarihi: simdi
    };
    return {
      kullaniciAlanlari: temel,
      konumAlanlari: {
        ...temel,
        gps_aktif_mi: false,
        tamamlandi_mi: true,
        guncellenme_zamani: simdi
      }
    };
  }

  const temel = {
    durum: 'bosta',
    aktif_mi: true,
    cevrimici_mi: true,
    musait_mi: true,
    molada_mi: false,
    gorevde_mi: true,
    siparis_id: null,
    son_durum_zamani: simdi,
    son_sinyal_zamani: simdi,
    guncellenme_tarihi: simdi
  };
  return {
    kullaniciAlanlari: temel,
    konumAlanlari: {
      ...temel,
      gps_aktif_mi: true,
      tamamlandi_mi: false,
      guncellenme_zamani: simdi
    }
  };
}

function guvenliCihazGpsDurumuOku(): CihazGpsDurumu | null {
  const cihazDurumu = androidKonumDurumuOku();
  if (!cihazDurumu) return null;
  if (
    cihazDurumu.konum_izni === 'reddedildi' &&
    typeof document !== 'undefined' &&
    document.visibilityState !== 'visible'
  ) {
    return null;
  }
  return cihazDurumu;
}

function gpsDurumAlanlariniGetir(gpsDurumu?: CihazGpsDurumu): CihazGpsDurumu {
  if (gpsDurumu) return gpsDurumu;
  const cihazDurumu = guvenliCihazGpsDurumuOku();
  if (cihazDurumu) return cihazDurumu;
  return {
    gps_acik_mi: true,
    konum_izni: 'verildi',
    gps_durum_mesaji: ''
  };
}

export async function kuryeNobetDurumunuKaydet(
  kuryeId: string,
  hedefDurum: KuryeHaritaDurumu,
  secenekler?: {
    siparisId?: string | null;
    keepalive?: boolean;
    gpsDurumu?: CihazGpsDurumu;
    tamamlandiMi?: boolean;
  }
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return false;

  const simdi = new Date().toISOString();
  const temizSiparisId = secenekler?.siparisId ? String(secenekler.siparisId).trim() : null;
  const gecerliDurum: KuryeHaritaDurumu =
    hedefDurum === 'yolda' && !temizSiparisId ? 'bosta' : hedefDurum;

  const { kullaniciAlanlari, konumAlanlari } = durumAlanlariOlustur(
    gecerliDurum,
    gecerliDurum === 'yolda' || gecerliDurum === 'cevrimdisi' ? temizSiparisId : null,
    simdi
  );
  if (secenekler?.tamamlandiMi !== undefined) {
    konumAlanlari.tamamlandi_mi = secenekler.tamamlandiMi;
  }
  const cozulmusGps = secenekler?.gpsDurumu ?? guvenliCihazGpsDurumuOku();
  const gpsAlanlari = cozulmusGps
    ? {
        gps_acik_mi: cozulmusGps.gps_acik_mi,
        konum_izni: cozulmusGps.konum_izni,
        gps_durum_mesaji: cozulmusGps.gps_durum_mesaji,
        gps_aktif_mi: Boolean(konumAlanlari.gps_aktif_mi) && cozulmusGps.gps_acik_mi
      }
    : {};

  const istekSecenekleri = secenekler?.keepalive ? { keepalive: true } : undefined;

  try {
    const sonuclar = await Promise.allSettled([
      mariaDbBelgeKaydet(
        'kullanicilar',
        temizKuryeId,
        kullaniciAlanlari,
        true,
        istekSecenekleri
      ),
      mariaDbBelgeKaydet(
        'kurye_konumlari',
        temizKuryeId,
        {
          id: temizKuryeId,
          kurye_id: temizKuryeId,
          ...konumAlanlari,
          ...gpsAlanlari
        },
        true,
        istekSecenekleri
      ),
      mariaDbBelgeKaydet(
        'kuryeler',
        temizKuryeId,
        kullaniciAlanlari,
        true,
        istekSecenekleri
      )
    ]);

    return sonuclar.some((s) => s.status === 'fulfilled' && Boolean(s.value));
  } catch (hata) {
    console.warn('Kurye nöbet durumu kaydetme uyarısı:', hata);
    return false;
  }
}

export async function kuryeKonumunuKaydet(
  veri: KuryeKonumGonderiVerisi
): Promise<boolean> {
  const temizKuryeId = String(veri.kuryeId || '').trim();
  if (!temizKuryeId || !koordinatGecerliMi(veri.enlem, veri.boylam)) {
    return false;
  }

  const guncelTarih = new Date().toISOString();
  const ilkTasinanSiparisId = ilkGecerliSiparisIdAl(veri.aktifSiparisIdleri);
  const aktifDurum: KuryeHaritaDurumu = ilkTasinanSiparisId ? 'yolda' : 'bosta';
  const gpsDurum = gpsDurumAlanlariniGetir(veri.gpsDurumu);

  const konumPaketi = {
    id: temizKuryeId,
    kurye_id: temizKuryeId,
    kurye_adi: veri.kuryeAdi || 'Kurye',
    kurye_telefon: veri.telefon || '',
    enlem: Number(veri.enlem),
    boylam: Number(veri.boylam),
    anlik_hiz_kmh: Math.max(0, Math.round(Number(veri.hizKmh) || 0)),
    batarya_yuzde: Math.max(0, Math.min(100, Math.round(Number(veri.batarya ?? 100)))),
    dogruluk_m: Math.max(0, Math.round(Number(veri.dogrulukM) || 0)),
    siparis_id: ilkTasinanSiparisId || null,
    arac_tipi: veri.aracTipi || 'Motosiklet',
    plaka: veri.plaka || '',
    durum: aktifDurum,
    aktif_mi: true,
    cevrimici_mi: true,
    musait_mi: !ilkTasinanSiparisId,
    molada_mi: false,
    gps_aktif_mi: gpsDurum.gps_acik_mi,
    gps_acik_mi: gpsDurum.gps_acik_mi,
    konum_izni: gpsDurum.konum_izni,
    gps_durum_mesaji: gpsDurum.gps_durum_mesaji,
    gorevde_mi: true,
    tamamlandi_mi: veri.tamamlandiMi === true,
    son_sinyal_zamani: guncelTarih,
    guncellenme_tarihi: guncelTarih,
    guncellenme_zamani: guncelTarih
  };

  try {
    const basarili = await mariaDbBelgeKaydet(
      'kurye_konumlari',
      temizKuryeId,
      konumPaketi,
      true,
      { sessizMi: true }
    );
    return basarili;
  } catch (hata) {
    console.warn('Kurye GPS kaydetme uyarısı:', hata);
    return false;
  }
}

export async function kuryeHeartbeatGonder(
  kuryeId: string,
  tasinanSiparisIdleri: string[] = [],
  profilBilgisi?: {
    kuryeAdi?: string;
    telefon?: string;
    aracTipi?: string;
    plaka?: string;
    moladaMi?: boolean;
    gpsDurumu?: CihazGpsDurumu;
  }
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return false;

  const guncelTarih = new Date().toISOString();
  const ilkTasinanSiparisId = ilkGecerliSiparisIdAl(tasinanSiparisIdleri);
  const molada = !ilkTasinanSiparisId && profilBilgisi?.moladaMi === true;
  const aktifDurum: KuryeHaritaDurumu = ilkTasinanSiparisId
    ? 'yolda'
    : molada
      ? 'molada'
      : 'bosta';
  const cozulmusGps = profilBilgisi?.gpsDurumu ?? guvenliCihazGpsDurumuOku();
  const gpsAlanlari = cozulmusGps
    ? {
        gps_acik_mi: cozulmusGps.gps_acik_mi,
        konum_izni: cozulmusGps.konum_izni,
        gps_durum_mesaji: cozulmusGps.gps_durum_mesaji
      }
    : {};

  try {
    const sonuc = await mariaDbBelgeKaydet(
      'kurye_konumlari',
      temizKuryeId,
      {
        id: temizKuryeId,
        kurye_id: temizKuryeId,
        ...(profilBilgisi?.kuryeAdi ? { kurye_adi: profilBilgisi.kuryeAdi } : {}),
        ...(profilBilgisi?.telefon !== undefined ? { kurye_telefon: profilBilgisi.telefon } : {}),
        ...(profilBilgisi?.aracTipi ? { arac_tipi: profilBilgisi.aracTipi } : {}),
        ...(profilBilgisi?.plaka !== undefined ? { plaka: profilBilgisi.plaka } : {}),
        durum: aktifDurum,
        aktif_mi: true,
        cevrimici_mi: true,
        musait_mi: !ilkTasinanSiparisId && !molada,
        molada_mi: molada,
        gorevde_mi: !molada,
        gps_aktif_mi: !molada && (cozulmusGps ? cozulmusGps.gps_acik_mi : true),
        ...gpsAlanlari,
        tamamlandi_mi: false,
        siparis_id: ilkTasinanSiparisId || null,
        son_sinyal_zamani: guncelTarih,
        guncellenme_tarihi: guncelTarih,
        guncellenme_zamani: guncelTarih
      },
      true,
      { sessizMi: true }
    );
    return sonuc;
  } catch (hata) {
    console.warn('Kurye heartbeat gönderme uyarısı:', hata);
    return false;
  }
}

export async function kuryeCevrimdisiYap(
  kuryeId: string,
  secenekler?: {
    keepalive?: boolean;
    siparisId?: string | null;
  }
): Promise<boolean> {
  return await kuryeNobetDurumunuKaydet(kuryeId, 'cevrimdisi', {
    siparisId: secenekler?.siparisId ?? null,
    keepalive: secenekler?.keepalive === true
  });
}

export async function kuryeDurumuYoldaYap(
  kuryeId: string,
  siparisId: string
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  const temizSiparisId = String(siparisId || '').trim();
  if (!temizKuryeId || !temizSiparisId) return false;
  return await kuryeNobetDurumunuKaydet(temizKuryeId, 'yolda', {
    siparisId: temizSiparisId
  });
}

export async function kuryeSiparisSonrasiDurumSifirla(
  kuryeId: string,
  tamamlananSiparisId?: string,
  secenekler?: { moladaMi?: boolean }
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return false;

  const [kalanTasinanlar, mevcutKullanici] = await Promise.all([
    tasinanAktifSiparisIdleriniGetir(temizKuryeId, tamamlananSiparisId),
    secenekler?.moladaMi === undefined
      ? mariaDbBelgeGetir<any>('kullanicilar', temizKuryeId).catch(() => null)
      : Promise.resolve(null)
  ]);

  if (kalanTasinanlar.length > 0) {
    return await kuryeNobetDurumunuKaydet(temizKuryeId, 'yolda', {
      siparisId: kalanTasinanlar[0]
    });
  }

  const moladaMi =
    secenekler?.moladaMi !== undefined
      ? secenekler.moladaMi
      : mevcutKullanici?.molada_mi === true || mevcutKullanici?.durum === 'molada';

  const hedefDurum: KuryeHaritaDurumu = moladaMi ? 'molada' : 'bosta';
  return await kuryeNobetDurumunuKaydet(temizKuryeId, hedefDurum, {
    siparisId: null,
    tamamlandiMi: true
  });
}

export async function kuryeBaslangicDurumunuSenkronizeEt(
  kuryeId: string,
  tercih: { nobetAcik: boolean; moladaMi: boolean }
): Promise<KuryeBaslangicSenkronSonucu> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) {
    return { durum: 'cevrimdisi', tasinanSiparisIdleri: [] };
  }

  const [tasinanlar, mevcutKullanici, mevcutKonum] = await Promise.all([
    tasinanAktifSiparisIdleriniGetir(temizKuryeId),
    mariaDbBelgeGetir<any>('kullanicilar', temizKuryeId).catch(() => null),
    mariaDbBelgeGetir<any>('kurye_konumlari', temizKuryeId).catch(() => null)
  ]);

  let hedefDurum: KuryeHaritaDurumu;
  let hedefSiparisId: string | null = null;

  if (tasinanlar.length > 0) {
    hedefSiparisId = tasinanlar[0];
    hedefDurum = 'yolda';
  } else if (tercih.moladaMi) {
    hedefDurum = 'molada';
  } else {
    hedefDurum = 'bosta';
  }

  const takiliYoldaVar =
    mevcutKullanici?.durum === 'yolda' ||
    mevcutKonum?.durum === 'yolda' ||
    Boolean(mevcutKullanici?.siparis_id) ||
    Boolean(mevcutKonum?.siparis_id);

  if (
    tasinanlar.length === 0 &&
    (takiliYoldaVar ||
      mevcutKullanici?.durum !== hedefDurum ||
      mevcutKonum?.durum !== hedefDurum)
  ) {
    await kuryeNobetDurumunuKaydet(temizKuryeId, hedefDurum, { siparisId: null });
  } else {
    await kuryeNobetDurumunuKaydet(temizKuryeId, hedefDurum, { siparisId: hedefSiparisId });
  }

  return {
    durum: hedefDurum,
    tasinanSiparisIdleri: tasinanlar
  };
}

export async function kuryeKonumunuPasifYap(
  kuryeId: string,
  durum: 'molada' | 'cevrimdisi' = 'molada',
  aktifSiparisIdleri: string[] = []
): Promise<boolean> {
  const ilkTasinanId = ilkGecerliSiparisIdAl(aktifSiparisIdleri);
  if (durum === 'cevrimdisi') {
    return await kuryeCevrimdisiYap(kuryeId, {
      siparisId: ilkTasinanId || null
    });
  }
  return await kuryeNobetDurumunuKaydet(kuryeId, 'molada', { siparisId: null });
}

export async function kuryeDurumunuKaydet(
  kuryeId: string,
  gorevdeMi: boolean,
  aktifSiparisIdleri: string[] = []
): Promise<boolean> {
  const ilkTasinanId = ilkGecerliSiparisIdAl(aktifSiparisIdleri);
  if (!gorevdeMi) {
    return await kuryeNobetDurumunuKaydet(kuryeId, 'molada', { siparisId: null });
  }
  if (ilkTasinanId) {
    return await kuryeNobetDurumunuKaydet(kuryeId, 'yolda', { siparisId: ilkTasinanId });
  }
  return await kuryeNobetDurumunuKaydet(kuryeId, 'bosta', { siparisId: null });
}
