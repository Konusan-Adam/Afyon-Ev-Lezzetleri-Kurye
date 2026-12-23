import { useState, useEffect, useRef } from 'react';
import {
  kuryeHeartbeatGonder,
  kuryeKonumunuKaydet
} from './kuryeKonumGonderici';
import {
  androidKonumDurumuOku,
  type CihazGpsDurumu
} from '@/src/MalzemeCekmeceleri/AndroidKopru/AndroidKopruServisi';

interface KuryeKonumYayiniOzellikleri {
  kuryeId: string;
  kuryeAdi: string;
  telefon?: string;
  aracTipi?: string;
  plaka?: string;
  nobetAcik: boolean;
  moladaMi: boolean;
  tasinanPaketIdleri: string[];
  onArkaPlandanDonus?: () => void;
  onKonumTakibiDurdu?: (sebep: string) => void;
}

const HEARTBEAT_ARALIGI_MS = 15000;

const GPS_ACIK_DURUMU: CihazGpsDurumu = {
  gps_acik_mi: true,
  konum_izni: 'verildi',
  gps_durum_mesaji: ''
};

const GPS_IZIN_REDDEDILDI_DURUMU: CihazGpsDurumu = {
  gps_acik_mi: false,
  konum_izni: 'reddedildi',
  gps_durum_mesaji: 'İzin reddedildi'
};

const GPS_SERVIS_KAPALI_DURUMU: CihazGpsDurumu = {
  gps_acik_mi: false,
  konum_izni: 'kapali',
  gps_durum_mesaji: 'Konum servisi kapalı'
};

function gpsDurumuAyniMi(a: CihazGpsDurumu | null, b: CihazGpsDurumu): boolean {
  if (!a) return false;
  return (
    a.gps_acik_mi === b.gps_acik_mi &&
    a.konum_izni === b.konum_izni &&
    a.gps_durum_mesaji === b.gps_durum_mesaji
  );
}

