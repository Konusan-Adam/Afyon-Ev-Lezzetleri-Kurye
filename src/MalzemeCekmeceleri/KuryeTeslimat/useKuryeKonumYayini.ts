import { useState, useEffect, useRef } from 'react';
import {
  kuryeCevrimdisiYap,
  kuryeHeartbeatGonder,
  kuryeKonumunuKaydet
} from './kuryeKonumGonderici';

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
  const sonCevrimdisiZamaniRef = useRef<number>(0);
  const nobetAcikRef = useRef<boolean>(nobetAcik);
  const moladaMiRef = useRef<boolean>(moladaMi);
  const tasinanPaketIdleriRef = useRef<string[]>(tasinanPaketIdleri);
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

  // Arka plana atılma / sekme kapanma / görünürlük dönüşü yönetimi
  // Not: Ekran kilitlendiğinde, başka uygulamaya geçildiğinde veya panel alta alındığında
  // kurye kesinlikle otomatik çevrimdışı yapılmaz; Android DinleyiciServisi arka planda devam eder.
  useEffect(() => {
    if (!temizKuryeId) return;

    const androidIcindeMi =
      typeof window !== 'undefined' && Boolean((window as any).AfyonKuryeAndroid);

    const sadeceTarayiciKapanisGonder = () => {
      if (androidIcindeMi || !nobetAcikRef.current) return;
      const simdi = Date.now();
      if (simdi - sonCevrimdisiZamaniRef.current < 800) return;
      sonCevrimdisiZamaniRef.current = simdi;
      kuryeCevrimdisiYap(temizKuryeId, {
        keepalive: true,
        siparisId: tasinanPaketIdleriRef.current[0] || null
      });
    };

    const gorunurlukDegisti = () => {
      if (document.visibilityState === 'visible') {
        sonCevrimdisiZamaniRef.current = 0;
        onArkaPlandanDonusRef.current?.();
        setGorunurlukYenileSayaci((s) => s + 1);
      }
    };

    document.addEventListener('visibilitychange', gorunurlukDegisti);
    if (!androidIcindeMi) {
      window.addEventListener('beforeunload', sadeceTarayiciKapanisGonder);
    }

    return () => {
      document.removeEventListener('visibilitychange', gorunurlukDegisti);
      if (!androidIcindeMi) {
        window.removeEventListener('beforeunload', sadeceTarayiciKapanisGonder);
      }
    };
  }, [temizKuryeId]);

  // GPS takibi ve 15 saniyelik canlı sinyal (heartbeat)
  useEffect(() => {
    const androidIcindeMi =
      typeof window !== 'undefined' && Boolean((window as any).AfyonKuryeAndroid);
    const sayfaGizliMi =
      typeof document !== 'undefined' &&
      (document.hidden || document.visibilityState === 'hidden');

    if (!temizKuryeId || !nobetAcik || moladaMi) {
      setYayinAktif(false);
      return;
    }

    // Android uygulamasında ekran kapalı / arka plandayken GPS + heartbeat native DinleyiciServisi tarafından gönderilir
    if (androidIcindeMi && sayfaGizliMi) {
      return;
    }

    let devrede = true;
    let bataryaSeviyesi = 100;
    let bataryaNesnesi: any = null;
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
    };

    const takipDurdurVeCevrimdisiYap = (sebep: string) => {
      takibiTemizle();
      setYayinAktif(false);
      setHataMesaji(sebep);
      kuryeCevrimdisiYap(temizKuryeId, {
        siparisId: tasinanPaketIdleriRef.current[0] || null
      });
      onKonumTakibiDurduRef.current?.(sebep);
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
        typeof window !== 'undefined' &&
        Boolean((window as any).AfyonKuryeAndroid) &&
        typeof document !== 'undefined' &&
        (document.hidden || document.visibilityState === 'hidden')
      ) {
        return;
      }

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

      const konumKaydi = {
        enlem,
        boylam,
        hizKmh: Math.max(0, Math.round(Number(hizKmh) || 0)),
        dogrulukM: Math.max(0, Math.round(Number(dogrulukM) || 0)),
        batarya: bataryaSeviyesi
      };
      sonGercekKonumRef.current = konumKaydi;

      const simdi = Date.now();
      if (!zorlaGonder && simdi - sonGonderimZamaniRef.current < 5000) return;
      sonGonderimZamaniRef.current = simdi;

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
        aktifSiparisIdleri: tasinanPaketIdleriRef.current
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

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      takipDurdurVeCevrimdisiYap('Cihazda GPS konum servisi bulunamadı.');
      return () => {
        if (bataryaNesnesi?.removeEventListener) {
          bataryaNesnesi.removeEventListener('levelchange', bataryaGuncelle);
        }
      };
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => gpsBasarili(pos, true),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          takipDurdurVeCevrimdisiYap('Konum izni reddedildiği için kurye çevrimdışı yapıldı.');
        } else {
          setHataMesaji('Cihaz GPS sinyali bekleniyor. Lütfen konum iznini açınız.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
    );

    watchId = navigator.geolocation.watchPosition(
      (pos) => gpsBasarili(pos, false),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          takipDurdurVeCevrimdisiYap('Konum izni kapatıldığı için kurye çevrimdışı yapıldı.');
        } else {
          setHataMesaji('Cihaz GPS izni bekleniyor veya sinyal zayıf.');
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
    );

    // Hareket halinde veya konum tazelemede 7 saniyede bir GPS kontrolü
    periyodikInterval = setInterval(() => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;
      if (
        typeof window !== 'undefined' &&
        Boolean((window as any).AfyonKuryeAndroid) &&
        typeof document !== 'undefined' &&
        (document.hidden || document.visibilityState === 'hidden')
      ) {
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => gpsBasarili(pos, false),
        (err) => {
          if (err.code === err.PERMISSION_DENIED) {
            takipDurdurVeCevrimdisiYap('Konum takibi durduruldu.');
          }
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 4000 }
      );
    }, 7000);

    // Kurye sabit beklerken dahi her 15 saniyede bir taze guncellenme_tarihi & son_sinyal_zamani heartbeat'i gönder
    heartbeatInterval = setInterval(() => {
      if (!devrede || !nobetAcikRef.current || moladaMiRef.current) return;
      if (
        typeof window !== 'undefined' &&
        Boolean((window as any).AfyonKuryeAndroid) &&
        typeof document !== 'undefined' &&
        (document.hidden || document.visibilityState === 'hidden')
      ) {
        return;
      }

      const simdi = Date.now();
      if (simdi - sonGonderimZamaniRef.current < HEARTBEAT_ARALIGI_MS - 1500) return;

      const mevcutKonum = sonGercekKonumRef.current;
      if (mevcutKonum) {
        konumGuncelle(
          mevcutKonum.enlem,
          mevcutKonum.boylam,
          mevcutKonum.hizKmh,
          mevcutKonum.dogrulukM,
          true
        );
      } else {
        sonGonderimZamaniRef.current = simdi;
        kuryeHeartbeatGonder(temizKuryeId, tasinanPaketIdleriRef.current, {
          kuryeAdi,
          telefon,
          aracTipi,
          plaka
        });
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
    const androidIcindeMi =
      typeof window !== 'undefined' && Boolean((window as any).AfyonKuryeAndroid);
    const sayfaGizliMi =
      typeof document !== 'undefined' &&
      (document.hidden || document.visibilityState === 'hidden');
    if (!temizKuryeId || !nobetAcik || moladaMi || (androidIcindeMi && sayfaGizliMi)) return;

    sonGonderimZamaniRef.current = Date.now();
    const mevcutKonum = sonGercekKonumRef.current;
    if (mevcutKonum) {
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
        aktifSiparisIdleri: tasinanPaketIdleri
      });
    } else {
      kuryeHeartbeatGonder(temizKuryeId, tasinanPaketIdleri, {
        kuryeAdi,
        telefon,
        aracTipi,
        plaka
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
