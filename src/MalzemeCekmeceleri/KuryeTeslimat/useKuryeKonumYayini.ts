import { useState, useEffect, useRef } from 'react';
import {
  kuryeKonumunuKaydet,
  kuryeKonumunuPasifYap
} from './kuryeKonumGonderici';

interface KuryeKonumYayiniOzellikleri {
  kuryeId: string;
  kuryeAdi: string;
  telefon?: string;
  aracTipi?: string;
  plaka?: string;
  gorevde: boolean;
  aktifPaketIdleri: string[];
}

export function useKuryeKonumYayini({
  kuryeId,
  kuryeAdi,
  telefon,
  aracTipi,
  plaka,
  gorevde,
  aktifPaketIdleri
}: KuryeKonumYayiniOzellikleri) {
  const [yayinAktif, setYayinAktif] = useState(false);
  const [sonKonum, setSonKonum] = useState<{ enlem: number; boylam: number } | null>(null);
  const [hataMesaji, setHataMesaji] = useState<string | null>(null);
  const sonGonderimZamaniRef = useRef<number>(0);
  const aktifPaketIdleriRef = useRef<string[]>(aktifPaketIdleri);

  const aktifPaketAnahtari = aktifPaketIdleri.join('|');
  useEffect(() => {
    aktifPaketIdleriRef.current = aktifPaketIdleri;
  }, [aktifPaketAnahtari, aktifPaketIdleri]);

  useEffect(() => {
    const temizKuryeId = String(kuryeId || '').trim();
    if (!gorevde || !temizKuryeId) {
      setYayinAktif(false);
      if (temizKuryeId && !gorevde) {
        kuryeKonumunuPasifYap(temizKuryeId, 'molada', aktifPaketIdleriRef.current);
      }
      return;
    }

    let bataryaSeviyesi = 100;
    let bataryaNesnesi: any = null;
    const bataryaGuncelle = () => {
      if (bataryaNesnesi && typeof bataryaNesnesi.level === 'number') {
        bataryaSeviyesi = Math.max(0, Math.min(100, Math.round(bataryaNesnesi.level * 100)));
      }
    };
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      (navigator as any).getBattery?.().then((bat: any) => {
        bataryaNesnesi = bat;
        bataryaGuncelle();
        bat?.addEventListener?.('levelchange', bataryaGuncelle);
      }).catch(() => {});
    }

    let sonGercekKonum: {
      enlem: number;
      boylam: number;
      hizKmh: number;
      dogrulukM: number;
    } | null = null;

    const konumGuncelle = (
      enlem: number,
      boylam: number,
      hizKmh: number = 0,
      dogrulukM: number = 0,
      zorlaGonder: boolean = false
    ) => {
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

      sonGercekKonum = {
        enlem,
        boylam,
        hizKmh: Math.max(0, Math.round(Number(hizKmh) || 0)),
        dogrulukM: Math.max(0, Math.round(Number(dogrulukM) || 0))
      };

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
        hizKmh: sonGercekKonum.hizKmh,
        batarya: bataryaSeviyesi,
        dogrulukM: sonGercekKonum.dogrulukM,
        tamamlandiMi: false,
        aktifSiparisIdleri: aktifPaketIdleriRef.current
      });
    };

    const gpsBasarili = (pos: GeolocationPosition, zorlaGonder: boolean = false) => {
      const hamHiz = pos.coords.speed;
      const hiz = hamHiz !== null && Number.isFinite(hamHiz) && hamHiz > 0
        ? Math.round(hamHiz * 3.6)
        : 0;
      const dogruluk = pos.coords.accuracy && Number.isFinite(pos.coords.accuracy)
        ? Math.round(pos.coords.accuracy)
        : 0;
      konumGuncelle(pos.coords.latitude, pos.coords.longitude, hiz, dogruluk, zorlaGonder);
    };

    let watchId: number | null = null;

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => gpsBasarili(pos, true),
        () => {
          setHataMesaji('Cihaz GPS sinyali bekleniyor. Lütfen konum iznini açınız.');
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
      );

      watchId = navigator.geolocation.watchPosition(
        (pos) => gpsBasarili(pos, false),
        () => {
          setHataMesaji('Cihaz GPS izni bekleniyor veya sinyal zayıf.');
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
      );
    } else {
      setHataMesaji('Cihazda GPS konum servisi bulunamadı.');
    }

    // Kurye sabit beklerken dahi Patron haritasında canlı kalması için her 7 sn'de bir son geçerli koordinatı yenile
    const periyodikInterval = setInterval(() => {
      if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(
          (pos) => gpsBasarili(pos, false),
          () => {
            if (sonGercekKonum) {
              konumGuncelle(
                sonGercekKonum.enlem,
                sonGercekKonum.boylam,
                sonGercekKonum.hizKmh,
                sonGercekKonum.dogrulukM,
                false
              );
            }
          },
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 4000 }
        );
      } else if (sonGercekKonum) {
        konumGuncelle(
          sonGercekKonum.enlem,
          sonGercekKonum.boylam,
          sonGercekKonum.hizKmh,
          sonGercekKonum.dogrulukM,
          false
        );
      }
    }, 7000);

    return () => {
      clearInterval(periyodikInterval);
      if (bataryaNesnesi?.removeEventListener) {
        bataryaNesnesi.removeEventListener('levelchange', bataryaGuncelle);
      }
      if (watchId !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [gorevde, kuryeId, kuryeAdi, telefon, aracTipi, plaka]);

  return { yayinAktif, sonKonum, hataMesaji };
}
