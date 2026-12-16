import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  KeyRound,
  Lock,
  LogIn,
  MapPin,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Upload,
  User,
  UserPlus,
  X
} from 'lucide-react';
import { kullaniciHafizasiKullan } from '@/src/OrtakHavuz/KullaniciHafizasi';
import {
  AFYON_ILCELERI,
  KURYE_ARAC_TIPLERI,
  KURYE_FAALIYET_BELGESI_DURUMLARI,
  KURYE_GUVENLIK_SORULARI,
  P1_YETKI_BELGESI_DURUMLARI,
  kuryeGuvenlikSorusuGetir,
  kuryeSifreSifirla,
  turkPlakaGecerliMi
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import {
  telefonCanliDurumunuGetir,
  telefonGecerliMi,
  telefonMaskele
} from '@/src/MalzemeCekmeceleri/Dogrulama/telefonDogrulayici';
import { sunucuyaGorselYukle } from '@/src/MalzemeCekmeceleri/sunucuGorselYukleyici';
import { hukukiSozlesmeleriGetir } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukDeposu';
import { useCanliSozlesmeler } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/useCanliSozlesmeler';
import {
  denemeLimitiKontrolEt,
  formGuvenlikKontrolEt,
  type GuvenlikIslemTipi
} from '@/src/MalzemeCekmeceleri/GuvenlikZirhi/BotVeDenemeKorumasi';

type GirisSekmesi = 'giris' | 'kayit' | 'sifre_sifirla';

const EHLIYET_SECENEKLERI = [
  'Var (A / A1 / A2 - Motosiklet Ehliyeti)',
  'Var (B Sınıfı - Otomobil / 50cc)',
  'Bisiklet / Yaya (Ehliyet Gerekmez)'
] as const;

const BELGE_BEYAN_SECENEKLERI = [
  'Temiz Sabıka Kaydı & Geçerli Trafik Sigortası / Muayene Mevcut',
  'Bisiklet / Yaya — Temiz Adli Sicil Beyanı Mevcut'
] as const;

export const KuryeGirisEkrani: React.FC = () => {
  const { kuryeOlarakGirisYap, kuryeOlarakKayitOl, yukleniyor } = kullaniciHafizasiKullan();
  const {
    sozlesmeler: dinamikSozlesmeler,
    sozlesmeHaritasi,
    yukleniyor: sozlesmelerYukleniyor,
    hata: sozlesmeHatasi
  } = useCanliSozlesmeler('kurye_basvuru');

  const [aktifSekme, setAktifSekme] = useState<GirisSekmesi>('giris');
  const [hataMesaji, setHataMesaji] = useState('');
  const [basariMesaji, setBasariMesaji] = useState('');
  const [botTuzagi, setBotTuzagi] = useState('');
  const [kilitKalanSaniye, setKilitKalanSaniye] = useState<number>(0);
  const formAcilisZamaniRef = useRef<number>(Date.now());
  const [kayitOnayBekliyorBilgi, setKayitOnayBekliyorBilgi] = useState<{
    adSoyad: string;
    telefon: string;
    mesaj: string;
  } | null>(null);

  // Giriş alanları
  const [girisTelefon, setGirisTelefon] = useState('');
  const [girisSifre, setGirisSifre] = useState('');
  const [girisSifreGorunur, setGirisSifreGorunur] = useState(false);

  // Kayıt alanları
  const [adSoyad, setAdSoyad] = useState('');
  const [kayitTelefon, setKayitTelefon] = useState('');
  const [kayitSifre, setKayitSifre] = useState('');
  const [kayitSifreTekrar, setKayitSifreTekrar] = useState('');
  const [kayitSifreGorunur, setKayitSifreGorunur] = useState(false);
  const [guvenlikSorusu, setGuvenlikSorusu] = useState<string>(KURYE_GUVENLIK_SORULARI[0]);
  const [guvenlikCevabi, setGuvenlikCevabi] = useState('');
  const [ilce, setIlce] = useState<string>(AFYON_ILCELERI[0]);
  const [aracTipi, setAracTipi] = useState<string>(KURYE_ARAC_TIPLERI[0]);
  const [plaka, setPlaka] = useState('');
  const [ehliyetDurumu, setEhliyetDurumu] = useState<string>(EHLIYET_SECENEKLERI[0]);
  const [belgeBeyani, setBelgeBeyani] = useState<string>(BELGE_BEYAN_SECENEKLERI[0]);
  const [p1BelgeDurumu, setP1BelgeDurumu] = useState<string>(P1_YETKI_BELGESI_DURUMLARI[0]);
  const [p1BelgeNo, setP1BelgeNo] = useState('');
  const [faaliyetBelgeDurumu, setFaaliyetBelgeDurumu] = useState<string>(
    KURYE_FAALIYET_BELGESI_DURUMLARI[0]
  );
  const [faaliyetBelgeNo, setFaaliyetBelgeNo] = useState('');
  const [ehliyetGorselUrl, setEhliyetGorselUrl] = useState('');
  const [p1BelgeGorselUrl, setP1BelgeGorselUrl] = useState('');
  const [faaliyetBelgeGorselUrl, setFaaliyetBelgeGorselUrl] = useState('');
  const [yuklenenBelgeAlani, setYuklenenBelgeAlani] = useState<string | null>(null);

  // Dinamik merkezi sunucu sözleşme okuma & onay durumları
  const [okunanSozlesmeler, setOkunanSozlesmeler] = useState<Record<string, boolean>>({});
  const [onaylananSozlesmeler, setOnaylananSozlesmeler] = useState<Record<string, boolean>>({});
  const [okunanSozlesmeTuru, setOkunanSozlesmeTuru] = useState<string | null>(null);

  // Şifre sıfırlama alanları
  const [sifirlaTelefon, setSifirlaTelefon] = useState('');
  const [bulunanGuvenlikSorusu, setBulunanGuvenlikSorusu] = useState('');
  const [sifirlaCevap, setSifirlaCevap] = useState('');
  const [yeniSifre, setYeniSifre] = useState('');
  const [yeniSifreTekrar, setYeniSifreTekrar] = useState('');
  const [islemde, setIslemde] = useState(false);

  const aracPlakaGerekli = aracTipi === 'Motosiklet' || aracTipi === 'Otomobil';
  const girisTelDurumu = telefonCanliDurumunuGetir(girisTelefon);
  const kayitTelDurumu = telefonCanliDurumunuGetir(kayitTelefon);
  const sifirlaTelDurumu = telefonCanliDurumunuGetir(sifirlaTelefon);
  const plakaGecerli = !aracPlakaGerekli || turkPlakaGecerliMi(plaka);

  const belgeGorselYukle = async (
    e: React.ChangeEvent<HTMLInputElement>,
    hedef: 'ehliyet' | 'p1' | 'faaliyet'
  ) => {
    const dosya = e.target.files?.[0];
    e.target.value = '';
    if (!dosya) return;
    setHataMesaji('');
    setYuklenenBelgeAlani(hedef);
    try {
      const sonuc = await sunucuyaGorselYukle(dosya, 'belgeler');
      if (!sonuc.basarili || !sonuc.url) {
        setHataMesaji(sonuc.hata || 'Belge görseli yüklenemedi.');
        return;
      }
      if (hedef === 'ehliyet') setEhliyetGorselUrl(sonuc.url);
      if (hedef === 'p1') setP1BelgeGorselUrl(sonuc.url);
      if (hedef === 'faaliyet') setFaaliyetBelgeGorselUrl(sonuc.url);
    } catch {
      setHataMesaji('Belge görseli yüklenirken beklenmeyen bir hata oluştu.');
    } finally {
      setYuklenenBelgeAlani(null);
    }
  };

  const sekmeIcinGenelKilitKontrolEt = (sekme: GirisSekmesi) => {
    const islemMap: Record<GirisSekmesi, { islem: GuvenlikIslemTipi; anahtar: string }> = {
      giris: { islem: 'giris', anahtar: 'genel_giris' },
      kayit: { islem: 'kayit', anahtar: 'genel_kayit' },
      sifre_sifirla: { islem: 'sifre_sifirla', anahtar: 'genel_sifirla' }
    };
    const hedef = islemMap[sekme];
    const durum = denemeLimitiKontrolEt(hedef.islem, hedef.anahtar);
    setKilitKalanSaniye(durum.izinli ? 0 : durum.kalanSaniye);
  };

  useEffect(() => {
    sekmeIcinGenelKilitKontrolEt(aktifSekme);
    formAcilisZamaniRef.current = Date.now();
    setBotTuzagi('');
  }, [aktifSekme, bulunanGuvenlikSorusu]);

  useEffect(() => {
    if (kilitKalanSaniye <= 0) return;
    const zamanlayici = window.setInterval(() => {
      setKilitKalanSaniye((onceki) => {
        if (onceki <= 1) {
          setHataMesaji('');
          return 0;
        }
        return onceki - 1;
      });
    }, 1000);
    return () => window.clearInterval(zamanlayici);
  }, [kilitKalanSaniye]);

  const sekmeDegistir = (sekme: GirisSekmesi) => {
    setAktifSekme(sekme);
    setHataMesaji('');
    setBasariMesaji('');
    setKayitOnayBekliyorBilgi(null);
    setBotTuzagi('');
    formAcilisZamaniRef.current = Date.now();
  };

  const botVeHizKorumasiDogrula = (): boolean => {
    if (kilitKalanSaniye > 0) {
      setHataMesaji(
        `Çok fazla deneme yapıldı. Güvenliğiniz için lütfen ${kilitKalanSaniye} saniye bekleyiniz.`
      );
      return false;
    }

    const kontrol = formGuvenlikKontrolEt({
      tuzakDegeri: botTuzagi,
      formAcilisZamaniMs: formAcilisZamaniRef.current
    });
    if (!kontrol.gecerli) {
      setHataMesaji(
        kontrol.mesaj || 'Güvenlik doğrulaması başarısız oldu. Lütfen tekrar deneyiniz.'
      );
      return false;
    }
    return true;
  };

  const handleGirisSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHataMesaji('');
    setBasariMesaji('');

    if (!botVeHizKorumasiDogrula()) return;

    const telKontrol = telefonGecerliMi(girisTelefon);
    if (!telKontrol.gecerli) {
      setHataMesaji(telKontrol.hata || 'Lütfen geçerli bir cep telefonu numarası giriniz.');
      return;
    }

    const sonuc = await kuryeOlarakGirisYap(girisTelefon, girisSifre);
    if (!sonuc.basarili) {
      if (sonuc.kilitKalanSaniye && sonuc.kilitKalanSaniye > 0) {
        setKilitKalanSaniye(sonuc.kilitKalanSaniye);
      }
      setHataMesaji(sonuc.mesaj);
    }
  };

  const zorunluSozlesmeler = dinamikSozlesmeler.filter((s) => s.zorunluMu !== false);
  const onaylananSozlesmeSayisi = dinamikSozlesmeler.filter((s) =>
    Boolean(onaylananSozlesmeler[s.tur])
  ).length;
  const tumZorunluOnayliMi =
    !sozlesmelerYukleniyor &&
    !sozlesmeHatasi &&
    dinamikSozlesmeler.length > 0 &&
    zorunluSozlesmeler.every(
      (s) => Boolean(okunanSozlesmeler[s.tur]) && Boolean(onaylananSozlesmeler[s.tur])
    );

  const handleKayitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHataMesaji('');
    setBasariMesaji('');

    if (!botVeHizKorumasiDogrula()) return;

    const temizAd = adSoyad.trim().replace(/\s+/g, ' ');
    if (temizAd.length < 3 || !/^[a-zA-ZçğıöşüÇĞİÖŞÜ\s'.-]{3,80}$/.test(temizAd)) {
      setHataMesaji('Lütfen geçerli bir Ad Soyad giriniz (yalnızca harf, en az 3 karakter).');
      return;
    }

    const telKontrol = telefonGecerliMi(kayitTelefon);
    if (!telKontrol.gecerli) {
      setHataMesaji(telKontrol.hata || 'Lütfen geçerli bir Türkiye cep telefonu giriniz.');
      return;
    }

    if (aracPlakaGerekli && !turkPlakaGecerliMi(plaka)) {
      setHataMesaji('Lütfen geçerli bir Türkiye araç plakası giriniz (Örn: 03 AFY 123).');
      return;
    }

    if (kayitSifre !== kayitSifreTekrar) {
      setHataMesaji('Girdiğiniz şifreler birbiriyle eşleşmiyor.');
      return;
    }

    if (!tumZorunluOnayliMi) {
      setHataMesaji(
        'Kayıt işlemini tamamlamak için tüm zorunlu sözleşmeleri açıp okuyarak onaylamalısınız.'
      );
      return;
    }

    const onaylananListe = dinamikSozlesmeler.filter((s) =>
      Boolean(onaylananSozlesmeler[s.tur])
    );

    const sonuc = await kuryeOlarakKayitOl({
      ad_soyad: temizAd,
      telefon: kayitTelefon,
      sifre: kayitSifre,
      guvenlik_sorusu: guvenlikSorusu,
      guvenlik_cevabi: guvenlikCevabi,
      ilce,
      arac_tipi: aracTipi,
      plaka: aracPlakaGerekli ? plaka : '',
      ehliyet_durumu: ehliyetDurumu,
      belge_beyani: belgeBeyani,
      p1_belge_durumu: p1BelgeDurumu,
      p1_belge_no: p1BelgeNo,
      kurye_faaliyet_belge_durumu: faaliyetBelgeDurumu,
      kurye_faaliyet_belge_no: faaliyetBelgeNo,
      ehliyet_gorsel_url: ehliyetGorselUrl,
      p1_belge_gorsel_url: p1BelgeGorselUrl,
      faaliyet_belge_gorsel_url: faaliyetBelgeGorselUrl,
      onaylanan_sozlesmeler: onaylananListe
    });

    if (!sonuc.basarili) {
      if (sonuc.kilitKalanSaniye && sonuc.kilitKalanSaniye > 0) {
        setKilitKalanSaniye(sonuc.kilitKalanSaniye);
      }
      setHataMesaji(sonuc.mesaj);
      return;
    }

    setKayitOnayBekliyorBilgi({
      adSoyad: temizAd,
      telefon: kayitTelefon.trim(),
      mesaj: sonuc.mesaj
    });
    setKayitSifre('');
    setKayitSifreTekrar('');
    setGuvenlikCevabi('');
    setP1BelgeNo('');
    setFaaliyetBelgeNo('');
    setEhliyetGorselUrl('');
    setP1BelgeGorselUrl('');
    setFaaliyetBelgeGorselUrl('');
    setOkunanSozlesmeler({});
    setOnaylananSozlesmeler({});
  };

  const handleGuvenlikSorusuSorgula = async (e: React.FormEvent) => {
    e.preventDefault();
    setHataMesaji('');
    setBasariMesaji('');

    if (!botVeHizKorumasiDogrula()) return;

    setIslemde(true);
    try {
      const sonuc = await kuryeGuvenlikSorusuGetir(sifirlaTelefon);
      if (!sonuc.basarili || !sonuc.soru) {
        setBulunanGuvenlikSorusu('');
        if (sonuc.kilitKalanSaniye && sonuc.kilitKalanSaniye > 0) {
          setKilitKalanSaniye(sonuc.kilitKalanSaniye);
        }
        setHataMesaji(sonuc.mesaj || 'Güvenlik sorusu alınamadı.');
      } else {
        setBulunanGuvenlikSorusu(sonuc.soru);
      }
    } finally {
      setIslemde(false);
    }
  };

  const handleSifreSifirlaSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setHataMesaji('');
    setBasariMesaji('');

    if (!botVeHizKorumasiDogrula()) return;

    if (yeniSifre !== yeniSifreTekrar) {
      setHataMesaji('Yeni şifreler birbiriyle eşleşmiyor.');
      return;
    }

    setIslemde(true);
    try {
      const sonuc = await kuryeSifreSifirla({
        telefon: sifirlaTelefon,
        guvenlikCevabi: sifirlaCevap,
        yeniSifre
      });
      if (!sonuc.basarili) {
        if (sonuc.kilitKalanSaniye && sonuc.kilitKalanSaniye > 0) {
          setKilitKalanSaniye(sonuc.kilitKalanSaniye);
        }
        setHataMesaji(sonuc.mesaj);
      } else {
        setKilitKalanSaniye(0);
        setBasariMesaji(sonuc.mesaj);
        setGirisTelefon(sifirlaTelefon);
        setBulunanGuvenlikSorusu('');
        setSifirlaCevap('');
        setYeniSifre('');
        setYeniSifreTekrar('');
        setAktifSekme('giris');
      }
    } finally {
      setIslemde(false);
    }
  };

  const [sozlesmeSonunaGelindi, setSozlesmeSonunaGelindi] = useState(false);
  const sozlesmeKaydirmaRef = useRef<HTMLDivElement | null>(null);

  const sozlesmeMetniniAc = (tur: string) => {
    setSozlesmeSonunaGelindi(false);
    setOkunanSozlesmeTuru(tur);
  };

  useEffect(() => {
    if (!okunanSozlesmeTuru) {
      setSozlesmeSonunaGelindi(false);
      return;
    }
    setSozlesmeSonunaGelindi(false);
    const zamanlayici = window.setTimeout(() => {
      const eleman = sozlesmeKaydirmaRef.current;
      if (eleman) {
        // Kaydırma çubuğu gerektirmeyecek kadar kısa metinlerde otomatik aktif et
        if (eleman.scrollHeight <= eleman.clientHeight + 25) {
          setSozlesmeSonunaGelindi(true);
        } else {
          eleman.scrollTop = 0;
        }
      }
    }, 120);
    return () => window.clearTimeout(zamanlayici);
  }, [okunanSozlesmeTuru]);

  const handleSozlesmeKaydirma = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 30) {
      setSozlesmeSonunaGelindi(true);
    }
  };

  const okunanSozlesme = okunanSozlesmeTuru
    ? sozlesmeHaritasi[okunanSozlesmeTuru] || hukukiSozlesmeleriGetir()[okunanSozlesmeTuru] || null
    : null;

  const okunanSozlesmeyiOnayla = () => {
    if (!okunanSozlesmeTuru || !sozlesmeSonunaGelindi) return;
    const tur = okunanSozlesmeTuru;
    setOkunanSozlesmeler((onceki) => ({ ...onceki, [tur]: true }));
    setOnaylananSozlesmeler((onceki) => ({ ...onceki, [tur]: true }));
    setOkunanSozlesmeTuru(null);
  };

  return (
    <div className="min-h-dvh bg-[#0C020E] text-gray-100 font-sans flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-[#180A1F] border border-[#4B1D55] rounded-3xl shadow-2xl shadow-black/80 overflow-hidden">
        {/* Üst Kurumsal Başlık */}
        <div className="bg-gradient-to-r from-[#2D0E36] via-[#41154E] to-[#240B2C] border-b border-[#4B1D55] px-5 py-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-amber-500/30 to-purple-500/30 p-0.5 shadow-lg shrink-0 flex items-center justify-center overflow-hidden border-2 border-amber-400/50">
            <img
              src="/assets/aistudio/image_48081a60_bc73ebae.jpg"
              alt="Afyon Ev Lezzetleri"
              className="w-full h-full object-cover rounded-[14px]"
            />
          </div>
          <div className="space-y-0.5">
            <h1 className="font-sans font-black text-base sm:text-lg text-white tracking-tight">
              Afyon Ev Lezzetleri
            </h1>
            <p className="text-[11px] text-purple-200/80">
              Kurye Operasyon ve Giriş Paneli
            </p>
          </div>
        </div>

        {/* Sekme Anahtarı: Yalnızca Giriş Yap ve Kurye Kaydı */}
        <div className="p-3 bg-[#120616] border-b border-[#3E1646] grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => sekmeDegistir('giris')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              aktifSekme === 'giris' || aktifSekme === 'sifre_sifirla'
                ? 'bg-gradient-to-r from-[#6D237A] to-[#4E1659] text-white border border-amber-400/40 shadow'
                : 'text-purple-200/75 hover:text-white hover:bg-[#240B2C]'
            }`}
          >
            <LogIn className="w-3.5 h-3.5 text-amber-300" />
            <span>Giriş Yap</span>
          </button>

          <button
            type="button"
            onClick={() => sekmeDegistir('kayit')}
            className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
              aktifSekme === 'kayit'
                ? 'bg-gradient-to-r from-[#6D237A] to-[#4E1659] text-white border border-amber-400/40 shadow'
                : 'text-purple-200/75 hover:text-white hover:bg-[#240B2C]'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5 text-emerald-300" />
            <span>Kurye Kaydı</span>
          </button>
        </div>

        {/* Form Gövdesi */}
        <div className="p-5 sm:p-6 space-y-4">
          {kilitKalanSaniye > 0 && (
            <div className="p-3 rounded-2xl bg-amber-950/75 border border-amber-500/50 text-amber-200 text-xs font-semibold flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Deneme sınırı kilidi aktif: Güvenliğiniz için{' '}
                <strong className="font-black text-white">{kilitKalanSaniye} saniye</strong>{' '}
                bekleyiniz.
              </span>
            </div>
          )}

          {hataMesaji && (
            <div className="p-3 rounded-2xl bg-rose-950/75 border border-rose-500/50 text-rose-200 text-xs font-semibold flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{hataMesaji}</span>
            </div>
          )}

          {basariMesaji && (
            <div className="p-3 rounded-2xl bg-emerald-950/75 border border-emerald-500/50 text-emerald-200 text-xs font-semibold flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>{basariMesaji}</span>
            </div>
          )}

          {/* SEKME 1: KURYE GİRİŞİ */}
          {aktifSekme === 'giris' && (
            <form onSubmit={handleGirisSubmit} className="space-y-4">
              {/* Görünmez Bot Tuzağı (Honeypot) */}
              <div
                aria-hidden="true"
                className="fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none"
              >
                <label htmlFor="kurye_giris_bot_tuzagi">Web Adresi</label>
                <input
                  id="kurye_giris_bot_tuzagi"
                  name="kurumsal_web_dogrulama"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={botTuzagi}
                  onChange={(e) => setBotTuzagi(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-purple-200">Cep Telefonu</label>
                  {girisTelDurumu.operator && (
                    <span className={`text-[11px] font-bold ${girisTelDurumu.operator.renk}`}>
                      {girisTelDurumu.operator.ad}
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Phone className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    required
                    value={girisTelefon}
                    onChange={(e) => setGirisTelefon(telefonMaskele(e.target.value))}
                    placeholder="05XX XXX XX XX"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-purple-300/40 focus:outline-none"
                  />
                </div>
                {girisTelDurumu.hata && (
                  <p className="text-[11px] font-semibold text-rose-300">{girisTelDurumu.hata}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-purple-200">Şifre</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={girisSifreGorunur ? 'text' : 'password'}
                    required
                    value={girisSifre}
                    onChange={(e) => setGirisSifre(e.target.value)}
                    placeholder="Kurye şifreniz"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-10 pr-11 py-2.5 text-sm text-white placeholder-purple-300/40 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setGirisSifreGorunur((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-300 hover:text-white cursor-pointer"
                  >
                    {girisSifreGorunur ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={yukleniyor || kilitKalanSaniye > 0}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-[#180A1F] font-black text-sm shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {kilitKalanSaniye > 0
                  ? `Kilitli (${kilitKalanSaniye} sn)`
                  : yukleniyor
                  ? 'Kontrol Ediliyor...'
                  : 'Kurye Paneline Giriş Yap'}
              </button>

              <div className="flex items-center justify-between text-[11px] text-purple-300/80 pt-1">
                <button
                  type="button"
                  onClick={() => sekmeDegistir('sifre_sifirla')}
                  className="hover:text-amber-300 underline cursor-pointer"
                >
                  Şifremi unuttum
                </button>
                <button
                  type="button"
                  onClick={() => sekmeDegistir('kayit')}
                  className="hover:text-emerald-300 font-semibold cursor-pointer"
                >
                  Yeni kurye başvurusu yap →
                </button>
              </div>
            </form>
          )}

          {/* SEKME 2: KURYE KENDİ KENDİNE KAYIT */}
          {aktifSekme === 'kayit' && kayitOnayBekliyorBilgi && (
            <div className="p-5 rounded-2xl bg-emerald-950/50 border border-emerald-500/40 space-y-4 text-center">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 mx-auto flex items-center justify-center">
                <Clock className="w-6 h-6 text-emerald-300" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-base font-black text-white">
                  Başvurunuz Alındı — Süper Admin Onayı Bekleniyor
                </h2>
                <p className="text-xs text-emerald-100/90 leading-relaxed">
                  Sayın <strong>{kayitOnayBekliyorBilgi.adSoyad}</strong> ({kayitOnayBekliyorBilgi.telefon}),{' '}
                  {kayitOnayBekliyorBilgi.mesaj}
                </p>
                <p className="text-[11px] text-purple-200/80 leading-relaxed pt-1">
                  Güvenlik gereği hesabınız onaylanana kadar operasyon ekranlarına ve canlı siparişlere erişim kapalı tutulur. Onay sonrası giriş yapabilirsiniz.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setGirisTelefon(kayitOnayBekliyorBilgi.telefon);
                  sekmeDegistir('giris');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#180A1F] font-black text-xs cursor-pointer transition-colors"
              >
                Giriş Ekranına Dön
              </button>
            </div>
          )}

          {aktifSekme === 'kayit' && !kayitOnayBekliyorBilgi && (
            <form onSubmit={handleKayitSubmit} className="space-y-3.5 text-xs">
              {/* Görünmez Bot Tuzağı (Honeypot) */}
              <div
                aria-hidden="true"
                className="fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none"
              >
                <label htmlFor="kurye_kayit_bot_tuzagi">Web Adresi</label>
                <input
                  id="kurye_kayit_bot_tuzagi"
                  name="kurumsal_kayit_dogrulama"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={botTuzagi}
                  onChange={(e) => setBotTuzagi(e.target.value)}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Ad Soyad</label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={adSoyad}
                      onChange={(e) => setAdSoyad(e.target.value)}
                      placeholder="Adınız Soyadınız"
                      className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block font-bold text-purple-200">Cep Telefonu</label>
                    {kayitTelDurumu.operator && (
                      <span className={`text-[10px] font-bold ${kayitTelDurumu.operator.renk}`}>
                        {kayitTelDurumu.operator.ad}
                      </span>
                    )}
                  </div>
                  <div className="relative">
                    <Phone className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      required
                      value={kayitTelefon}
                      onChange={(e) => setKayitTelefon(telefonMaskele(e.target.value))}
                      placeholder="05XX XXX XX XX"
                      className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none"
                    />
                  </div>
                  {kayitTelDurumu.hata && (
                    <p className="text-[10px] font-semibold text-rose-300">{kayitTelDurumu.hata}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Şifre (En az 6 karakter)</label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-amber-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={kayitSifreGorunur ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={kayitSifre}
                      onChange={(e) => setKayitSifre(e.target.value)}
                      placeholder="Şifre belirleyin"
                      className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-9 pr-9 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setKayitSifreGorunur((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-purple-300 hover:text-white cursor-pointer"
                    >
                      {kayitSifreGorunur ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Şifre Tekrar</label>
                  <input
                    type={kayitSifreGorunur ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={kayitSifreTekrar}
                    onChange={(e) => setKayitSifreTekrar(e.target.value)}
                    placeholder="Şifreyi doğrulayın"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Çalışma Bölgesi / İlçe</label>
                  <div className="relative">
                    <MapPin className="w-3.5 h-3.5 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <select
                      value={ilce}
                      onChange={(e) => setIlce(e.target.value)}
                      className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-9 pr-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                    >
                      {AFYON_ILCELERI.map((ilc) => (
                        <option key={ilc} value={ilc}>
                          {ilc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Araç Tipi</label>
                  <select
                    value={aracTipi}
                    onChange={(e) => setAracTipi(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {KURYE_ARAC_TIPLERI.map((tip) => (
                      <option key={tip} value={tip}>
                        {tip}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {aracPlakaGerekli && (
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Araç Plakası (Zorunlu)</label>
                  <input
                    type="text"
                    required
                    value={plaka}
                    onChange={(e) => setPlaka(e.target.value.toUpperCase())}
                    placeholder="Örn: 03 AFY 123"
                    className={`w-full bg-[#110415] border rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none ${
                      plaka.trim() !== '' && !plakaGecerli
                        ? 'border-rose-500/80 focus:border-rose-400'
                        : 'border-[#4B1D55] focus:border-amber-400'
                    }`}
                  />
                  {plaka.trim() !== '' && !plakaGecerli && (
                    <p className="text-[10px] font-semibold text-rose-300">
                      Geçerli Türkiye plaka biçimi kullanınız (Örn: 03 AFY 123).
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Ehliyet Durumu</label>
                  <select
                    value={ehliyetDurumu}
                    onChange={(e) => setEhliyetDurumu(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {EHLIYET_SECENEKLERI.map((eSec) => (
                      <option key={eSec} value={eSec}>
                        {eSec}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Sabıka / Belge Beyanı</label>
                  <select
                    value={belgeBeyani}
                    onChange={(e) => setBelgeBeyani(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {BELGE_BEYAN_SECENEKLERI.map((bSec) => (
                      <option key={bSec} value={bSec}>
                        {bSec}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">P1* Yetki Belgesi Durumu</label>
                  <select
                    value={p1BelgeDurumu}
                    onChange={(e) => setP1BelgeDurumu(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {P1_YETKI_BELGESI_DURUMLARI.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">P1 Belge No (Varsa)</label>
                  <input
                    type="text"
                    value={p1BelgeNo}
                    onChange={(e) => setP1BelgeNo(e.target.value.toUpperCase())}
                    placeholder="Örn: UAB.P1.03.12345"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Kurye Faaliyet Belgesi</label>
                  <select
                    value={faaliyetBelgeDurumu}
                    onChange={(e) => setFaaliyetBelgeDurumu(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {KURYE_FAALIYET_BELGESI_DURUMLARI.map((sec) => (
                      <option key={sec} value={sec}>
                        {sec}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Faaliyet Belge No (Varsa)</label>
                  <input
                    type="text"
                    value={faaliyetBelgeNo}
                    onChange={(e) => setFaaliyetBelgeNo(e.target.value.toUpperCase())}
                    placeholder="Belge numarası (isteğe bağlı)"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white font-mono uppercase placeholder-purple-300/40 focus:outline-none"
                  />
                </div>
              </div>

              {/* İsteğe Bağlı Belge Fotoğrafı Yükleme */}
              <div className="p-3 rounded-2xl bg-[#110415] border border-[#4B1D55] space-y-2">
                <span className="block text-[11px] font-bold text-purple-200">
                  Belge Görselleri (İsteğe Bağlı — Hızlı Onay İçin)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    { id: 'ehliyet' as const, etiket: 'Ehliyet', url: ehliyetGorselUrl },
                    { id: 'p1' as const, etiket: 'P1* Belgesi', url: p1BelgeGorselUrl },
                    { id: 'faaliyet' as const, etiket: 'Faaliyet Belgesi', url: faaliyetBelgeGorselUrl }
                  ].map((belge) => (
                    <label
                      key={belge.id}
                      className={`flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border text-[11px] font-bold cursor-pointer transition-colors ${
                        belge.url
                          ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-300'
                          : 'bg-[#1A0821] hover:bg-[#240B2C] border-[#4B1D55] text-purple-200'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        {yuklenenBelgeAlani === belge.id
                          ? 'Yükleniyor...'
                          : belge.url
                          ? `${belge.etiket} Yüklendi`
                          : `${belge.etiket} Ekle`}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={yuklenenBelgeAlani !== null}
                        onChange={(e) => belgeGorselYukle(e, belge.id)}
                        className="sr-only"
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Güvenlik Sorusu</label>
                  <select
                    value={guvenlikSorusu}
                    onChange={(e) => setGuvenlikSorusu(e.target.value)}
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white focus:outline-none cursor-pointer"
                  >
                    {KURYE_GUVENLIK_SORULARI.map((soru) => (
                      <option key={soru} value={soru}>
                        {soru}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-purple-200">Güvenlik Cevabı</label>
                  <input
                    type="text"
                    required
                    value={guvenlikCevabi}
                    onChange={(e) => setGuvenlikCevabi(e.target.value)}
                    placeholder="Şifre sıfırlama cevabınız"
                    className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3 py-2 text-xs text-white placeholder-purple-300/40 focus:outline-none"
                  />
                </div>
              </div>

              {/* Dinamik Sözleşme Onayları + Oku Modalları */}
              <div className="p-4 rounded-2xl bg-[#110415] border border-[#4B1D55] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-amber-300">
                    <FileCheck2 className="w-4 h-4 shrink-0 text-amber-400" />
                    <span>Yasal Sözleşme ve Onaylar</span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-[#3A1447] border border-[#5C2370] text-[10px] font-bold text-purple-100 shrink-0">
                    {onaylananSozlesmeSayisi} / {dinamikSozlesmeler.length} Onaylandı
                  </span>
                </div>

                {sozlesmelerYukleniyor ? (
                  <div className="py-3 text-center text-[11px] text-purple-200/75">
                    Sözleşmeler merkezi sunucu üzerinden canlı yükleniyor...
                  </div>
                ) : dinamikSozlesmeler.length === 0 ? (
                  <div className="py-2.5 px-3 rounded-xl bg-[#1A0821] border border-[#3E1646] text-[11px] text-purple-200/80">
                    {sozlesmeHatasi ||
                      'Şu anda kurye başvurusu için tanımlı aktif sözleşme bulunmuyor.'}
                  </div>
                ) : (
                  <div className="divide-y divide-[#3E1646]/80">
                    {dinamikSozlesmeler.map((sozlesme, index) => {
                      const okundu = Boolean(okunanSozlesmeler[sozlesme.tur]);
                      const onayli = Boolean(onaylananSozlesmeler[sozlesme.tur]);
                      return (
                        <div
                          key={sozlesme.tur}
                          className={index === 0 ? 'pb-3' : 'py-3 last:pb-0'}
                        >
                          <div className="flex items-start gap-2.5">
                            <input
                              id={`sozlesme_onay_${sozlesme.tur}`}
                              type="checkbox"
                              checked={onayli}
                              onChange={(e) => {
                                if (!okundu) {
                                  sozlesmeMetniniAc(sozlesme.tur);
                                  return;
                                }
                                setOnaylananSozlesmeler((onceki) => ({
                                  ...onceki,
                                  [sozlesme.tur]: e.target.checked
                                }));
                              }}
                              className="accent-amber-500 w-4 h-4 mt-0.5 rounded shrink-0 cursor-pointer"
                            />
                            <div className="flex-1 min-w-0 leading-relaxed">
                              <div className="text-xs text-purple-100">
                                <button
                                  type="button"
                                  onClick={() => sozlesmeMetniniAc(sozlesme.tur)}
                                  className="underline text-amber-300 hover:text-amber-200 font-bold text-left cursor-pointer"
                                >
                                  {sozlesme.kisaBaslik || sozlesme.baslik}
                                </button>{' '}
                                <span>metnini okudum, şartları kabul ediyorum.</span>{' '}
                                {sozlesme.zorunluMu !== false ? (
                                  <span className="text-amber-400 font-black">*</span>
                                ) : (
                                  <span className="text-purple-300/75 text-[10px]">(İsteğe Bağlı)</span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => sozlesmeMetniniAc(sozlesme.tur)}
                                className={`mt-1 inline-flex items-center gap-1 text-[11px] font-bold cursor-pointer transition-colors ${
                                  okundu
                                    ? 'text-emerald-300 hover:text-emerald-200'
                                    : 'text-amber-400 hover:text-amber-300'
                                }`}
                              >
                                <span>
                                  {okundu ? 'Okundu • Tekrar okumak için tıklayın →' : 'Okumak için tıklayın →'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {!sozlesmelerYukleniyor && zorunluSozlesmeler.length > 0 && !tumZorunluOnayliMi && (
                <p className="text-center text-[11px] font-bold text-amber-300/95">
                  Başvuru butonunun aktif olması için zorunlu sözleşmeleri ({zorunluSozlesmeler.length} adet) okuyup onaylayınız.
                </p>
              )}

              <button
                type="submit"
                disabled={yukleniyor || sozlesmelerYukleniyor || !tumZorunluOnayliMi || kilitKalanSaniye > 0}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 text-white font-black text-sm shadow-lg shadow-emerald-600/20 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {kilitKalanSaniye > 0
                  ? `Kilitli (${kilitKalanSaniye} sn)`
                  : yukleniyor
                  ? 'Başvuru ve Zaman Damgası Oluşturuluyor...'
                  : 'Kurye Başvurusunu Tamamla & Damgala'}
              </button>
            </form>
          )}

          {/* ŞİFREMİ UNUTTUM / ŞİFRE SIFIRLAMA (Yalnızca linkten açılır) */}
          {aktifSekme === 'sifre_sifirla' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#3E1646] pb-3">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-amber-300" />
                  <h2 className="text-sm font-extrabold text-white">Kurye Şifre Sıfırlama</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBulunanGuvenlikSorusu('');
                    sekmeDegistir('giris');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-purple-200 hover:text-amber-300 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Girişe Dön</span>
                </button>
              </div>

              {!bulunanGuvenlikSorusu ? (
                <form onSubmit={handleGuvenlikSorusuSorgula} className="space-y-3.5">
                  {/* Görünmez Bot Tuzağı (Honeypot) */}
                  <div
                    aria-hidden="true"
                    className="fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none"
                  >
                    <label htmlFor="kurye_sifirla1_bot_tuzagi">Web Adresi</label>
                    <input
                      id="kurye_sifirla1_bot_tuzagi"
                      name="kurumsal_sifirla_dogrulama"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={botTuzagi}
                      onChange={(e) => setBotTuzagi(e.target.value)}
                    />
                  </div>
                  <p className="text-xs text-purple-200/80 leading-relaxed">
                    Kurye hesabınıza kayıtlı cep telefonu numaranızı girerek güvenlik sorunuzu doğrulayın.
                    (1 dakikada en fazla 5 hatalı deneme sonrası 60 saniye güvenlik kilidi uygulanır.)
                  </p>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-xs font-bold text-purple-200">Kayıtlı Cep Telefonu</label>
                      {sifirlaTelDurumu.operator && (
                        <span className={`text-[11px] font-bold ${sifirlaTelDurumu.operator.renk}`}>
                          {sifirlaTelDurumu.operator.ad}
                        </span>
                      )}
                    </div>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-amber-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        required
                        value={sifirlaTelefon}
                        onChange={(e) => setSifirlaTelefon(telefonMaskele(e.target.value))}
                        placeholder="05XX XXX XX XX"
                        className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-purple-300/40 focus:outline-none"
                      />
                    </div>
                    {sifirlaTelDurumu.hata && (
                      <p className="text-[11px] font-semibold text-rose-300">{sifirlaTelDurumu.hata}</p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={islemde || kilitKalanSaniye > 0}
                    className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-[#180A1F] font-black text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                  >
                    {kilitKalanSaniye > 0
                      ? `Kilitli (${kilitKalanSaniye} sn)`
                      : islemde
                      ? 'Sorgulanıyor...'
                      : 'Güvenlik Sorusunu Getir'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSifreSifirlaSubmit} className="space-y-3.5">
                  {/* Görünmez Bot Tuzağı (Honeypot) */}
                  <div
                    aria-hidden="true"
                    className="fixed -left-[9999px] top-0 w-px h-px overflow-hidden opacity-0 pointer-events-none"
                  >
                    <label htmlFor="kurye_sifirla2_bot_tuzagi">Web Adresi</label>
                    <input
                      id="kurye_sifirla2_bot_tuzagi"
                      name="kurumsal_sifirla_onay_dogrulama"
                      type="text"
                      tabIndex={-1}
                      autoComplete="off"
                      value={botTuzagi}
                      onChange={(e) => setBotTuzagi(e.target.value)}
                    />
                  </div>
                  <div className="p-3 rounded-xl bg-[#110415] border border-amber-500/30 space-y-1">
                    <span className="text-[11px] font-bold text-amber-300">Güvenlik Sorunuz:</span>
                    <p className="text-xs text-white font-semibold">{bulunanGuvenlikSorusu}</p>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-xs font-bold text-purple-200">Güvenlik Cevabı</label>
                    <input
                      type="text"
                      required
                      value={sifirlaCevap}
                      onChange={(e) => setSifirlaCevap(e.target.value)}
                      placeholder="Cevabınızı giriniz"
                      className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-purple-200">Yeni Şifre</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={yeniSifre}
                        onChange={(e) => setYeniSifre(e.target.value)}
                        placeholder="En az 6 karakter"
                        className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-xs font-bold text-purple-200">Yeni Şifre Tekrar</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={yeniSifreTekrar}
                        onChange={(e) => setYeniSifreTekrar(e.target.value)}
                        placeholder="Şifreyi tekrarlayın"
                        className="w-full bg-[#110415] border border-[#4B1D55] focus:border-amber-400 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBulunanGuvenlikSorusu('');
                        setHataMesaji('');
                      }}
                      className="py-2.5 px-4 rounded-xl bg-[#260E2A] hover:bg-[#321238] border border-[#4B1D55] text-purple-100 text-xs font-bold cursor-pointer"
                    >
                      Geri
                    </button>
                    <button
                      type="submit"
                      disabled={islemde || kilitKalanSaniye > 0}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 text-white font-black text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {kilitKalanSaniye > 0
                        ? `Kilitli (${kilitKalanSaniye} sn)`
                        : islemde
                        ? 'Güncelleniyor...'
                        : 'Şifremi Güncelle'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Sözleşme Metni Okuma Modalı */}
      {okunanSozlesme && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md">
          <div className="w-full max-w-xl bg-[#180A1F] border-2 border-[#4B1D55] rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-5 py-4 bg-[#260B2E] border-b border-purple-800/60 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-amber-400 shrink-0" />
                <h2 className="font-sans font-bold text-sm text-white truncate">
                  {okunanSozlesme.baslik}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setOkunanSozlesmeTuru(null)}
                className="p-1.5 rounded-full bg-white/10 hover:bg-white/20 text-purple-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              ref={sozlesmeKaydirmaRef}
              onScroll={handleSozlesmeKaydirma}
              className="p-5 overflow-y-auto flex-1 select-text"
            >
              <div className="text-[11px] text-purple-300 font-mono mb-2">
                Sürüm: v{okunanSozlesme.versiyon} • Güncelleme: {okunanSozlesme.guncellenmeTarihi}
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs text-purple-100 leading-relaxed bg-[#110415] p-4 rounded-2xl border border-[#3E1646]">
                {okunanSozlesme.icerik}
              </pre>
            </div>

            <div className="px-5 py-3.5 bg-[#120616] border-t border-[#3E1646] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[11px] font-semibold">
                {!sozlesmeSonunaGelindi ? (
                  <span className="text-amber-400 flex items-center gap-1.5 animate-pulse">
                    <span>↓</span> Onaylamak için metni sonuna kadar kaydırınız
                  </span>
                ) : (
                  <span className="text-emerald-400 flex items-center gap-1.5">
                    <span>✓</span> Metin sonuna kadar incelendi
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOkunanSozlesmeTuru(null)}
                  className="py-2 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-purple-100 cursor-pointer transition-colors"
                >
                  Kapat
                </button>
                <button
                  type="button"
                  disabled={!sozlesmeSonunaGelindi}
                  onClick={okunanSozlesmeyiOnayla}
                  className={`py-2 px-4 rounded-xl text-xs font-black transition-all ${
                    sozlesmeSonunaGelindi
                      ? 'bg-amber-500 hover:bg-amber-400 text-[#180A1F] shadow-lg shadow-amber-500/20 cursor-pointer'
                      : 'bg-amber-500/30 text-[#180A1F]/50 cursor-not-allowed opacity-50'
                  }`}
                >
                  Okudum ve Onayla
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
