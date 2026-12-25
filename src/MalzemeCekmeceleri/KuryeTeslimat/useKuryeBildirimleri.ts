import { useState, useEffect, useRef } from 'react';
import { CANLI_POLLING_MS, mariaDbAktifSiparislerDinle } from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeZiliCal, kuryeZiliSustur } from './KuryeZilServisi';
import { kuryeTeslimZiliCal } from '@/src/MalzemeCekmeceleri/KuryeTeslimZili';
import { sekmeAlarmiDurdur } from '@/src/MalzemeCekmeceleri/SekmeAlarmi';
import { siparisSahipsizMi } from './kuryeKimlikServisi';

export interface YeniPaketBildirimi {
  id: string;
  siparisKodu: string;
  adres: string;
  tutar: number;
  zaman: string;
}

export function useKuryeBildirimleri(
  kuryeId: string,
  hazirPaketler?: any[],
  moladaMi: boolean = false
) {
  const [yeniPaketUyarisi, setYeniPaketUyarisi] = useState<YeniPaketBildirimi | null>(null);
  const bilinenPaketIdleri = useRef<Set<string>>(new Set());
  const ilkYukleme = useRef<boolean>(true);
  const tekrarZiliRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const moladaMiRef = useRef<boolean>(moladaMi);
  moladaMiRef.current = moladaMi;
  const paylasimliListeAktif = Array.isArray(hazirPaketler);

  const yeniPaketBildir = (paket: any) => {
    if (moladaMiRef.current) return;
    const kod = paket.siparis_kodu || paket.siparisKodu || paket.id;
    const tutar = Number(paket.toplam_tutar || paket.tutar || 0);
    const adres = paket.teslimat_adresi_metni || paket.teslimatAdresiMetni || 'Afyonkarahisar İçi';

    kuryeZiliCal(
      'Yeni Paket Dağıtıma Hazır! 🛵',
      `#${kod} nolu paket mutfaktan çıktı. ${adres} teslimatı için kurye bekleniyor!`
    );

    setYeniPaketUyarisi({
      id: paket.id || kod,
      siparisKodu: kod,
      adres,
      tutar,
      zaman: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
    });

    if (tekrarZiliRef.current) clearInterval(tekrarZiliRef.current);
    tekrarZiliRef.current = setInterval(() => {
      kuryeZiliCal(
        'Bekleyen Paket Var! 🛵',
        `#${kod} nolu paket mutfakta hazır, teslim alınmayı bekliyor.`,
        { titresimVer: false }
      );
    }, 15000);
  };

  const uyariKapat = () => {
    if (tekrarZiliRef.current) {
      clearInterval(tekrarZiliRef.current);
      tekrarZiliRef.current = null;
    }
    kuryeZiliSustur();
    setYeniPaketUyarisi(null);
  };

  useEffect(() => {
    if (moladaMi) {
      if (tekrarZiliRef.current) {
        clearInterval(tekrarZiliRef.current);
        tekrarZiliRef.current = null;
      }
      sekmeAlarmiDurdur();
      kuryeZiliSustur();
      setYeniPaketUyarisi(null);
    }
  }, [moladaMi]);

  useEffect(() => {
    ilkYukleme.current = true;
    bilinenPaketIdleri.current.clear();

    const durumDinle = (e: any) => {
      const detay = e.detail;
      if (!detay) return;
      if (detay.durum === 'paketlendi') {
        yeniPaketBildir(detay);
      } else if (detay.durum === 'teslim_edildi') {
        const kod = detay.siparisKodu || detay.siparisKimligi;
        kuryeTeslimZiliCal(kod);
      }
    };

    window.addEventListener('afyon_siparis_durum_degisti', durumDinle);

    let abonelikDurdur = () => {};
    if (!paylasimliListeAktif) {
      abonelikDurdur = mariaDbAktifSiparislerDinle<any>(
        { koleksiyon: 'siparisler', maks: 60 },
        (tumAktif) => {
          if (!Array.isArray(tumAktif)) return;
          const liste = tumAktif.filter((s) => {
            const d = String(s?.durum || '').toLowerCase();
            const a = String(s?.asama || '').toLowerCase();
            return d === 'paketlendi' || d === 'teslime_hazir' || a === 'paketlendi' || a === 'teslime_hazir';
          });

          if (ilkYukleme.current) {
            liste.forEach((s) => {
              bilinenPaketIdleri.current.add(s.id);
            });
            ilkYukleme.current = false;
            return;
          }

          const yeniHazirlar = liste.filter((s) => {
            const sahipsiz = siparisSahipsizMi(s?.kurye_id);
            return sahipsiz && !bilinenPaketIdleri.current.has(s.id);
          });

          if (yeniHazirlar.length > 0) {
            yeniHazirlar.forEach((s) => bilinenPaketIdleri.current.add(s.id));
            yeniPaketBildir(yeniHazirlar[0]);
          }
        },
        CANLI_POLLING_MS
      );
    }

    return () => {
      window.removeEventListener('afyon_siparis_durum_degisti', durumDinle);
      if (tekrarZiliRef.current) clearInterval(tekrarZiliRef.current);
      sekmeAlarmiDurdur();
      kuryeZiliSustur();
      abonelikDurdur();
    };
  }, [kuryeId, paylasimliListeAktif]);

  useEffect(() => {
    if (!paylasimliListeAktif || !Array.isArray(hazirPaketler)) return;

    const paketlenenler = hazirPaketler.filter((s) => {
      const d = (s?.durum || '').toLowerCase();
      return d === 'paketlendi' || d === 'teslime_hazir';
    });

    if (ilkYukleme.current) {
      paketlenenler.forEach((s) => {
        const anahtar = s.id || s.siparis_kodu;
        if (anahtar) bilinenPaketIdleri.current.add(anahtar);
      });
      ilkYukleme.current = false;
      return;
    }

    const yeniHazirlar = paketlenenler.filter((s) => {
      const anahtar = s.id || s.siparis_kodu;
      const sahipsizMi = siparisSahipsizMi(s.kurye_id);
      return anahtar && sahipsizMi && !bilinenPaketIdleri.current.has(anahtar);
    });

    if (yeniHazirlar.length > 0) {
      yeniHazirlar.forEach((s) => {
        const anahtar = s.id || s.siparis_kodu;
        if (anahtar) bilinenPaketIdleri.current.add(anahtar);
      });
      yeniPaketBildir(yeniHazirlar[0]);
    }
  }, [hazirPaketler, paylasimliListeAktif]);

  return {
    yeniPaketUyarisi,
    uyariKapat
  };
}
