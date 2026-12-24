import React, { useEffect, useState } from 'react';
import {
  Wallet,
  CreditCard,
  Building,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  Coins,
  ShieldCheck,
  Send,
  Bike,
  Award
} from 'lucide-react';
import { useCanliHakedisTalepleri } from '@/src/MalzemeCekmeceleri/useCanliHakedisTalepleri';
import { useKuryeAyarlari } from '@/src/MalzemeCekmeceleri/useKuryeAyarlari';
import {
  hakedisHareketiOdemeCikisiMi,
  useKuryeHakedisHareketleri
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/useKuryeHakedisHareketleri';
import {
  epostaGecerliMi,
  epostaNormalizeEt,
  kuryeKimligiEslesiyorMu
} from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';
import { teslimatKuryePayiniGetir } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/TeslimatHakedisHesaplayici';
import {
  MARIADB_BAGLANTI_OLAYI,
  mariaDbBelgeKaydet,
  sonMariaDbBaglantiHatasiGetir
} from '@/src/veritabani/MariaDbIstemcisi';

function turkIbanNormalizeEt(ham: string): string {
  return String(ham || '')
    .replace(/\s+/g, '')
    .toUpperCase();
}

function turkIbanGecerliMi(ham: string): boolean {
  const temiz = turkIbanNormalizeEt(ham);
  if (!/^TR\d{24}$/.test(temiz)) return false;

  const yenidenDizilmis = temiz.slice(4) + temiz.slice(0, 4);
  let mod = 0;
  for (let i = 0; i < yenidenDizilmis.length; i++) {
    const kod = yenidenDizilmis.charCodeAt(i);
    if (kod >= 65 && kod <= 90) {
      const harfDegeri = kod - 55;
      mod = (mod * 10 + Math.floor(harfDegeri / 10)) % 97;
      mod = (mod * 10 + (harfDegeri % 10)) % 97;
    } else {
      mod = (mod * 10 + Number(yenidenDizilmis[i])) % 97;
    }
  }
  return mod === 1;
}

function turkIbanFormatla(ham: string): string {
  const temiz = turkIbanNormalizeEt(ham).slice(0, 26);
  return temiz.replace(/(.{4})/g, '$1 ').trim();
}

interface KuryeCuzdanSekmesiProps {
  kuryeId?: string;
  kuryeAdi?: string;
  aktifKullanici?: any;
  teslimEdilenler?: any[];
  onKullaniciGuncelle?: (guncel: Record<string, any>) => void;
}

export const KuryeCuzdanSekmesi: React.FC<KuryeCuzdanSekmesiProps> = ({
  kuryeId = 'kurye-1',
  kuryeAdi = 'Kurye',
  aktifKullanici,
  teslimEdilenler = [],
  onKullaniciGuncelle
}) => {
  const { talepler, yeniTalepOlustur } = useCanliHakedisTalepleri(kuryeId);
  const { ayarlar: kuryeAyarlari } = useKuryeAyarlari();
  const { kuryeHareketleri, canliKullaniciVerisi } = useKuryeHakedisHareketleri(kuryeId);

  const guncelKullanici = canliKullaniciVerisi || aktifKullanici;

  // IBAN Bilgileri (Kuryenin kendi profili veya boş)
  const [hesapSahibi, setHesapSahibi] = useState(guncelKullanici?.hesap_sahibi || guncelKullanici?.ad_soyad || kuryeAdi || '');
  const [bankaAdi, setBankaAdi] = useState(guncelKullanici?.banka_adi || 'Ziraat Bankası');
  const [bankaSubesi, setBankaSubesi] = useState(guncelKullanici?.banka_subesi || '');
  const [iban, setIban] = useState(guncelKullanici?.iban || '');
  const [eposta, setEposta] = useState(guncelKullanici?.eposta || '');
  const [ibanDuzenlemeModu, setIbanDuzenlemeModu] = useState(
    !guncelKullanici?.iban || !epostaGecerliMi(String(guncelKullanici?.eposta || ''))
  );
  const [ibanKaydediliyor, setIbanKaydediliyor] = useState(false);
  const [ibanHataMesaji, setIbanHataMesaji] = useState('');

  // Çekim Talebi Formu
  const [cekimTutari, setCekimTutari] = useState<number | ''>('');
  const [talepGonderiliyor, setTalepGonderiliyor] = useState(false);
  const [islemBasarili, setIslemBasarili] = useState(false);
  const [hataMesaji, setHataMesaji] = useState('');
  const [sunucuHatasi, setSunucuHatasi] = useState<string>(() => sonMariaDbBaglantiHatasiGetir());

  useEffect(() => {
    const dinle = (olay: Event) => {
      const detay = (olay as CustomEvent<{ bagliMi?: boolean; hataMesaji?: string }>).detail;
      setSunucuHatasi(detay?.bagliMi ? '' : detay?.hataMesaji || 'Sunucuya ulaşılamıyor.');
    };
    window.addEventListener(MARIADB_BAGLANTI_OLAYI, dinle);
    return () => window.removeEventListener(MARIADB_BAGLANTI_OLAYI, dinle);
  }, []);

  useEffect(() => {
    if (ibanDuzenlemeModu || !canliKullaniciVerisi) return;
    if (canliKullaniciVerisi.hesap_sahibi) setHesapSahibi(String(canliKullaniciVerisi.hesap_sahibi));
    if (canliKullaniciVerisi.banka_adi) setBankaAdi(String(canliKullaniciVerisi.banka_adi));
    if (canliKullaniciVerisi.banka_subesi !== undefined) {
      setBankaSubesi(String(canliKullaniciVerisi.banka_subesi || ''));
    }
    if (canliKullaniciVerisi.iban) {
      setIban(String(canliKullaniciVerisi.iban));
    }
    if (canliKullaniciVerisi.eposta) {
      setEposta(String(canliKullaniciVerisi.eposta));
    }
  }, [canliKullaniciVerisi, ibanDuzenlemeModu]);

  useEffect(() => {
    const disEposta = epostaNormalizeEt(String(aktifKullanici?.eposta || ''));
    if (!epostaGecerliMi(disEposta)) return;
    if (!ibanDuzenlemeModu || !epostaNormalizeEt(eposta)) {
      setEposta(disEposta);
    }
  }, [aktifKullanici?.eposta, ibanDuzenlemeModu]);

  const tabanKuryeUcreti = Number(kuryeAyarlari?.taban_ucret) || 35;
  const minCekimTutari = Math.max(1, Number(kuryeAyarlari?.min_cekim_tutari) || 300);

  const kazancHareketleri = React.useMemo(
    () => kuryeHareketleri.filter((h) => !hakedisHareketiOdemeCikisiMi(h)),
    [kuryeHareketleri]
  );

  const odemeCikisiHareketleri = React.useMemo(
    () =>
      kuryeHareketleri.filter((h) => {
        if (!hakedisHareketiOdemeCikisiMi(h)) return false;
        const durum = String(h.durum || '').toLowerCase();
        return durum !== 'iptal' && durum !== 'iptal_edildi' && durum !== 'reddedildi';
      }),
    [kuryeHareketleri]
  );

  const { teslimatKazanciToplami, tamamlananTeslimatSayisi } = React.useMemo(() => {
    const hareketMap = new Map<string, number>();
    for (const h of kazancHareketleri) {
      const pay = Math.max(0, Number(h.kurye_payi ?? h.kurye_ucreti ?? h.tutar ?? 0) || 0);
      const sipId = String(h.siparis_id || '');
      const sipKod = String(h.siparis_kodu || '');
      if (sipId) hareketMap.set(sipId, pay);
      if (sipKod) hareketMap.set(sipKod, pay);
    }

    const islenenKodlar = new Set<string>();
    let toplam = 0;

    for (const teslimat of teslimEdilenler || []) {
      const id = String(teslimat?.id || '');
      const kod = String(teslimat?.siparis_kodu || teslimat?.siparisKodu || id);
      if (!kod) continue;
      islenenKodlar.add(kod);
      if (id) islenenKodlar.add(id);

      const hareketPayi = hareketMap.get(kod) ?? (id ? hareketMap.get(id) : undefined);
      const pay =
        hareketPayi !== undefined
          ? hareketPayi
          : teslimatKuryePayiniGetir(teslimat, tabanKuryeUcreti);
      toplam += pay;
    }

    let ekstraAdet = 0;
    for (const h of kazancHareketleri) {
      const sipId = String(h.siparis_id || '');
      const sipKod = String(h.siparis_kodu || sipId);
      if (sipKod && islenenKodlar.has(sipKod)) continue;
      if (sipId && islenenKodlar.has(sipId)) continue;
      if (sipKod) islenenKodlar.add(sipKod);
      if (sipId) islenenKodlar.add(sipId);
      ekstraAdet += 1;
      toplam += Math.max(0, Number(h.kurye_payi ?? h.kurye_ucreti ?? h.tutar ?? 0) || 0);
    }

    const hesaplananAdet = (teslimEdilenler?.length || 0) + ekstraAdet;
    const kullaniciAdet = Number(
      guncelKullanici?.tamamlanan_siparis || guncelKullanici?.toplam_teslimat || 0
    );
    const sonAdet = Math.max(hesaplananAdet, kullaniciAdet);
    const sonToplam =
      hesaplananAdet > 0
        ? Math.round(toplam * 100) / 100
        : Math.round(kullaniciAdet * tabanKuryeUcreti * 100) / 100;

    return {
      teslimatKazanciToplami: sonToplam,
      tamamlananTeslimatSayisi: sonAdet
    };
  }, [teslimEdilenler, kazancHareketleri, tabanKuryeUcreti, guncelKullanici]);

  // Canlı Kurye Çekim Talepleri
  const kuryeTalepleri = talepler.filter((t) => {
    const hedefId = t.kurye_id || (t as any).alici_id;
    if (hedefId) {
      return kuryeKimligiEslesiyorMu(hedefId, kuryeId, guncelKullanici?.telefon);
    }
    return t.rol_tipi === 'kurye' && t.kurye_adi === kuryeAdi;
  });

  const talepBazliOdenen = Math.round(
    kuryeTalepleri
      .filter((t) => t.durum === 'odendi')
      .reduce((acc, t) => acc + (Number(t.tutar) || 0), 0) * 100
  ) / 100;

  const odendiTalepIdSeti = new Set(
    kuryeTalepleri.filter((t) => t.durum === 'odendi').map((t) => String(t.id))
  );

  const hareketBazliOdemeToplami = Math.round(
    odemeCikisiHareketleri.reduce(
      (acc, h) => acc + Math.abs(Number(h.tutar ?? h.net_tutar ?? h.odenen_tutar ?? 0) || 0),
      0
    ) * 100
  ) / 100;

  const bagimsizOdemeCikisiToplami = Math.round(
    odemeCikisiHareketleri
      .filter((h) => h.talep_id && !odendiTalepIdSeti.has(String(h.talep_id)))
      .reduce(
        (acc, h) => acc + Math.abs(Number(h.tutar ?? h.net_tutar ?? h.odenen_tutar ?? 0) || 0),
        0
      ) * 100
  ) / 100;

  const odenenToplam = odemeCikisiHareketleri.some((h) => Boolean(h.talep_id))
    ? Math.max(talepBazliOdenen + bagimsizOdemeCikisiToplami, hareketBazliOdemeToplami)
    : Math.max(talepBazliOdenen, hareketBazliOdemeToplami);

  const bekleyenToplam = Math.round(
    kuryeTalepleri
      .filter((t) => t.durum === 'beklemede')
      .reduce((acc, t) => acc + (Number(t.tutar) || 0), 0) * 100
  ) / 100;

  const hamBakiye = guncelKullanici?.bakiye;
  const canliBakiyeTanimliMi =
    hamBakiye !== undefined &&
    hamBakiye !== null &&
    hamBakiye !== '' &&
    Number.isFinite(Number(hamBakiye));
  const canliBakiye = canliBakiyeTanimliMi
    ? Math.max(0, Math.round(Number(hamBakiye) * 100) / 100)
    : 0;

  const hareketBazliKalan = Math.max(
    0,
    Math.round((teslimatKazanciToplami - odenenToplam) * 100) / 100
  );

  // Ödeme sonrası güncellenen kullanicilar.bakiye ile hakedis_hareketleri (odeme_cikisi) uyumlu okunur
  const odemeOncesiNetBakiye =
    odenenToplam > 0
      ? canliBakiyeTanimliMi
        ? Math.min(canliBakiye, hareketBazliKalan)
        : hareketBazliKalan
      : canliBakiyeTanimliMi && canliBakiye > 0 && canliBakiye < hareketBazliKalan
      ? canliBakiye
      : Math.max(canliBakiye, hareketBazliKalan);

  const toplamHakEdilen = Math.max(
    teslimatKazanciToplami,
    Math.round((canliBakiye + odenenToplam) * 100) / 100
  );

  // Çekilebilir net bakiye (Yeni kuryede teslimatı yoksa kesinlikle 0 TL)
  const cekilebilirNetBakiye = Math.max(
    0,
    Math.round((odemeOncesiNetBakiye - bekleyenToplam) * 100) / 100
  );
  const altLimitAsildiMi = cekilebilirNetBakiye >= minCekimTutari;
  const siniraKalan = Math.max(
    0,
    Math.round((minCekimTutari - cekilebilirNetBakiye) * 100) / 100
  );

  const ibanKaydet = async () => {
    setIbanHataMesaji('');
    const temizSahip = hesapSahibi.trim();
    const temizBanka = bankaAdi.trim();
    const temizIban = turkIbanNormalizeEt(iban);
    const temizEposta = epostaNormalizeEt(eposta);

    if (temizSahip.length < 3) {
      setIbanHataMesaji('Lütfen geçerli bir hesap sahibi ad soyad bilgisi giriniz.');
      return;
    }
    if (!epostaGecerliMi(temizEposta)) {
      setIbanHataMesaji('Lütfen geçerli bir e-posta adresi giriniz.');
      return;
    }
    if (temizBanka.length < 2) {
      setIbanHataMesaji('Lütfen banka adını giriniz.');
      return;
    }
    if (!turkIbanGecerliMi(temizIban)) {
      setIbanHataMesaji('Lütfen TR ile başlayan geçerli 26 haneli bir Türk IBAN numarası giriniz.');
      return;
    }

    const formatliIban = turkIbanFormatla(temizIban);
    setIban(formatliIban);
    setEposta(temizEposta);

    if (!kuryeId) {
      setIbanDuzenlemeModu(false);
      return;
    }

    setIbanKaydediliyor(true);
    try {
      const kaydedildi = await mariaDbBelgeKaydet('kullanicilar', kuryeId, {
        iban: formatliIban,
        eposta: temizEposta,
        banka_adi: temizBanka,
        banka_subesi: bankaSubesi.trim(),
        hesap_sahibi: temizSahip
      });
      if (!kaydedildi) {
        setIbanHataMesaji('Hesap ve IBAN bilgileri sunucuya kaydedilemedi. Lütfen bağlantınızı kontrol edip tekrar deneyiniz.');
        return;
      }
      await mariaDbBelgeKaydet('kuryeler', kuryeId, { eposta: temizEposta }, true).catch(() => false);
      onKullaniciGuncelle?.({
        iban: formatliIban,
        eposta: temizEposta,
        banka_adi: temizBanka,
        banka_subesi: bankaSubesi.trim(),
        hesap_sahibi: temizSahip
      });
      setIbanDuzenlemeModu(false);
    } catch (err) {
      console.warn('IBAN kaydetme hatası:', err);
      setIbanHataMesaji('IBAN kaydedilirken beklenmeyen bir bağlantı hatası oluştu.');
    } finally {
      setIbanKaydediliyor(false);
    }
  };

  const talepGonder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (talepGonderiliyor) return;
    setHataMesaji('');
    setIslemBasarili(false);

    if (!cekimTutari || Number(cekimTutari) <= 0) {
      setHataMesaji('Lütfen geçerli bir çekim tutarı yazınız.');
      return;
    }
    if (Number(cekimTutari) < minCekimTutari) {
      setHataMesaji(`Minimum kurye prim çekim tutarı ${minCekimTutari.toLocaleString('tr-TR')} ₺'dir.`);
      return;
    }
    if (Number(cekimTutari) > cekilebilirNetBakiye) {
      setHataMesaji(`Çekilebilir bakiyenizden (${cekilebilirNetBakiye} ₺) fazla tutar talep edemezsiniz.`);
      return;
    }
    const temizEposta = epostaNormalizeEt(eposta || guncelKullanici?.eposta || '');
    if (!epostaGecerliMi(temizEposta)) {
      setHataMesaji('Çekim talebi öncesi geçerli bir e-posta adresi kaydetmelisiniz.');
      setIbanDuzenlemeModu(true);
      return;
    }
    if (!turkIbanGecerliMi(iban) || hesapSahibi.trim().length < 3 || bankaAdi.trim().length < 2) {
      setHataMesaji('Çekim talebi öncesi geçerli bir TR IBAN, Banka Adı ve Hesap Sahibi kaydetmelisiniz.');
      setIbanDuzenlemeModu(true);
      return;
    }

    setTalepGonderiliyor(true);
    try {
      const yeniTalepId = `hak-kurye-${Date.now()}`;
      const basarili = await yeniTalepOlustur({
        id: yeniTalepId,
        rol_tipi: 'kurye',
        alici_id: kuryeId,
        kurye_id: kuryeId,
        kurye_adi: kuryeAdi,
        kurye_telefon: aktifKullanici?.telefon || '',
        eposta: temizEposta,
        kurye_eposta: temizEposta,
        mutfak_id: '',
        mutfak_adi: kuryeAdi,
        tutar: Number(cekimTutari),
        iban: turkIbanFormatla(iban),
        hesap_sahibi: hesapSahibi.trim(),
        banka_adi: bankaAdi.trim(),
        ...(bankaSubesi.trim() ? { banka_subesi: bankaSubesi.trim() } : {}),
        talep_tarihi: new Date().toLocaleString('tr-TR'),
        durum: 'beklemede'
      } as any);

      if (!basarili) {
        setHataMesaji('Çekim talebi sunucuya iletilemedi. İnternet bağlantınızı kontrol edip tekrar deneyiniz.');
        return;
      }

      setCekimTutari('');
      setIslemBasarili(true);
      setTimeout(() => setIslemBasarili(false), 4000);
    } catch (err) {
      console.warn('Çekim talebi gönderme hatası:', err);
      setHataMesaji('Çekim talebi oluşturulurken bir hata meydana geldi.');
    } finally {
      setTalepGonderiliyor(false);
    }
  };

  return (
    <div className="space-y-6 font-sans text-white">
      {sunucuHatasi && (
        <div className="p-3 rounded-2xl bg-rose-950/80 border border-rose-500/60 text-rose-200 text-xs flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          <span>Hakediş sunucusu ile bağlantı kurulamadı ({sunucuHatasi}). Gösterilen tutarlar güncel olmayabilir.</span>
        </div>
      )}
      
      {/* 4 Ana Finansal Gösterge Kartı */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Çekilebilir Bakiye */}
        <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-[#180A1F] to-[#120614] border border-emerald-500/40 relative overflow-hidden">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-emerald-200">Çekilebilir Kurye Bakiyesi</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-emerald-400 mt-2 font-mono">
            {cekilebilirNetBakiye.toLocaleString('tr-TR')} ₺
          </div>
          <p className="text-[10px] text-emerald-200/75 mt-1 flex items-center gap-1">
            <ShieldCheck className="w-3 h-3 text-emerald-400" />
            <span>Banka hesabına aktarılmaya hazır</span>
          </p>
        </div>

        {/* Bugün Teslim Edilen & Kazanç */}
        <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-purple-200">Teslimat Kazancı</span>
            <div className="w-8 h-8 rounded-xl bg-purple-900/40 text-purple-300 flex items-center justify-center">
              <Bike className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-white mt-2 font-mono">
            {teslimatKazanciToplami.toLocaleString('tr-TR')} ₺
          </div>
          <p className="text-[10px] text-purple-200/70 mt-1">
            {tamamlananTeslimatSayisi} Paket Teslim Edildi (Taban: {tabanKuryeUcreti.toLocaleString('tr-TR')} ₺ • Teslimat Ücreti Bazlı)
          </p>
        </div>

        {/* Toplam Kazanılan Prim */}
        <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-amber-300">Toplam Kazanılan Prim</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
              <Award className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-400 mt-2 font-mono">
            {toplamHakEdilen.toLocaleString('tr-TR')} ₺
          </div>
          <p className="text-[10px] text-purple-200/70 mt-1">{tamamlananTeslimatSayisi} Paket teslimatı yapıldı</p>
        </div>

        {/* Bugüne Kadar Ödenen */}
        <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-purple-300">Hesabıma Yatan Toplam</span>
            <div className="w-8 h-8 rounded-xl bg-purple-900/40 text-purple-300 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-purple-100 mt-2 font-mono">
            {odenenToplam.toLocaleString('tr-TR')} ₺
          </div>
          <p className="text-[10px] text-purple-200/70 mt-1">
            Bekleyen: <strong className="text-amber-300 font-mono">{bekleyenToplam.toLocaleString('tr-TR')} ₺</strong>
          </p>
        </div>
      </div>

      {/* Sol = IBAN & Çekim Formu, Sağ = Çekim Geçmişi */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        
        {/* Sol Kolon (5 Kolon) */}
        <div className="lg:col-span-5 space-y-4">
          
          {/* Kayıtlı Banka & IBAN Kartı */}
          <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-emerald-400" />
                <h4 className="font-sans text-xs font-bold text-white">Kayıtlı Banka & IBAN Bilgim</h4>
              </div>
              <button
                type="button"
                disabled={ibanKaydediliyor}
                onClick={() => {
                  if (ibanDuzenlemeModu) {
                    ibanKaydet();
                  } else {
                    setIbanHataMesaji('');
                    setIbanDuzenlemeModu(true);
                  }
                }}
                className="text-[11px] text-amber-400 hover:underline font-bold cursor-pointer disabled:opacity-50"
              >
                {ibanKaydediliyor ? 'Kaydediliyor...' : ibanDuzenlemeModu ? 'Kaydet' : 'Değiştir'}
              </button>
            </div>

            {ibanHataMesaji && (
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{ibanHataMesaji}</span>
              </div>
            )}

            {ibanDuzenlemeModu ? (
              <div className="space-y-2.5 pt-1 text-xs">
                <div>
                  <label className="text-purple-200/75 block text-[10px] mb-1">Hesap Sahibi (Ad Soyad)</label>
                  <input
                    type="text"
                    value={hesapSahibi}
                    onChange={(e) => {
                      setHesapSahibi(e.target.value);
                      setIbanHataMesaji('');
                    }}
                    className="w-full bg-[#120614] border border-purple-900 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="text-purple-200/75 block text-[10px] mb-1">E-posta Adresi (Zorunlu)</label>
                  <input
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    required
                    value={eposta}
                    onChange={(e) => {
                      setEposta(e.target.value);
                      setIbanHataMesaji('');
                    }}
                    placeholder="ornek@eposta.com"
                    className="w-full bg-[#120614] border border-purple-900 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-400"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-purple-200/75 block text-[10px] mb-1">Banka Adı</label>
                    <input
                      type="text"
                      value={bankaAdi}
                      onChange={(e) => {
                        setBankaAdi(e.target.value);
                        setIbanHataMesaji('');
                      }}
                      placeholder="Örn: İş Bankası"
                      className="w-full bg-[#120614] border border-purple-900 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                  <div>
                    <label className="text-purple-200/75 block text-[10px] mb-1">Şube</label>
                    <input
                      type="text"
                      value={bankaSubesi}
                      onChange={(e) => setBankaSubesi(e.target.value)}
                      placeholder="Örn: Afyon Anıt Şubesi"
                      className="w-full bg-[#120614] border border-purple-900 rounded-xl px-3 py-2 text-white outline-none focus:border-emerald-400"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-purple-200/75 block text-[10px] mb-1">IBAN Numarası (TR + 24 Hane)</label>
                  <input
                    type="text"
                    maxLength={32}
                    value={iban}
                    onChange={(e) => {
                      setIban(turkIbanFormatla(e.target.value));
                      setIbanHataMesaji('');
                    }}
                    placeholder="TR00 0000 0000 0000 0000 0000 00"
                    className="w-full bg-[#120614] border border-purple-900 rounded-xl px-3 py-2 font-mono text-emerald-300 font-bold uppercase outline-none focus:border-emerald-400"
                  />
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#140616] border border-purple-900/50 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-purple-200/75">Hesap Sahibi:</span>
                  <span className="font-bold text-white">{hesapSahibi}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-purple-200/75">E-posta:</span>
                  <span className="font-semibold text-purple-200">{eposta || 'Belirtilmedi'}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-purple-200/75">Banka / Şube:</span>
                  <span className="font-semibold text-purple-200">
                    {bankaAdi}{bankaSubesi.trim() ? ` • ${bankaSubesi.trim()}` : ''}
                  </span>
                </div>
                <div className="pt-1.5 border-t border-purple-900/40 flex items-center justify-between text-xs">
                  <span className="text-purple-200/75">IBAN:</span>
                  <span className="font-mono text-emerald-400 font-bold tracking-wider">{iban || 'Belirtilmedi'}</span>
                </div>
              </div>
            )}
          </div>

          {/* Çekim Talebi Gönderme Formu */}
          <form
            onSubmit={talepGonder}
            className={`p-4 rounded-2xl bg-[#1D0A20] border space-y-3 transition-colors ${
              altLimitAsildiMi ? 'border-emerald-500/50' : 'border-rose-500/35'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div
                  className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    altLimitAsildiMi
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-rose-500/20 text-rose-400'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </div>
                <h4 className="font-sans text-xs font-bold text-white truncate">
                  Primimi Banka Hesabıma Çek
                </h4>
              </div>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold border shrink-0 transition-colors ${
                  altLimitAsildiMi
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/40'
                }`}
              >
                Alt Sınır: {minCekimTutari.toLocaleString('tr-TR')} ₺
              </span>
            </div>

            <div
              className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 text-[11px] transition-colors ${
                altLimitAsildiMi
                  ? 'bg-emerald-950/35 border-emerald-500/40'
                  : 'bg-rose-950/35 border-rose-500/35'
              }`}
            >
              <span className="text-purple-200/85">
                Güncel Çekim Alt Sınırı:{' '}
                <strong className="text-white font-mono">
                  {minCekimTutari.toLocaleString('tr-TR')} ₺
                </strong>
              </span>
              {altLimitAsildiMi ? (
                <span className="font-extrabold text-emerald-300 shrink-0">
                  Çekime Hazır ✓
                </span>
              ) : (
                <span className="font-extrabold text-rose-300 font-mono shrink-0">
                  Sınıra kalan: {siniraKalan.toLocaleString('tr-TR')} ₺
                </span>
              )}
            </div>

            {islemBasarili && (
              <div className="p-2.5 rounded-xl bg-emerald-950/80 border border-emerald-500 text-emerald-200 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Kurye çekim talebiniz muhasebeye iletildi. Gün içinde hesabınıza aktarılacaktır.</span>
              </div>
            )}

            {hataMesaji && (
              <div className="p-2.5 rounded-xl bg-rose-950/80 border border-rose-500 text-rose-200 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{hataMesaji}</span>
              </div>
            )}

            <div>
              <div className="flex justify-between items-center mb-1">
                <label className="text-[11px] text-purple-100 font-semibold">Çekilecek Tutar (₺)</label>
                <button
                  type="button"
                  onClick={() => setCekimTutari(cekilebilirNetBakiye)}
                  className={`text-[10px] font-bold hover:underline cursor-pointer ${
                    altLimitAsildiMi ? 'text-emerald-400' : 'text-rose-300'
                  }`}
                >
                  Tüm Bakiyeyi Çek ({cekilebilirNetBakiye.toLocaleString('tr-TR')} ₺)
                </button>
              </div>
              <div className="relative">
                <input
                  type="number"
                  min={minCekimTutari}
                  max={cekilebilirNetBakiye}
                  value={cekimTutari}
                  onChange={(e) => {
                    setCekimTutari(e.target.value ? Number(e.target.value) : '');
                    setHataMesaji('');
                  }}
                  placeholder={`Min. ${minCekimTutari.toLocaleString('tr-TR')} ₺`}
                  className={`w-full bg-[#120614] border rounded-xl px-3 py-2.5 text-white font-bold text-sm outline-none pl-8 transition-colors ${
                    altLimitAsildiMi
                      ? 'border-purple-900 focus:border-emerald-400'
                      : 'border-rose-900/70 focus:border-rose-400'
                  }`}
                />
                <span
                  className={`absolute left-3 top-2.5 font-bold ${
                    altLimitAsildiMi ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  ₺
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={talepGonderiliyor || !altLimitAsildiMi}
              className={`w-full py-2.5 rounded-xl font-extrabold text-xs flex items-center justify-center gap-2 transition-all shadow-lg ${
                altLimitAsildiMi
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-[#180A1F] shadow-emerald-500/20 cursor-pointer disabled:opacity-60'
                  : 'bg-rose-950/50 text-rose-200/80 cursor-not-allowed border border-rose-500/35'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {talepGonderiliyor
                  ? 'Talep Gönderiliyor...'
                  : !altLimitAsildiMi
                  ? `Minimum Çekim Tutarı ${minCekimTutari.toLocaleString('tr-TR')} ₺`
                  : 'Kurye Hakediş Çekim Talebi Ver'}
              </span>
            </button>
          </form>
        </div>

        {/* Sağ Kolon: Hakediş & Çekim Geçmişi (7 Kolon) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Bike className="w-4 h-4 text-emerald-400" />
                <h4 className="font-sans text-xs font-bold text-white">Teslimat Hakediş Hareketleri</h4>
              </div>
              <span className="text-[10px] text-purple-200/75">{kuryeHareketleri.length} Hareket</span>
            </div>

            {kuryeHareketleri.length === 0 ? (
              <p className="text-[11px] text-purple-200/70 py-3 text-center">
                Henüz kayıtlı teslimat hakediş hareketi bulunmuyor.
              </p>
            ) : (
              <div className="space-y-2 overflow-y-auto max-h-[210px] pr-1">
                {kuryeHareketleri.map((hareket) => {
                  const odemeCikisiMi = hakedisHareketiOdemeCikisiMi(hareket);
                  const tutarDegeri = odemeCikisiMi
                    ? Math.abs(Number(hareket.tutar ?? hareket.net_tutar ?? hareket.odenen_tutar ?? 0) || 0)
                    : Math.max(0, Number(hareket.kurye_payi ?? hareket.kurye_ucreti ?? hareket.tutar ?? 0) || 0);
                  const urunTutari = Number(hareket.urun_tutari ?? 0);
                  return (
                    <div
                      key={hareket.id}
                      className="p-2.5 rounded-xl bg-[#140616] border border-purple-900/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-white block truncate">
                          {odemeCikisiMi
                            ? 'Banka Ödeme Çıkışı'
                            : `#${hareket.siparis_kodu || hareket.siparis_id || hareket.id}`}
                        </span>
                        <span className="text-[10px] text-purple-200/75 block truncate">
                          {hareket.aciklama || (odemeCikisiMi ? 'Hakediş ödemesi yapıldı' : 'Teslimat kurye payı')}
                          {!odemeCikisiMi && urunTutari > 0 ? ` • Ürün Tutarı: ${urunTutari.toLocaleString('tr-TR')} ₺` : ''}
                        </span>
                      </div>
                      <span
                        className={`font-extrabold font-mono shrink-0 ${
                          odemeCikisiMi ? 'text-rose-400' : 'text-emerald-400'
                        }`}
                      >
                        {odemeCikisiMi ? '-' : '+'}
                        {tutarDegeri.toLocaleString('tr-TR')} ₺
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4 rounded-2xl bg-[#1D0A20] border border-[#3E1646] flex flex-col">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Building className="w-4 h-4 text-purple-300" />
                <h4 className="font-sans text-xs font-bold text-white">Banka Çekim Talepleri</h4>
              </div>
              <span className="text-[10px] text-purple-200/75">{kuryeTalepleri.length} Talep Kayıtlı</span>
            </div>

            {kuryeTalepleri.length === 0 ? (
              <div className="flex flex-col items-center justify-center text-center p-6 text-purple-200/75">
                <Wallet className="w-9 h-9 text-purple-700 mb-2" />
                <p className="font-sans text-xs font-bold text-white">Henüz çekim talebi oluşturmadınız.</p>
                <p className="text-[11px] mt-0.5 text-purple-200/70">Bakiyeniz {minCekimTutari.toLocaleString('tr-TR')} ₺&apos;ye ulaştığında banka hesabınıza çekim yapabilirsiniz.</p>
              </div>
            ) : (
              <div className="space-y-2.5 overflow-y-auto max-h-[260px] pr-1">
                {kuryeTalepleri.map((talep) => (
                  <div
                    key={talep.id}
                    className="p-3 rounded-xl bg-[#140616] border border-purple-900/60 hover:border-purple-700 transition-all flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-white text-sm font-mono">
                          {talep.tutar.toLocaleString('tr-TR')} ₺
                        </span>
                        {talep.durum === 'odendi' && (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[10px] font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Ödendi / Hesaba Geçti</span>
                          </span>
                        )}
                        {talep.durum === 'beklemede' && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Onay Bekliyor</span>
                          </span>
                        )}
                        {talep.durum === 'reddedildi' && (
                          <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-[10px] font-bold flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>Reddedildi</span>
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-purple-200/75 truncate">
                        {talep.banka_adi} • <span className="font-mono text-purple-100">{talep.iban.slice(0, 14)}...</span>
                      </div>

                      {talep.dekont_notu && (
                        <div className="text-[10px] text-emerald-300/90 bg-emerald-950/40 px-2 py-1 rounded-lg border border-emerald-900/40">
                          {talep.dekont_notu}
                        </div>
                      )}
                    </div>

                    <div className="text-right text-[10px] text-purple-200/75 shrink-0">
                      <div>Talep: {talep.talep_tarihi}</div>
                      {talep.odeme_tarihi && (
                        <div className="text-emerald-400 font-semibold mt-0.5">Ödeme: {talep.odeme_tarihi}</div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
};