export function useKuryeKonumYayini({
  kuryeId,
  kuryeAdi,
  telefon,
  aracTipi,
  plaka,
  nobetAcik,
  moladaMi,
  tasinanPaketIdleri,
  onArkaPlandanDonus,
  onKonumTakibiDurdu
}: KuryeKonumYayiniOzellikleri) {
  const [yayinAktif, setYayinAktif] = useState(false);
  const [sonKonum, setSonKonum] = useState<{ enlem: number; boylam: number } | null>(null);
  const [hataMesaji, setHataMesaji] = useState<string | null>(null);
  const [gorunurlukYenileSayaci, setGorunurlukYenileSayaci] = useState(0);

  const temizKuryeId = String(kuryeId || '').trim();
  const sonGonderimZamaniRef = useRef<number>(0);
  const sonBasariliKonumZamaniRef = useRef<number>(0);
  const sonHataKoduBirMiRef = useRef<boolean>(false);
  const nobetAcikRef = useRef<boolean>(nobetAcik);
  const moladaMiRef = useRef<boolean>(moladaMi);
  const tasinanPaketIdleriRef = useRef<string[]>(tasinanPaketIdleri);
  const gpsDurumuRef = useRef<CihazGpsDurumu>(GPS_ACIK_DURUMU);
  const sonGonderilenGpsRef = useRef<CihazGpsDurumu | null>(null);
  const sonGercekKonumRef = useRef<{
    enlem: number;
    boylam: number;
    hizKmh: number;
    dogrulukM: number;
    batarya: number;
  } | null>(null);
  const onArkaPlandanDonusRef = useRef(onArkaPlandanDonus);
  const onKonumTakibiDurduRef = useRef(onKonumTakibiDurdu);

  nobetAcikRef.current = nobetAcik;
  moladaMiRef.current = moladaMi;
  onArkaPlandanDonusRef.current = onArkaPlandanDonus;
  onKonumTakibiDurduRef.current = onKonumTakibiDurdu;

  const tasinanPaketAnahtari = tasinanPaketIdleri.join('|');
  useEffect(() => {
    tasinanPaketIdleriRef.current = tasinanPaketIdleri;
  }, [tasinanPaketAnahtari, tasinanPaketIdleri]);

  const sekmeOnPlandaMi = (): boolean => {
    if (typeof document === 'undefined') return true;
    return document.visibilityState === 'visible';
  };

  const guncelGpsDurumunuOku = (): CihazGpsDurumu => {
    const cihazDurumu = androidKonumDurumuOku();
    if (cihazDurumu) {
      // Sekme arka plandayken 'reddedildi' yazma; mevcut son doğrulanmış durumu koru
      if (cihazDurumu.konum_izni === 'reddedildi' && !sekmeOnPlandaMi()) {
        return gpsDurumuRef.current;
      }
      if (cihazDurumu.konum_izni === 'reddedildi' && !sonHataKoduBirMiRef.current) {
        return gpsDurumuRef.current;
      }
      gpsDurumuRef.current = cihazDurumu;
      return cihazDurumu;
    }
    return gpsDurumuRef.current;
  };

  const kaliciIzinReddiDogrula = async (): Promise<boolean> => {
    // Arka plandayken asla 'reddedildi' olarak işaretleme
    if (!sekmeOnPlandaMi()) return false;

    const cihazDurumu = androidKonumDurumuOku();
    // Android APK ortamında gerçek işletim sistemi izni verilmiş veya yalnızca GPS servisi kapalıysa 'reddedildi' değildir
    if (cihazDurumu && cihazDurumu.konum_izni !== 'reddedildi') {
      return false;
    }

    // Web/WebView çift kontrol: permissions.query({ name: 'geolocation' }) gerçekten 'denied' olmalı
    if (
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      try {
        const sonuc = await navigator.permissions.query({
          name: 'geolocation' as PermissionName
        });
        return sonuc.state === 'denied';
      } catch {
        // permissions.query desteklenmiyorsa yalnızca Android native kesin 'reddedildi' dediyse kabul et
        return Boolean(cihazDurumu && cihazDurumu.konum_izni === 'reddedildi');
      }
    }

    return Boolean(cihazDurumu && cihazDurumu.konum_izni === 'reddedildi');
  };

  const gpsDurumunuHeartbeatIleBildir = (
    durum: CihazGpsDurumu,
    zorlaGonder: boolean = false
  ) => {
    // Sekme arka plandayken asla 'reddedildi' gönderme
    if (durum.konum_izni === 'reddedildi' && !sekmeOnPlandaMi()) {
      return;
    }

    gpsDurumuRef.current = durum;
    const degistiMi = !gpsDurumuAyniMi(sonGonderilenGpsRef.current, durum);
    if (!degistiMi && !zorlaGonder) return;

    sonGonderilenGpsRef.current = durum;
    sonGonderimZamaniRef.current = Date.now();

    kuryeHeartbeatGonder(temizKuryeId, tasinanPaketIdleriRef.current, {
      kuryeAdi,
      telefon,
      aracTipi,
      plaka,
      moladaMi: moladaMiRef.current,
      gpsDurumu: durum
    });
  };

  // Arka plandan / ekran kilidinden dönüşte durumu ve GPS takibini tazele
  // Kural: Kurye yalnızca "Güvenli Çıkış" butonuna bastığında çevrimdışı olur;
  // sekme kapanması, arka plana geçiş, mola veya geçici GPS hatası asla çevrimdışı yapmaz.
  useEffect(() => {
    if (!temizKuryeId) return;

    const gorunurlukDegisti = () => {
      if (document.visibilityState === 'visible') {
        onArkaPlandanDonusRef.current?.();
        setGorunurlukYenileSayaci((s) => s + 1);
      }
    };

    document.addEventListener('visibilitychange', gorunurlukDegisti);
    return () => {
      document.removeEventListener('visibilitychange', gorunurlukDegisti);
    };
  }, [temizKuryeId]);

  // Mola modunda çevrimiçi görünürlüğün düşmemesi için periyodik 'molada' sinyali gönder
  useEffect(() => {
    if (!temizKuryeId || !nobetAcik || !moladaMi) return;

    setYayinAktif(false);
    const molaSinyaliGonder = () => {
      const gpsDurum = guncelGpsDurumunuOku();
      sonGonderilenGpsRef.current = gpsDurum;
      kuryeHeartbeatGonder(temizKuryeId, tasinanPaketIdleriRef.current, {
        kuryeAdi,
        telefon,
        aracTipi,
        plaka,
        moladaMi: true,
        gpsDurumu: gpsDurum
      });
    };

    molaSinyaliGonder();
    const molaTimer = setInterval(molaSinyaliGonder, HEARTBEAT_ARALIGI_MS);
    return () => {
      clearInterval(molaTimer);
    };
  }, [temizKuryeId, nobetAcik, moladaMi, kuryeAdi, telefon, aracTipi, plaka, gorunurlukYenileSayaci]);

  // GPS takibi ve 15 saniyelik canlı sinyal (heartbeat)
  useEffect(() => {
    if (!temizKuryeId || !nobetAcik || moladaMi) {
      setYayinAktif(false);
      return;
    }

    let devrede = true;
    let bataryaSeviyesi = 100;
    let bataryaNesnesi: any = null;
    let izinNesnesi: PermissionStatus | null = null;
    let watchId: number | null = null;
    let periyodikInterval: ReturnType<typeof setInterval> | null = null;
    let heartbeatInterval: ReturnType<typeof setInterval> | null = null;

    const bataryaGuncelle = () => {
      if (bataryaNesnesi && typeof bataryaNesnesi.level === 'number') {
        bataryaSeviyesi = Math.max(0, Math.min(100, Math.round(bataryaNesnesi.level * 100)));
      }
    };
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      (navigator as any)
        .getBattery?.()
        .then((bat: any) => {
          bataryaNesnesi = bat;
          bataryaGuncelle();
          bat?.addEventListener?.('levelchange', bataryaGuncelle);
        })
        .catch(() => {});
    }

    const takibiTemizle = () => {
      devrede = false;
      if (periyodikInterval !== null) {
        clearInterval(periyodikInterval);
        periyodikInterval = null;
      }
      if (heartbeatInterval !== null) {
        clearInterval(heartbeatInterval);
        heartbeatInterval = null;
      }
      if (watchId !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchId);
        watchId = null;
      }
      if (izinNesnesi) {
        izinNesnesi.onchange = null;
        izinNesnesi = null;
      }
    };

    const konumHatasiBildir = (sebep: string, gpsDurum: CihazGpsDurumu) => {
      takibiTemizle();
      setYayinAktif(false);
      setHataMesaji(sebep);
      gpsDurumunuHeartbeatIleBildir(gpsDurum, true);
      onKonumTakibiDurduRef.current?.(sebep);
    };

    const gpsServisKapaliUygula = (uyariMesaji: string) => {
      if (!sekmeOnPlandaMi()) return;
      setYayinAktif(false);
      setHataMesaji(uyariMesaji);
      gpsDurumunuHeartbeatIleBildir(GPS_SERVIS_KAPALI_DURUMU, false);
    };

    const konumGuncelle = (
      enlem: number,
      boylam: number,
      hizKmh: number = 0,
      dogrulukM: number = 0,
      zorlaGonder: boolean = false
    ) => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;

      if (
        !Number.isFinite(enlem) ||
        !Number.isFinite(boylam) ||
        enlem === 0 ||
        boylam === 0 ||
        Math.abs(enlem) > 90 ||
        Math.abs(boylam) > 180
      ) {
        return;
      }

      const simdi = Date.now();
      sonBasariliKonumZamaniRef.current = simdi;
      sonHataKoduBirMiRef.current = false;

      const konumKaydi = {
        enlem,
        boylam,
        hizKmh: Math.max(0, Math.round(Number(hizKmh) || 0)),
        dogrulukM: Math.max(0, Math.round(Number(dogrulukM) || 0)),
        batarya: bataryaSeviyesi
      };
      sonGercekKonumRef.current = konumKaydi;

      // Konum başarıyla alındığında GPS/izin durumunu anında sıfırla
      gpsDurumuRef.current = GPS_ACIK_DURUMU;
      const gpsDegisti = !gpsDurumuAyniMi(sonGonderilenGpsRef.current, GPS_ACIK_DURUMU);

      if (!zorlaGonder && !gpsDegisti && simdi - sonGonderimZamaniRef.current < 5000) return;
      sonGonderimZamaniRef.current = simdi;
      sonGonderilenGpsRef.current = GPS_ACIK_DURUMU;

      setSonKonum({ enlem, boylam });
      setYayinAktif(true);
      setHataMesaji(null);

      kuryeKonumunuKaydet({
        kuryeId: temizKuryeId,
        kuryeAdi,
        telefon,
        aracTipi,
        plaka,
        enlem,
        boylam,
        hizKmh: konumKaydi.hizKmh,
        batarya: bataryaSeviyesi,
        dogrulukM: konumKaydi.dogrulukM,
        tamamlandiMi: false,
        aktifSiparisIdleri: tasinanPaketIdleriRef.current,
        gpsDurumu: GPS_ACIK_DURUMU
      });
    };

    const gpsBasarili = (pos: GeolocationPosition, zorlaGonder: boolean = false) => {
      const hamHiz = pos.coords.speed;
      const hiz =
        hamHiz !== null && Number.isFinite(hamHiz) && hamHiz > 0
          ? Math.round(hamHiz * 3.6)
          : 0;
      const dogruluk =
        pos.coords.accuracy && Number.isFinite(pos.coords.accuracy)
          ? Math.round(pos.coords.accuracy)
          : 0;
      konumGuncelle(pos.coords.latitude, pos.coords.longitude, hiz, dogruluk, zorlaGonder);
    };

    const gpsHatasiIsle = (err: GeolocationPositionError) => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;

      // Arka plandayken gelen geçici watchPosition / zaman aşımı / izin hatalarında hemen 'reddedildi' yazma
      if (!sekmeOnPlandaMi()) {
        return;
      }

      if (err.code === 1) {
        const hataZamani = Date.now();
        void kaliciIzinReddiDogrula().then((gercekKaliciRet) => {
          if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;
          if (!sekmeOnPlandaMi()) return;
          // Hata anından sonra taze konum geldiyse bu hatayı yoksay
          if (sonBasariliKonumZamaniRef.current >= hataZamani) return;

          if (!gercekKaliciRet) {
            const cihazDurumu = androidKonumDurumuOku();
            if (cihazDurumu && cihazDurumu.konum_izni === 'kapali') {
              gpsServisKapaliUygula(
                'Konum servisi kapalı görünüyor. Lütfen cihaz konumunu açınız.'
              );
            } else {
              setHataMesaji('Cihaz GPS sinyali bekleniyor. Lütfen konum iznini kontrol ediniz.');
            }
            return;
          }

          sonHataKoduBirMiRef.current = true;
          setYayinAktif(false);
          setHataMesaji(
            'Konum izni kapalı görünüyor. Canlı takip için konum iznini açınız (oturumunuz çevrimiçi kalır).'
          );
          gpsDurumunuHeartbeatIleBildir(GPS_IZIN_REDDEDILDI_DURUMU, false);
        });
        return;
      }

      // Android native köprüsü cihazın konum servisinin kapalı olduğunu kesin bildiriyorsa 'kapali' gönder
      const cihazDurumu = androidKonumDurumuOku();
      if (cihazDurumu && cihazDurumu.konum_izni === 'kapali') {
        gpsServisKapaliUygula(
          'Konum servisi kapalı görünüyor. Lütfen cihaz konumunu açınız.'
        );
        return;
      }

      if (err.code === 2) {
        setHataMesaji('Konum servisi kapalı veya GPS sinyali alınamıyor.');
        return;
      }

      // Tek seferlik zaman aşımı (code === 3) için asla 'reddedildi' veya gps_acik_mi: false yazma
      setHataMesaji('Cihaz GPS sinyali bekleniyor. Lütfen konum iznini açınız.');
    };

    // Açılışta veya ayar ekranından dönüşte yalnızca kesin 'kapali' (konum servisi kapalı) durumunu hemen bildir;
    // 'reddedildi' için mutlaka error.code === 1 + permissions.query('denied') çift kontrolü bekle.
    const baslangicCihazDurumu = androidKonumDurumuOku();
    if (baslangicCihazDurumu && baslangicCihazDurumu.konum_izni === 'kapali' && sekmeOnPlandaMi()) {
      gpsServisKapaliUygula(
        'Konum servisi kapalı görünüyor. Lütfen cihaz konumunu açınız.'
      );
    }

    // Tarayıcı ortamında izin 'granted' olduğunda sıfırlamayı yakala
    if (
      !baslangicCihazDurumu &&
      typeof navigator !== 'undefined' &&
      'permissions' in navigator &&
      typeof navigator.permissions?.query === 'function'
    ) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (!devrede) return;
          izinNesnesi = status;
          status.onchange = () => {
            if (!devrede || androidKonumDurumuOku()) return;
            if (status.state === 'granted') {
              sonHataKoduBirMiRef.current = false;
              gpsDurumuRef.current = GPS_ACIK_DURUMU;
            }
          };
        })
        .catch(() => {});
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      konumHatasiBildir(
        'Cihazda GPS konum servisi bulunamadı. Oturumunuz çevrimiçi kalmaya devam ediyor.',
        GPS_SERVIS_KAPALI_DURUMU
      );
      return () => {
        if (bataryaNesnesi?.removeEventListener) {
          bataryaNesnesi.removeEventListener('levelchange', bataryaGuncelle);
        }
      };
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => gpsBasarili(pos, true),
      gpsHatasiIsle,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
    );

    watchId = navigator.geolocation.watchPosition(
      (pos) => gpsBasarili(pos, false),
      gpsHatasiIsle,
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
    );

    // Hareket halinde veya konum tazelemede 7 saniyede bir GPS ve servis durumu kontrolü
    periyodikInterval = setInterval(() => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;

      const cihazDurumu = androidKonumDurumuOku();
      if (cihazDurumu && cihazDurumu.konum_izni === 'kapali' && sekmeOnPlandaMi()) {
        gpsServisKapaliUygula(
          'Konum servisi kapalı görünüyor. Lütfen cihaz konumunu açınız.'
        );
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => gpsBasarili(pos, false),
        gpsHatasiIsle,
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 4000 }
      );
    }, 7000);

    // Kurye sabit beklerken dahi her 15 saniyede bir taze guncellenme_tarihi & GPS durumu heartbeat'i gönder
    heartbeatInterval = setInterval(() => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;

      const guncelDurum = guncelGpsDurumunuOku();
      const gpsDegisti = !gpsDurumuAyniMi(sonGonderilenGpsRef.current, guncelDurum);
      const simdi = Date.now();
      if (!gpsDegisti && simdi - sonGonderimZamaniRef.current < HEARTBEAT_ARALIGI_MS - 1500) {
        return;
      }

      const mevcutKonum = sonGercekKonumRef.current;
      if (guncelDurum.gps_acik_mi && mevcutKonum) {
        konumGuncelle(
          mevcutKonum.enlem,
          mevcutKonum.boylam,
          mevcutKonum.hizKmh,
          mevcutKonum.dogrulukM,
          true
        );
      } else {
        // Konum kapalı / izin reddedildi veya henüz fix yoksa son bilinen enlem/boylam'ı silmeden güncelle
        gpsDurumunuHeartbeatIleBildir(guncelDurum, true);
      }
    }, HEARTBEAT_ARALIGI_MS);

    return () => {
      takibiTemizle();
      if (bataryaNesnesi?.removeEventListener) {
        bataryaNesnesi.removeEventListener('levelchange', bataryaGuncelle);
      }
    };
  }, [temizKuryeId, nobetAcik, moladaMi, kuryeAdi, telefon, aracTipi, plaka, gorunurlukYenileSayaci]);

  // Taşınan paket listesi değiştiğinde ('yolda' <-> 'bosta') konumu ve durumu anında sunucuya yansıt
  useEffect(() => {
    if (!temizKuryeId || !nobetAcik || moladaMi) return;

    const guncelDurum = guncelGpsDurumunuOku();
    sonGonderimZamaniRef.current = Date.now();
    sonGonderilenGpsRef.current = guncelDurum;

    const mevcutKonum = sonGercekKonumRef.current;
    if (guncelDurum.gps_acik_mi && mevcutKonum) {
      kuryeKonumunuKaydet({
        kuryeId: temizKuryeId,
        kuryeAdi,
        telefon,
        aracTipi,
        plaka,
        enlem: mevcutKonum.enlem,
        boylam: mevcutKonum.boylam,
        hizKmh: mevcutKonum.hizKmh,
        batarya: mevcutKonum.batarya,
        dogrulukM: mevcutKonum.dogrulukM,
        tamamlandiMi: false,
        aktifSiparisIdleri: tasinanPaketIdleri,
        gpsDurumu: guncelDurum
      });
    } else {
      kuryeHeartbeatGonder(temizKuryeId, tasinanPaketIdleri, {
        kuryeAdi,
        telefon,
        aracTipi,
        plaka,
        gpsDurumu: guncelDurum
      });
    }
  }, [
    tasinanPaketAnahtari,
    temizKuryeId,
    nobetAcik,
    moladaMi,
    kuryeAdi,
    telefon,
    aracTipi,
    plaka,
    tasinanPaketIdleri
  ]);

  return { yayinAktif, sonKonum, hataMesaji };
}

