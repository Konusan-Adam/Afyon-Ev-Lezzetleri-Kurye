import React, { useEffect, useRef, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Power,
  Clock,
  AlertCircle
} from 'lucide-react';
import { kullaniciHafizasiKullan } from '@/src/OrtakHavuz/KullaniciHafizasi';
import { KuryeCuzdanSekmesi } from './KuryeCuzdanSekmesi';
import { KuryeSozlesmelerSekmesi } from './KuryeSozlesmelerSekmesi';
import { KuryeQrTarayiciModali } from '../Bilesenler/QrTeslimat/KuryeQrTarayiciModali';
import { KuryeHaritaModali } from '../Bilesenler/KuryeTeslimat/KuryeHaritaModali';
import { useKuryeCanliPaketler } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useKuryeCanliPaketler';
import { useKuryeSubeSiparisleri } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useKuryeSubeSiparisleri';
import { KuryePaketKarti } from '../Bilesenler/KuryeTeslimat/KuryePaketKarti';
import { SubeSiparisKarti } from '../Bilesenler/KuryeTeslimat/SubeSiparisKarti';
import { KuryeSozlesmeOnayModali } from '../Bilesenler/KuryeTeslimat/KuryeSozlesmeOnayModali';
import { KuryeZilAyarModali } from '../Bilesenler/KuryeTeslimat/KuryeZilAyarModali';
import { KuryeAltMenu, type KuryeSekmeTipi } from '../Bilesenler/KuryeTeslimat/KuryeAltMenu';
import { KuryeAyarlarModali } from '../Bilesenler/KuryeTeslimat/KuryeAyarlarModali';
import { KuryeBelgelerModali } from '../Bilesenler/KuryeTeslimat/KuryeBelgelerModali';
import { ApkGuncellemeUyarisi } from '../Bilesenler/KuryeTeslimat/ApkGuncellemeUyarisi';
import { useKuryeKonumYayini } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useKuryeKonumYayini';
import {
  kuryeBaslangicDurumunuSenkronizeEt,
  kuryeCevrimdisiYap,
  kuryeNobetDurumunuKaydet,
  mutfakSiparisiKuryedeMi,
  subeSiparisiKuryedeMi
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKonumGonderici';
import {
  fcmBildirimIzniveTokenKaydet,
  fcmHedefIdCozumle,
  fcmOnPlanDinleyiciBaslat
} from '@/src/veritabani/FcmBildirimServisi';
import { useKuryeBildirimleri } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useKuryeBildirimleri';
import {
  useSistemBildirimleri,
  type SistemBildirimiKaydi
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useSistemBildirimleri';
import { KuryeYeniPaketUyarisi } from '../Bilesenler/KuryeTeslimat/KuryeYeniPaketUyarisi';
import { KuryeSistemBildirimZili } from '../Bilesenler/KuryeTeslimat/KuryeSistemBildirimZili';
import { kuryeZiliSustur } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/KuryeZilServisi';
import { zilAyariniYukle } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/ZilSesiYonetimi';
import {
  androidGorevDurumuAyarla,
  androidKonumIzniIste,
  androidKonumProfiliAyarla,
  androidOrtamiMi,
  androidOturumAyarla,
  androidOturumKapat,
  androidPilMuafiyetiVarMi,
  androidZilAyarla
} from '@/src/MalzemeCekmeceleri/AndroidKopru/AndroidKopruServisi';
import { useApkGuncelleme } from '@/src/MalzemeCekmeceleri/AndroidKopru/useApkGuncelleme';
import { useKuryeAyarlari } from '@/src/MalzemeCekmeceleri/useKuryeAyarlari';
import { teslimatKuryePayiniGetir } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/TeslimatHakedisHesaplayici';
import {
  MARIADB_BAGLANTI_OLAYI,
  mariaDbBelgeDinle,
  sonMariaDbBaglantiHatasiGetir
} from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeBelgeDurumuHesapla } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeBelgeServisi';

export const KuryePaneli: React.FC = () => {
  const { aktifKullanici, aktifKullaniciGuncelle, cikisYap } = kullaniciHafizasiKullan();
  const temizKuryeTelefonBaslangic = String(aktifKullanici?.telefon || '').replace(/\D/g, '');
  const baslangicKuryeId =
    aktifKullanici?.id ||
    aktifKullanici?.kimlik ||
    (temizKuryeTelefonBaslangic ? `tel_${temizKuryeTelefonBaslangic}` : '');

  const baslangicTercihOku = (): { nobetAcik: boolean; moladaMi: boolean } => {
    try {
      const kayit = baslangicKuryeId
        ? localStorage.getItem(`afyon_kurye_nobet_tercihi_${baslangicKuryeId}`)
        : null;
      if (kayit === 'kapali') return { nobetAcik: false, moladaMi: false };
      if (kayit === 'molada') return { nobetAcik: true, moladaMi: true };
      if (kayit === 'aktif') return { nobetAcik: true, moladaMi: false };
    } catch {
      // Yoksay
    }
    const kullaniciVeri = aktifKullanici as any;
    if (kullaniciVeri?.molada_mi === true || kullaniciVeri?.durum === 'molada') {
      return { nobetAcik: true, moladaMi: true };
    }
    return { nobetAcik: true, moladaMi: false };
  };

  const baslangicTercihi = baslangicTercihOku();
  const [nobetAcik, setNobetAcik] = useState<boolean>(baslangicTercihi.nobetAcik);
  const [moladaMi, setMoladaMi] = useState<boolean>(baslangicTercihi.moladaMi);
  const gorevde = nobetAcik && !moladaMi;
  const [aktifSekme, setAktifSekme] = useState<KuryeSekmeTipi>('aktif_paketler');
  const [qrTaramaAcik, setQrTaramaAcik] = useState(false);
  const [seciliSiparisKodu, setSeciliSiparisKodu] = useState('');
  const [seciliQrHedefId, setSeciliQrHedefId] = useState('');
  const [seciliQrTipi, setSeciliQrTipi] = useState<'mutfak' | 'sube'>('mutfak');
  const [haritaPaket, setHaritaPaket] = useState<any | null>(null);
  const [sozlesmeModaliAcik, setSozlesmeModaliAcik] = useState(false);
  const [zilModaliAcik, setZilModaliAcik] = useState(false);
  const [ayarlarModaliAcik, setAyarlarModaliAcik] = useState(false);
  const [belgelerModaliAcik, setBelgelerModaliAcik] = useState(false);
  const [durumDegisiyor, setDurumDegisiyor] = useState(false);
  const [bilgiMesaji, setBilgiMesaji] = useState('');
  const [sunucuHatasi, setSunucuHatasi] = useState<string>(() => sonMariaDbBaglantiHatasiGetir());
  const bilgiZamanlayiciRef = useRef<number | null>(null);

  const temizKuryeTelefonRakam = String(aktifKullanici?.telefon || '').replace(/\D/g, '');
  const kuryeId =
    aktifKullanici?.id ||
    aktifKullanici?.kimlik ||
    (temizKuryeTelefonRakam ? `tel_${temizKuryeTelefonRakam}` : '');
  const kuryeAdi = aktifKullanici?.ad_soyad || 'Kurye';
  const kuryeTelefon = aktifKullanici?.telefon || '';
  const belgeDurumu = kuryeBelgeDurumuHesapla(aktifKullanici);
  const isAlabilirMi = belgeDurumu.isAlabilirMi;
  const onayBekliyor = !isAlabilirMi;
  const kilitButonMetni = belgeDurumu.belgelerTamMi
    ? 'Onay Bekleniyor • Belgelerimi Gör'
    : `Belgelerini Yükle (${belgeDurumu.yuklenenSayisi}/${belgeDurumu.toplamGerekli}) — Bu İşi Kaçırma`;
  const androidIcinde = androidOrtamiMi();
  const [pilMuafiyetiVar, setPilMuafiyetiVar] = useState<boolean>(() =>
    androidIcinde ? androidPilMuafiyetiVarMi() : true
  );

  const {
    guncellemeVar,
    yeniSurumBilgisi,
    yerelSurumBilgisi,
    kontrolEdiliyor: guncellemeKontrolEdiliyor,
    indiriliyor: apkIndiriliyor,
    hataMesaji: apkHataMesaji,
    simdiGuncelle,
    uyariyiKapat: guncellemeUyariKapat,
    yenidenKontrolEt: guncellemeYenidenKontrolEt
  } = useApkGuncelleme();

  // Android native arka plan dinleyici servisine kurye kimliğini, görev durumunu ve zil ayarını aktar
  useEffect(() => {
    if (androidIcinde && kuryeId) {
      androidOturumAyarla(kuryeId, kuryeAdi, aktifKullanici?.rol || 'kurye');
      androidGorevDurumuAyarla(gorevde);
      const mevcutZil = zilAyariniYukle();
      androidZilAyarla(
        mevcutZil.seciliKimlik,
        mevcutZil.sesSeviyesi,
        mevcutZil.seciliKimlik === 'ozel' ? mevcutZil.ozelSesVeriUrl : ''
      );
    }
  }, [androidIcinde, kuryeId, kuryeAdi, aktifKullanici?.rol, gorevde]);

  // Web Push FCM Token Kaydı ve Ön Plan / Arka Plan Mesaj Dinleyicisi
  useEffect(() => {
    const rol = aktifKullanici?.rol || 'kurye';
    const gercekHedefId = fcmHedefIdCozumle(rol, aktifKullanici as any);
    if (!gercekHedefId) return;
    fcmOnPlanDinleyiciBaslat(rol);
    fcmBildirimIzniveTokenKaydet({
      rol,
      hedefId: gercekHedefId
    }).catch((err) => {
      console.warn('Kurye FCM token kaydı uyarısı:', err);
    });
  }, [aktifKullanici]);

  useEffect(() => {
    const baglantiDinle = (olay: Event) => {
      const detay = (olay as CustomEvent<{ bagliMi?: boolean; hataMesaji?: string }>).detail;
      setSunucuHatasi(detay?.bagliMi ? '' : detay?.hataMesaji || 'Sunucuya ulaşılamıyor.');
    };
    window.addEventListener(MARIADB_BAGLANTI_OLAYI, baglantiDinle);
    return () => {
      window.removeEventListener(MARIADB_BAGLANTI_OLAYI, baglantiDinle);
      if (bilgiZamanlayiciRef.current !== null) {
        window.clearTimeout(bilgiZamanlayiciRef.current);
      }
    };
  }, []);

  // Onaysız kurye paneldeyken Patron onayladığında kilidi otomatik açmak için kullanıcı kaydını sessizce dinle
  useEffect(() => {
    if (!kuryeId || !onayBekliyor) return;
    const durdur = mariaDbBelgeDinle<any>(
      'kullanicilar',
      kuryeId,
      (veri) => {
        if (!veri) return;
        const guncelAlanlar = {
          onayli_mi: veri.onayli_mi,
          onay_durumu: veri.onay_durumu,
          askida_mi: veri.askida_mi,
          belgeler_tamam_mi: veri.belgeler_tamam_mi,
          belge_yukleme_tarihi: veri.belge_yukleme_tarihi,
          ehliyet_gorsel_url: veri.ehliyet_gorsel_url,
          p1_belge_gorsel_url: veri.p1_belge_gorsel_url,
          faaliyet_belge_gorsel_url: veri.faaliyet_belge_gorsel_url,
          ehliyet_durumu: veri.ehliyet_durumu,
          belge_beyani: veri.belge_beyani,
          p1_belge_durumu: veri.p1_belge_durumu,
          p1_belge_no: veri.p1_belge_no,
          kurye_faaliyet_belge_durumu: veri.kurye_faaliyet_belge_durumu,
          kurye_faaliyet_belge_no: veri.kurye_faaliyet_belge_no
        };
        const degisti =
          veri.onayli_mi !== aktifKullanici?.onayli_mi ||
          veri.onay_durumu !== aktifKullanici?.onay_durumu ||
          veri.askida_mi !== aktifKullanici?.askida_mi ||
          veri.belgeler_tamam_mi !== aktifKullanici?.belgeler_tamam_mi;
        if (degisti) {
          aktifKullaniciGuncelle(guncelAlanlar);
        }
      },
      15000
    );
    return () => durdur();
  }, [kuryeId, onayBekliyor, aktifKullanici?.onayli_mi, aktifKullanici?.onay_durumu, aktifKullanici?.askida_mi, aktifKullanici?.belgeler_tamam_mi, aktifKullaniciGuncelle]);

  const nobetTercihiKaydet = (durum: 'aktif' | 'molada' | 'kapali') => {
    if (!kuryeId) return;
    try {
      localStorage.setItem(`afyon_kurye_nobet_tercihi_${kuryeId}`, durum);
    } catch {
      // Yoksay
    }
  };

  const sunucuDurumunuSenkronizeEt = React.useCallback(async () => {
    if (!kuryeId) return;
    await kuryeBaslangicDurumunuSenkronizeEt(kuryeId, { nobetAcik, moladaMi });
  }, [kuryeId, nobetAcik, moladaMi]);

  // Uygulama her açıldığında sunucudaki aktif/teslim edilmemiş siparişleri denetle;
  // aktif sipariş yoksa veritabanında takılı kalmış 'yolda' veya eski siparis_id değerini temizle
  useEffect(() => {
    if (!kuryeId) return;
    sunucuDurumunuSenkronizeEt().catch((err) => {
      console.warn('Başlangıç kurye durum senkronizasyonu uyarısı:', err);
    });
  }, [kuryeId, sunucuDurumunuSenkronizeEt]);

  const { aktifPaketler, teslimEdilenler, paketiAl, paketiTeslimAldiBildir, teslimEt, paketiIptalEt } = useKuryeCanliPaketler(
    kuryeId,
    kuryeAdi,
    kuryeTelefon
  );

  // 🔔 Kurye Dağıtım & Paket Var Canlı Dedektörü (aktifPaketler'i kullanır)
  const { yeniPaketUyarisi, uyariKapat } = useKuryeBildirimleri(kuryeId, aktifPaketler);

  // 🔔 Merkezi sistem_bildirimleri ağı
  const {
    bildirimler: sistemBildirimleri,
    okunmamisSayisi: okunmamisSistemSayisi,
    bildirimiOkunduIsaretle,
    tumunuOkunduIsaretle
  } = useSistemBildirimleri(kuryeId, [
    aktifKullanici?.id,
    aktifKullanici?.kimlik,
    (aktifKullanici as any)?.kullanici_id,
    (aktifKullanici as any)?.kurye_id,
    kuryeTelefon,
    temizKuryeTelefonRakam,
    temizKuryeTelefonRakam ? '0' + temizKuryeTelefonRakam.replace(/^0+/, '') : '',
    temizKuryeTelefonRakam ? '+90' + temizKuryeTelefonRakam.replace(/^(90|0)+/, '') : '',
    temizKuryeTelefonRakam ? `tel_${temizKuryeTelefonRakam}` : '',
    aktifKullanici?.plaka
  ]);

  const sistemBildirimineTiklandi = (bildirim: SistemBildirimiKaydi) => {
    bildirimiOkunduIsaretle(bildirim.id);
    const eylem = String(bildirim.tiklama_eylemi || '').trim().toLowerCase();
    if (eylem === 'kurye_gorevleri' || eylem === 'siparislerim') {
      setAktifSekme('aktif_paketler');
      if (typeof window !== 'undefined') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } else if (eylem === 'teslimatlar' || eylem === 'gecmis') {
      setAktifSekme('gecmis');
    } else if (eylem === 'kazanc' || eylem === 'cuzdan') {
      setAktifSekme('kazanc');
    } else if (eylem === 'sozlesmeler') {
      setAktifSekme('sozlesmeler');
    }
  };

  const {
    aktifSubeSiparisleri,
    teslimEdilenSubeSiparisleri,
    kabulEt: subeKabulEt,
    teslimAl: subeTeslimAl,
    teslimEt: subeTeslimEt
  } = useKuryeSubeSiparisleri(kuryeId, kuryeAdi, kuryeTelefon);

  // 'yolda' ve siparis_id YALNIZCA kuryenin gerçekten teslim aldığı / taşıdığı ('kuryede' / 'yolda') siparişler için geçerlidir
  const tasinanPaketIdleri = [
    ...aktifPaketler
      .filter((p) => mutfakSiparisiKuryedeMi(p, kuryeId))
      .map((p) => String(p.id || p.siparis_kodu || p.siparisKodu || '').trim()),
    ...aktifSubeSiparisleri
      .filter((s) => subeSiparisiKuryedeMi(s, kuryeId))
      .map((s) => String(s.id || '').trim())
  ].filter(Boolean);
  const ilkTasinanSiparisId = tasinanPaketIdleri[0] || '';

  useEffect(() => {
    if (androidIcinde && kuryeId) {
      androidKonumProfiliAyarla(
        kuryeTelefon,
        aktifKullanici?.arac_tipi || 'Motosiklet',
        aktifKullanici?.plaka || '',
        ilkTasinanSiparisId
      );
    }
  }, [androidIcinde, kuryeId, kuryeTelefon, aktifKullanici?.arac_tipi, aktifKullanici?.plaka, ilkTasinanSiparisId]);

  const { yayinAktif, sonKonum, hataMesaji: konumHataMesaji } = useKuryeKonumYayini({
    kuryeId,
    kuryeAdi,
    telefon: kuryeTelefon,
    aracTipi: aktifKullanici?.arac_tipi,
    plaka: aktifKullanici?.plaka,
    nobetAcik,
    moladaMi,
    tasinanPaketIdleri,
    onArkaPlandanDonus: () => {
      sunucuDurumunuSenkronizeEt().catch(() => {});
    },
    onKonumTakibiDurdu: (sebep) => {
      setNobetAcik(false);
      setMoladaMi(false);
      mesajGoster(sebep);
    }
  });

  const { ayarlar: kuryeAyarlari } = useKuryeAyarlari();
  const tabanKuryeUcreti = Number(kuryeAyarlari?.taban_ucret) || 35;

  const toplamAktifGorevSayisi = aktifPaketler.length + aktifSubeSiparisleri.length;
  const tumTeslimEdilenler = React.useMemo(() => {
    const harita = new Map<string, any>();
    for (const s of [...teslimEdilenSubeSiparisleri, ...teslimEdilenler]) {
      const anahtar = s?.siparis_kodu || s?.siparisKodu || s?.id;
      if (anahtar) {
        const onceki = harita.get(anahtar) || {};
        harita.set(anahtar, { ...onceki, ...s });
      }
    }
    return Array.from(harita.values()).sort((a, b) =>
      String(b?.teslim_tarihi || b?.tamamlanma_tarihi || b?.teslimTarihi || b?.id || '').localeCompare(
        String(a?.teslim_tarihi || a?.tamamlanma_tarihi || a?.teslimTarihi || a?.id || '')
      )
    );
  }, [teslimEdilenSubeSiparisleri, teslimEdilenler]);

  const mesajGoster = (mesaj: string) => {
    setBilgiMesaji(mesaj);
    if (bilgiZamanlayiciRef.current !== null) {
      window.clearTimeout(bilgiZamanlayiciRef.current);
    }
    bilgiZamanlayiciRef.current = window.setTimeout(() => {
      setBilgiMesaji('');
      bilgiZamanlayiciRef.current = null;
    }, 4000);
  };

  const paketAlVeBildir = async (id: string, tahminiDakika: number = 15) => {
    if (onayBekliyor) {
      mesajGoster(
        belgeDurumu.belgelerTamMi
          ? 'Belgeleriniz inceleniyor. Patron onayı sonrası paket kabul edebilirsiniz.'
          : 'Paket alabilmek için önce eksik belgelerinizi yükleyin.'
      );
      setBelgelerModaliAcik(true);
      return;
    }
    const sonuc = await paketiAl(id, tahminiDakika);
    mesajGoster(sonuc.mesaj);
  };

  const teslimEtVeBildir = async (
    kod: string,
    pin: string,
    dogrulamaYontemi?: 'pin' | 'qr'
  ) => {
    const sonuc = await teslimEt(kod, pin, dogrulamaYontemi);
    mesajGoster(sonuc.mesaj);
    return sonuc;
  };

  const paketIptalEtVeBildir = async (id: string, gerekce: string, detayNot?: string) => {
    const sonuc = await paketiIptalEt(id, gerekce, detayNot);
    mesajGoster(sonuc.mesaj);
    return sonuc;
  };

  const subeKabulEtVeBildir = async (siparisId: string) => {
    if (onayBekliyor) {
      const msg = belgeDurumu.belgelerTamMi
        ? 'Belgeleriniz inceleniyor. Patron onayı sonrası iş kabul edebilirsiniz.'
        : 'İş kabul edebilmek için önce eksik belgelerinizi yükleyin.';
      mesajGoster(msg);
      setBelgelerModaliAcik(true);
      return { basarili: false, mesaj: msg };
    }
    const sonuc = await subeKabulEt(siparisId);
    mesajGoster(sonuc.mesaj);
    return sonuc;
  };

  const subeTeslimAlVeBildir = async (siparisId: string, girilenPin?: string) => {
    const sonuc = await subeTeslimAl(siparisId, girilenPin);
    mesajGoster(sonuc.mesaj);
    return sonuc;
  };

  const subeTeslimEtVeBildir = async (
    siparisId: string,
    girilenPin?: string,
    dogrulamaYontemi?: 'pin' | 'qr'
  ) => {
    const sonuc = await subeTeslimEt(siparisId, girilenPin, dogrulamaYontemi);
    mesajGoster(sonuc.mesaj);
    return sonuc;
  };

  const nobeteBasla = async () => {
    if (durumDegisiyor || !kuryeId) return;
    if (androidIcinde) {
      androidKonumIzniIste();
    }
    if (typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      try {
        navigator.geolocation.getCurrentPosition(
          () => {},
          () => {},
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 0 }
        );
      } catch {
        // Yoksay — useKuryeKonumYayini hata mesajını gösterecek
      }
    }
    setDurumDegisiyor(true);
    setNobetAcik(true);
    setMoladaMi(false);
    nobetTercihiKaydet('aktif');
    try {
      const hedefDurum = ilkTasinanSiparisId ? 'yolda' : 'bosta';
      await kuryeNobetDurumunuKaydet(kuryeId, hedefDurum, {
        siparisId: ilkTasinanSiparisId || null
      });
      mesajGoster(
        ilkTasinanSiparisId
          ? 'Nöbete başlandı! Aktif teslimatınız devam ediyor.'
          : 'Nöbete başlandı! Çevrimiçi ve paket almaya müsaitsiniz.'
      );
    } catch (err) {
      console.warn('Nöbete başlama hatası:', err);
      mesajGoster('Durum sunucuya kaydedilemedi. Lütfen bağlantınızı kontrol ediniz.');
    } finally {
      setDurumDegisiyor(false);
    }
  };

  const molaDurumunuDegistir = async () => {
    if (durumDegisiyor || !kuryeId) return;
    const yeniMoladaMi = !moladaMi;
    if (yeniMoladaMi && tasinanPaketIdleri.length > 0) {
      mesajGoster('Üzerinizde teslim edilmemiş aktif sipariş varken molaya geçemezsiniz.');
      return;
    }

    setDurumDegisiyor(true);
    setNobetAcik(true);
    setMoladaMi(yeniMoladaMi);
    nobetTercihiKaydet(yeniMoladaMi ? 'molada' : 'aktif');

    try {
      if (yeniMoladaMi) {
        await kuryeNobetDurumunuKaydet(kuryeId, 'molada', { siparisId: null });
        mesajGoster('Molaya geçildi. Müsaitlik pasif, konum gönderimi duraklatıldı.');
      } else {
        await kuryeNobetDurumunuKaydet(kuryeId, 'bosta', { siparisId: null });
        mesajGoster('Moladan çıkıldı! Tekrar müsait durumdasınız.');
      }
    } catch (err) {
      console.warn('Mola durumu kaydedilemedi:', err);
      setMoladaMi(!yeniMoladaMi);
      nobetTercihiKaydet(!yeniMoladaMi ? 'molada' : 'aktif');
      mesajGoster('Mola durumu sunucuya kaydedilemedi. Lütfen bağlantınızı kontrol ediniz.');
    } finally {
      setDurumDegisiyor(false);
    }
  };

  const nobetiKapat = async () => {
    if (durumDegisiyor || !kuryeId) return;
    if (tasinanPaketIdleri.length > 0) {
      mesajGoster('Üzerinizde teslim edilmemiş aktif sipariş varken nöbeti kapatamazsınız.');
      return;
    }

    setDurumDegisiyor(true);
    setNobetAcik(false);
    setMoladaMi(false);
    nobetTercihiKaydet('kapali');
    try {
      await kuryeCevrimdisiYap(kuryeId, { siparisId: null });
      mesajGoster('Nöbet kapatıldı. Çevrimdışı durumundasınız.');
    } catch (err) {
      console.warn('Nöbet kapatma hatası:', err);
      mesajGoster('Nöbet kapatma bilgisi sunucuya iletilemedi.');
    } finally {
      setDurumDegisiyor(false);
    }
  };

  const guvenliCikisYap = async () => {
    if (durumDegisiyor) return;
    setDurumDegisiyor(true);
    setNobetAcik(false);
    setMoladaMi(false);
    nobetTercihiKaydet('kapali');
    try {
      kuryeZiliSustur();
      androidOturumKapat();
      await kuryeCevrimdisiYap(kuryeId, { siparisId: null });
    } catch (err) {
      console.warn('Güvenli çıkış sırasında pasifleştirme uyarısı:', err);
    } finally {
      setDurumDegisiyor(false);
      cikisYap();
    }
  };

  return (
    <div className="w-full min-h-dvh bg-[#0C020E] text-gray-100 font-sans select-none pb-[max(7rem,calc(env(safe-area-inset-bottom)+5.5rem))]">
      
      {/* 🔔 YENİ PAKET HAZIR CANLI FLAŞ BİLDİRİMİ & KORNA ALARMI */}
      <KuryeYeniPaketUyarisi 
        uyari={yeniPaketUyarisi} 
        onKapat={uyariKapat} 
        onPaketAl={paketAlVeBildir} 
      />

      {/* Üst Başlık Barı — Sade, Tek Satır Kurye Başlığı */}
      <header className="sticky top-0 z-30 bg-[#140519]/95 backdrop-blur-md border-b border-[#3E1646] px-3 sm:px-4 py-2.5">
        <div className="anasayfa-genislik flex items-center justify-between gap-2">
          
          {/* Sol: Kurye İkonu + İsim & Tek Satır Durum */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="flex w-9 h-9 rounded-xl bg-gradient-to-tr from-emerald-600 to-[#6D237A] items-center justify-center text-white shadow-md shrink-0">
              <Bike className="w-4 h-4 text-white" />
            </div>

            <div className="min-w-0 flex-1">
              <h1 className="font-sans font-extrabold text-sm sm:text-base text-white leading-tight truncate">
                {aktifKullanici?.ad_soyad || 'Kurye Personeli'}
              </h1>
              <div className="flex items-center gap-1.5 text-[11px] leading-tight mt-0.5 truncate">
                {!nobetAcik ? (
                  <span className="inline-flex items-center gap-1.5 text-rose-300 font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                    <span>Çevrimdışı</span>
                  </span>
                ) : moladaMi ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                    <span>Molada</span>
                  </span>
                ) : ilkTasinanSiparisId ? (
                  <span className="inline-flex items-center gap-1.5 text-sky-300 font-semibold shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-ping" />
                    <span>Yolda • GPS</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold shrink-0">
                    <span className={`w-1.5 h-1.5 rounded-full ${yayinAktif ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'}`} />
                    <span>{yayinAktif ? 'Müsait • GPS' : 'GPS Aranıyor'}</span>
                  </span>
                )}
                {aktifKullanici?.plaka && (
                  <span className="hidden sm:inline text-purple-200/70 truncate">
                    • {aktifKullanici.plaka}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Sağ: Nöbet Kontrolleri + Sistem Bildirim Zili */}
          <div className="flex items-center gap-1.5 shrink-0">
            {!nobetAcik ? (
              <button
                type="button"
                disabled={durumDegisiyor}
                onClick={nobeteBasla}
                className="h-9 flex items-center gap-1.5 px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer border disabled:opacity-60 bg-emerald-950/80 hover:bg-emerald-900/80 border-emerald-500/70 text-emerald-300 shadow-sm shadow-emerald-950/50"
              >
                <Power className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Nöbete Başla</span>
                <span className="sm:hidden">Aktif Ol</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={durumDegisiyor}
                  onClick={molaDurumunuDegistir}
                  className={`h-9 flex items-center gap-1 px-2.5 sm:px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer border disabled:opacity-60 ${
                    moladaMi
                      ? 'bg-emerald-950/80 hover:bg-emerald-900/80 border-emerald-500/70 text-emerald-300'
                      : 'bg-amber-950/70 hover:bg-amber-900/70 border-amber-500/60 text-amber-300'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span>{moladaMi ? 'Devam' : 'Mola'}</span>
                </button>

                <button
                  type="button"
                  disabled={durumDegisiyor}
                  onClick={nobetiKapat}
                  className="h-9 flex items-center gap-1 px-2.5 sm:px-3 rounded-xl text-xs font-extrabold transition-all cursor-pointer border disabled:opacity-60 bg-rose-950/70 hover:bg-rose-900/80 border-rose-700/70 text-rose-300"
                  title="Nöbeti Kapat (Çevrimdışı Ol)"
                >
                  <Power className="w-3.5 h-3.5 shrink-0" />
                  <span>Kapat</span>
                </button>
              </>
            )}

            <KuryeSistemBildirimZili
              bildirimler={sistemBildirimleri}
              okunmamisSayisi={okunmamisSistemSayisi}
              onBildirimTiklandi={sistemBildirimineTiklandi}
              onTumunuOkunduYap={tumunuOkunduIsaretle}
            />
          </div>
        </div>
      </header>

      {/* Gövde İçeriği */}
      <main className="anasayfa-genislik px-4 pt-5 space-y-5">

        {guncellemeVar && yeniSurumBilgisi && (
          <ApkGuncellemeUyarisi
            surumBilgisi={yeniSurumBilgisi}
            indiriliyor={apkIndiriliyor}
            hataMesaji={apkHataMesaji}
            onSimdiGuncelle={simdiGuncelle}
            onKapat={guncellemeUyariKapat}
          />
        )}

        {onayBekliyor && (
          <div className="p-4 rounded-2xl bg-amber-950/65 border border-amber-500/50 text-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-extrabold text-amber-300">
                  {belgeDurumu.belgelerTamMi
                    ? 'Belgeleriniz Tamamlandı — Patron Onayı Bekleniyor'
                    : `İş Almak İçin Belgelerinizi Yükleyin (${belgeDurumu.yuklenenSayisi}/${belgeDurumu.toplamGerekli})`}
                </p>
                <p className="text-[11px] leading-relaxed text-amber-100/85">
                  {belgeDurumu.belgelerTamMi
                    ? 'Onay verilene kadar açık işleri canlı olarak "Kaçan İş" şeklinde görürsünüz; başka bir kurye aldığında listeden düşer.'
                    : `Eksik belgeler: ${belgeDurumu.eksikBelgeler.join(', ')}. Belgeleriniz onaylanana kadar aşağıdaki işler başka kuryeler alana kadar kaçan iş olarak görünür.`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setBelgelerModaliAcik(true)}
              className="shrink-0 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#180A1F] font-black text-xs cursor-pointer transition-colors"
            >
              {belgeDurumu.belgelerTamMi ? 'Belgelerimi Görüntüle' : 'Belgelerimi Yükle'}
            </button>
          </div>
        )}

        {sunucuHatasi && (
          <div className="p-3 rounded-2xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs flex items-center gap-2.5 shadow-md">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span>{sunucuHatasi}</span>
          </div>
        )}

        {konumHataMesaji && !moladaMi && (
          <div className="p-3 rounded-2xl bg-amber-950/70 border border-amber-500/50 text-amber-200 text-xs flex items-center gap-2.5 shadow-md">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{konumHataMesaji}</span>
          </div>
        )}

        {bilgiMesaji && (
          <div className="p-3 rounded-2xl bg-emerald-950/85 border border-emerald-500/60 text-emerald-200 text-xs font-bold text-center shadow-lg">
            {bilgiMesaji}
          </div>
        )}

        {/* Sekme 1: Aktif Paketler */}
        {aktifSekme === 'aktif_paketler' && (
          <div className="space-y-4">
            {toplamAktifGorevSayisi === 0 ? (
              <div className="py-12 px-5 text-center bg-[#180A1F] rounded-3xl border border-[#3E1646] flex flex-col items-center justify-center space-y-3 shadow-lg">
                <div className="relative">
                  <div className="w-14 h-14 rounded-2xl bg-[#270F30] border border-[#4D1E57] flex items-center justify-center shadow-inner">
                    <Bike className="w-7 h-7 text-amber-400" />
                  </div>
                  <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-emerald-400 border-2 border-[#180A1F] animate-pulse" />
                </div>
                <div className="space-y-1 max-w-sm">
                  <h3 className="font-sans font-extrabold text-white text-base">
                    Üzerinizde Bekleyen Paket Yok
                  </h3>
                  <p className="text-xs text-purple-200/75 leading-relaxed">
                    Mutfakta veya şubede yeni bir sipariş hazır olduğunda sevk masasında otomatik görünecektir.
                  </p>
                </div>
                <div className="pt-1">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-bold text-emerald-300">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    Sistem Canlı Dinlemede
                  </span>
                </div>
              </div>
            ) : (
              <>
                {aktifSubeSiparisleri.map((siparis) => (
                  <SubeSiparisKarti
                    key={`sube-${siparis.id}`}
                    siparis={siparis}
                    kuryeId={kuryeId}
                    onKabulEt={subeKabulEtVeBildir}
                    onTeslimAl={subeTeslimAlVeBildir}
                    onTeslimEt={subeTeslimEtVeBildir}
                    onQrAc={(id, kod) => {
                      setSeciliQrTipi('sube');
                      setSeciliQrHedefId(id);
                      setSeciliSiparisKodu(kod);
                      setQrTaramaAcik(true);
                    }}
                    onHaritaAc={(s) => setHaritaPaket(s)}
                    kilitliMod={onayBekliyor}
                    kilitButonMetni={kilitButonMetni}
                    onBelgeYukleAc={() => setBelgelerModaliAcik(true)}
                  />
                ))}

                {aktifPaketler.map((paket) => (
                  <KuryePaketKarti
                    key={paket.id}
                    paket={paket}
                    kuryeId={kuryeId}
                    onPaketAl={paketAlVeBildir}
                    onPaketiTeslimAldi={async (id: string) => {
                      const sonuc = await paketiTeslimAldiBildir(id);
                      mesajGoster(sonuc.mesaj);
                    }}
                    onTeslimEt={teslimEtVeBildir}
                    onPaketiIptalEt={paketIptalEtVeBildir}
                    onQrAc={(kod: string) => {
                      setSeciliQrTipi('mutfak');
                      setSeciliQrHedefId(kod);
                      setSeciliSiparisKodu(kod);
                      setQrTaramaAcik(true);
                    }}
                    onHaritaAc={(pkt: any) => setHaritaPaket(pkt)}
                    kilitliMod={onayBekliyor}
                    kilitButonMetni={kilitButonMetni}
                    onBelgeYukleAc={() => setBelgelerModaliAcik(true)}
                  />
                ))}
              </>
            )}
          </div>
        )}

        {/* Sekme 2: Teslim Edilenler */}
        {aktifSekme === 'gecmis' && (
          <div className="space-y-3">
            {tumTeslimEdilenler.length === 0 ? (
              <div className="py-12 px-5 text-center bg-[#180A1F] rounded-3xl border border-[#3E1646] flex flex-col items-center justify-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-purple-400 mx-auto opacity-75" />
                <h3 className="font-sans font-extrabold text-white text-sm">
                  Bugün Henüz Tamamlanan Teslimat Yok
                </h3>
                <p className="text-xs text-purple-200/75">
                  Teslim ettiğiniz paketler bu ekranda primleriyle listelenir.
                </p>
              </div>
            ) : (
              tumTeslimEdilenler.map((teslimat: any) => {
                const kuryePayi = teslimatKuryePayiniGetir(teslimat, tabanKuryeUcreti);
                const urunTutari = Number(teslimat.urun_tutari ?? 0);
                return (
                  <div
                    key={teslimat.id || teslimat.siparis_kodu}
                    className="p-4 rounded-2xl bg-[#180A1F] border border-[#3E1646] hover:border-purple-700/70 transition-all flex justify-between items-center text-xs shadow-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-white block truncate">
                        {teslimat.sube_adi ? `🏪 ${teslimat.sube_adi} • ` : ''}
                        #{teslimat.siparis_kodu || teslimat.siparisKodu || teslimat.id} — {teslimat.musteri_adi || teslimat.musteriAdi || 'Müşteri'}
                      </span>
                      <p className="text-[11px] text-purple-200/75 mt-1 truncate">
                        {teslimat.teslimat_adresi_metni || teslimat.teslimatAdresiMetni || teslimat.adres || 'Afyonkarahisar'} • Teslim Edildi
                        {urunTutari > 0 ? ` • Ürün: ${urunTutari.toLocaleString('tr-TR')} ₺` : ''}
                      </p>
                    </div>
                    <span className="text-emerald-400 font-black font-mono text-sm shrink-0 pl-3">
                      +{kuryePayi.toLocaleString('tr-TR')} ₺
                    </span>
                  </div>
                );
              })
            )}
          </div>
        )}

        {/* Sekme 3: Kurye Cüzdanı & Hakediş Çekim */}
        {aktifSekme === 'kazanc' && (
          <KuryeCuzdanSekmesi
            kuryeId={kuryeId}
            kuryeAdi={kuryeAdi}
            aktifKullanici={aktifKullanici}
            teslimEdilenler={tumTeslimEdilenler}
          />
        )}

        {/* Sekme 4: Onaylanan Sözleşmelerim & Zaman Damgası İndirme */}
        {aktifSekme === 'sozlesmeler' && (
          <KuryeSozlesmelerSekmesi
            kuryeId={kuryeId}
            kuryeAdi={kuryeAdi}
            kuryeTelefon={kuryeTelefon}
            onBilgiMesaji={mesajGoster}
          />
        )}

      </main>

      {/* Akıllı Kaydırma Duyarlı Mobil & Masaüstü Alt Menü (Yukarı Çıkarken Görünür, Aşağı İnerken Gizlenir) */}
      <KuryeAltMenu
        aktifSekme={aktifSekme}
        onSekmeDegistir={setAktifSekme}
        aktifPaketSayisi={toplamAktifGorevSayisi}
        teslimEdilenSayisi={tumTeslimEdilenler.length}
        ayarlarAcik={ayarlarModaliAcik}
        onAyarlarAc={() => setAyarlarModaliAcik(true)}
        ayarlarUyarisi={(androidIcinde && !pilMuafiyetiVar) || onayBekliyor}
      />

      {/* Kurye QR & PIN Doğrulama Modalı (Mutfak ve Şube Siparişleri İçin) */}
      {qrTaramaAcik && (
        <KuryeQrTarayiciModali
          siparisKodu={seciliSiparisKodu}
          onKapat={() => setQrTaramaAcik(false)}
          onTeslimatTamamlandi={async (kod: string, pin: string, dogrulamaYontemi?: 'pin' | 'qr') => {
            if (seciliQrTipi === 'sube') {
              return await subeTeslimEtVeBildir(
                seciliQrHedefId || kod,
                pin,
                dogrulamaYontemi
              );
            }
            return await teslimEtVeBildir(kod, pin, dogrulamaYontemi);
          }}
        />
      )}

      {/* Kurye Canlı Harita & Rota Modalı */}
      {haritaPaket && (
        <KuryeHaritaModali
          paket={haritaPaket}
          kuryeKonum={sonKonum}
          onKapat={() => setHaritaPaket(null)}
        />
      )}

      {/* Kurye Taşıma Sözleşmesi & KVKK Zaman Damgalı Onay Modalı */}
      {sozlesmeModaliAcik && (
        <KuryeSozlesmeOnayModali
          kuryeId={kuryeId}
          kuryeAdi={kuryeAdi}
          kuryeTelefon={kuryeTelefon}
          onKapat={() => setSozlesmeModaliAcik(false)}
          onOnayTamamlandi={() => {
            mesajGoster('Kurye taşıma sözleşmesi ve KVKK onayı zaman damgasıyla mühürlendi.');
          }}
        />
      )}

      {/* Kurye Zil Sesi Seç & Özel Alarm Yükle Modalı */}
      {zilModaliAcik && (
        <KuryeZilAyarModali
          onKapat={() => setZilModaliAcik(false)}
          onKaydedildi={() => {
            mesajGoster('Kurye alarm zil sesi ve seviyesi kaydedildi.');
          }}
        />
      )}

      {/* Kurye Ayarlar & Araçlar Çekmecesi (Alt Menüden Açılır) */}
      {ayarlarModaliAcik && (
        <KuryeAyarlarModali
          kuryeAdi={aktifKullanici?.ad_soyad || 'Kurye Personeli'}
          kuryeDetay={[
            aktifKullanici?.arac_tipi || 'Motorlu Kurye',
            aktifKullanici?.ilce || 'Afyonkarahisar',
            aktifKullanici?.plaka ? `Plaka: ${aktifKullanici.plaka}` : ''
          ]
            .filter(Boolean)
            .join(' • ')}
          onKapat={() => setAyarlarModaliAcik(false)}
          onBelgelerAc={() => setBelgelerModaliAcik(true)}
          belgeUyarisi={onayBekliyor}
          belgeDurumMetni={
            belgeDurumu.onayliMi
              ? 'Onaylı'
              : belgeDurumu.belgelerTamMi
              ? 'Onay Bekliyor'
              : `Eksik (${belgeDurumu.yuklenenSayisi}/${belgeDurumu.toplamGerekli})`
          }
          onZilSecAc={() => setZilModaliAcik(true)}
          onHizliOnayAc={() => setSozlesmeModaliAcik(true)}
          onSozlesmelereGit={() => setAktifSekme('sozlesmeler')}
          onCikisYap={guvenliCikisYap}
          androidIcinde={androidIcinde}
          pilMuafiyetiVar={pilMuafiyetiVar}
          onPilDurumuGuncelle={() => setPilMuafiyetiVar(androidPilMuafiyetiVarMi())}
          uygulamaSurumu={yerelSurumBilgisi.surumAdi}
          guncellemeKontrolEdiliyor={guncellemeKontrolEdiliyor}
          onGuncellemeKontrolEt={async () => {
            const sonuc = await guncellemeYenidenKontrolEt({ manuel: true });
            if (sonuc.guncellemeVar && sonuc.surum) {
              mesajGoster(`Yeni v${sonuc.surum.surumAdi} sürümü hazır! Üstteki kutudan güncelleyebilirsiniz.`);
            } else {
              mesajGoster(`Uygulamanız güncel (v${sonuc.yerelSurum}).`);
            }
          }}
          mesajGoster={mesajGoster}
        />
      )}

      {/* Kurye Belgelerim & Evrak Yükleme Modalı */}
      {belgelerModaliAcik && aktifKullanici && (
        <KuryeBelgelerModali
          kuryeId={kuryeId}
          aktifKullanici={aktifKullanici}
          onKapat={() => setBelgelerModaliAcik(false)}
          onGuncellendi={(guncel, mesaj) => {
            aktifKullaniciGuncelle(guncel);
            mesajGoster(mesaj);
          }}
        />
      )}
    </div>
  );
};
