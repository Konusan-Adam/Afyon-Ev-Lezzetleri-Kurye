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
    if (!gorevde) {
      setYayinAktif(false);
      if (kuryeId) {
        kuryeKonumunuPasifYap(kuryeId, 'molada');
      }
      return;
    }

    let bataryaSeviyesi = 100;
    if (typeof navigator !== 'undefined' && 'getBattery' in navigator) {
      (navigator as any).getBattery?.().then((bat: any) => {
        if (bat && typeof bat.level === 'number') {
          bataryaSeviyesi = Math.round(bat.level * 100);
        }
      }).catch(() => {});
    }

    let sonEnlem = 38.7569;
    let sonBoylam = 30.5387;
    let sonHiz = 25;

    const konumGuncelle = (enlem: number, boylam: number, hizKmh: number = 0) => {
      sonEnlem = enlem;
      sonBoylam = boylam;
      sonHiz = hizKmh;

      const simdi = Date.now();
      // Her 5 saniyede bir PHP API üzerinden kurye_konumlari tablosuna güncelleme gönder
      if (simdi - sonGonderimZamaniRef.current < 5000) return;
      sonGonderimZamaniRef.current = simdi;

      setSonKonum({ enlem, boylam });
      setYayinAktif(true);
      setHataMesaji(null);

      kuryeKonumunuKaydet({
        kuryeId,
        kuryeAdi,
        telefon,
        aracTipi,
        plaka,
        enlem,
        boylam,
        hizKmh,
        batarya: bataryaSeviyesi,
        aktifSiparisIdleri: aktifPaketIdleriRef.current
      });
    };

    let watchId: number | null = null;

    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const hiz = pos.coords.speed ? Math.round(pos.coords.speed * 3.6) : 25;
          konumGuncelle(pos.coords.latitude, pos.coords.longitude, hiz);
        },
        () => {
          setHataMesaji('Cihaz GPS izni bekleniyor veya varsayılan konum devrede.');
          konumGuncelle(sonEnlem, sonBoylam, sonHiz);
        },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 3000 }
      );
    } else {
      konumGuncelle(sonEnlem, sonBoylam, sonHiz);
    }

    // Kesintisiz 5-7 saniyede bir periyodik konum yayın fallback interval'i
    const periyodikInterval = setInterval(() => {
      konumGuncelle(sonEnlem, sonBoylam, sonHiz);
    }, 6000);

    return () => {
      clearInterval(periyodikInterval);
      if (watchId !== null && typeof navigator !== 'undefined') {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [gorevde, kuryeId, kuryeAdi, telefon, aracTipi, plaka]);

  return { yayinAktif, sonKonum, hataMesaji };
}
