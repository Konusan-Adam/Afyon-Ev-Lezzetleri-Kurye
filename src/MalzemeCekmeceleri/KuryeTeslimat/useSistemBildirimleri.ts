import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonDinle,
  mariaDbKoleksiyonGetir,
  mariaDbSorgula,
  MARIADB_DEGISIM_OLAYI
} from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeZiliCal } from './KuryeZilServisi';

export interface SistemBildirimiKaydi {
  id: string;
  baslik: string;
  mesaj: string;
  oncelik?: string;
  hedef_rol?: string;
  hedef_id?: string | null;
  tiklama_eylemi?: string;
  aktif?: number | boolean | string;
  bitis_tarihi?: string | null;
  olusturulma_tarihi?: string;
  okunduMu: boolean;
}

const YEREL_OKUMA_ONBELLEK_ONEKI = 'afyon_kurye_sistem_okumalari_';

function zamanDamgasiMilisaniyeCoz(deger: unknown): number | null {
  if (deger === null || deger === undefined || deger === '') return null;
  if (typeof deger === 'number' && Number.isFinite(deger)) {
    return deger > 1e12 ? deger : deger * 1000;
  }
  const metin = String(deger).trim();
  if (!metin) return null;
  if (/^\d+$/.test(metin)) {
    const sayi = Number(metin);
    return sayi > 1e12 ? sayi : sayi * 1000;
  }
  // MySQL 'YYYY-MM-DD HH:mm:ss' biçimi için ISO dönüşümü
  const isoBicimi = metin.includes(' ') && !metin.includes('T') ? metin.replace(' ', 'T') : metin;
  const parsed = Date.parse(isoBicimi);
  return Number.isFinite(parsed) ? parsed : null;
}

function bildirimAktifMi(kayit: any): boolean {
  if (!kayit) return false;
  // Açıkça pasif veya silinmiş değerler kontrolü
  if (
    kayit.aktif === 0 ||
    kayit.aktif === '0' ||
    kayit.aktif === false ||
    kayit.aktif === 'false' ||
    kayit.aktif_mi === 0 ||
    kayit.aktif_mi === '0' ||
    kayit.aktif_mi === false ||
    kayit.aktif_mi === 'false'
  ) {
    return false;
  }
  const durum = String(kayit.durum || kayit.status || '').trim().toLowerCase();
  if (durum === 'pasif' || durum === 'silindi' || durum === 'iptal' || durum === 'inactive') {
    return false;
  }
  // Aksi halde varsayılan olarak aktif kabul et
  return true;
}

function bildirimSuresiGecerliMi(kayit: any, simdiMs: number): boolean {
  const adayAlanlar = [
    kayit?.bitis_tarihi,
    kayit?.son_gecerlilik_tarihi,
    kayit?.gecerlilik_bitis,
    kayit?.son_tarih,
    kayit?.expires_at
  ];
  for (const aday of adayAlanlar) {
    if (!aday) continue;
    const metin = String(aday).trim();
    if (
      !metin ||
      metin === '0000-00-00 00:00:00' ||
      metin === '0000-00-00' ||
      metin === 'null' ||
      metin === 'undefined'
    ) {
      continue;
    }
    let bitisMs: number | null = null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(metin)) {
      // YYYY-MM-DD günün son saniyesine (23:59:59) kadar geçerlidir
      bitisMs = new Date(`${metin}T23:59:59`).getTime();
    } else {
      bitisMs = zamanDamgasiMilisaniyeCoz(metin);
    }
    if (bitisMs !== null && bitisMs > 0) {
      // Zaman dilimi toleransı (3 saat ek pay)
      return bitisMs + 3 * 3600 * 1000 > simdiMs;
    }
  }
  return true;
}

function metinTurkceNormalize(deger: unknown): string {
  return String(deger || '')
    .toLowerCase()
    .replace(/ı/g, 'i')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .trim();
}

function bildirimKuryeyeUygunMu(
  kayit: any,
  kuryeKimlikleri: string[],
  simdiMs: number
): boolean {
  if (!kayit || !bildirimAktifMi(kayit)) return false;
  if (!bildirimSuresiGecerliMi(kayit, simdiMs)) return false;

  const hedefRol = metinTurkceNormalize(kayit?.hedef_rol || kayit?.rol || '');
  const tumuMu =
    !hedefRol ||
    hedefRol === 'tumu' ||
    hedefRol === 'tum' ||
    hedefRol === 'hepsi' ||
    hedefRol === 'genel' ||
    hedefRol === 'herkes' ||
    hedefRol === 'all';

  const kuryeMi =
    hedefRol === 'kurye' ||
    hedefRol === 'kuryeler' ||
    hedefRol === 'courier';

  if (!tumuMu && !kuryeMi) {
    return false;
  }

  const hamHedefId = String(
    kayit?.hedef_id ??
    kayit?.kullanici_id ??
    kayit?.kurye_id ??
    kayit?.hedefId ??
    ''
  ).trim();

  // Boş, 0, null, all, herkes ise tüm kuryelere yayınlanır
  if (
    !hamHedefId ||
    hamHedefId === '0' ||
    hamHedefId === 'null' ||
    hamHedefId === 'undefined' ||
    hamHedefId === 'all' ||
    hamHedefId === 'tumu' ||
    hamHedefId === 'herkes' ||
    hamHedefId === '*'
  ) {
    return true;
  }

  const hedefRakamlar = hamHedefId.replace(/\D/g, '');
  for (const kimlik of kuryeKimlikleri) {
    if (!kimlik) continue;
    if (kimlik === hamHedefId) return true;
    if (kimlik.toLowerCase() === hamHedefId.toLowerCase()) return true;
    const kimlikRakamlar = kimlik.replace(/\D/g, '');
    if (hedefRakamlar && kimlikRakamlar) {
      if (hedefRakamlar === kimlikRakamlar) return true;
      if (hedefRakamlar.length >= 10 && kimlikRakamlar.endsWith(hedefRakamlar.slice(-10))) return true;
      if (kimlikRakamlar.length >= 10 && hedefRakamlar.endsWith(kimlikRakamlar.slice(-10))) return true;
    }
  }

  return false;
}

function yerelOkumaKimlikleriniOku(kuryeId: string): Set<string> {
  if (!kuryeId || typeof localStorage === 'undefined') return new Set();
  try {
    const ham = localStorage.getItem(`${YEREL_OKUMA_ONBELLEK_ONEKI}${kuryeId}`);
    if (!ham) return new Set();
    const dizi = JSON.parse(ham);
    return Array.isArray(dizi) ? new Set(dizi.map((v) => String(v))) : new Set();
  } catch {
    return new Set();
  }
}

function yerelOkumaKimlikleriniYaz(kuryeId: string, idSeti: Set<string>): void {
  if (!kuryeId || typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(
      `${YEREL_OKUMA_ONBELLEK_ONEKI}${kuryeId}`,
      JSON.stringify(Array.from(idSeti).slice(-200))
    );
  } catch {
    // Yoksay
  }
}

export function useSistemBildirimleri(
  kuryeId: string,
  ekKimlikler: Array<string | undefined | null> = []
) {
  const temizKuryeId = String(kuryeId || '').trim();
  const [hamBildirimler, setHamBildirimler] = useState<any[]>([]);
  const [sunucuOkumaKayitlari, setSunucuOkumaKayitlari] = useState<any[]>([]);
  const [yerelOkunanIdler, setYerelOkunanIdler] = useState<Set<string>>(() =>
    yerelOkumaKimlikleriniOku(temizKuryeId)
  );

  const ilkYuklemeBittiRef = useRef(false);
  const bilinenOkunmamisIdlerRef = useRef<Set<string>>(new Set());

  const kuryeKimlikleri = useMemo(() => {
    const seti = new Set<string>();
    if (temizKuryeId) seti.add(temizKuryeId);
    for (const aday of ekKimlikler) {
      const temiz = String(aday || '').trim();
      if (temiz) seti.add(temiz);
    }
    return Array.from(seti);
  }, [temizKuryeId, ekKimlikler]);

  useEffect(() => {
    setYerelOkunanIdler(yerelOkumaKimlikleriniOku(temizKuryeId));
  }, [temizKuryeId]);

  // Canlı veritabanı dinleyicisi ve doğrudan sorgu yedeklemesi
  useEffect(() => {
    if (!temizKuryeId) {
      setHamBildirimler([]);
      setSunucuOkumaKayitlari([]);
      return;
    }

    let aktif = true;

    const dogrudanBildirimleriCek = async () => {
      if (!aktif) return;
      try {
        let liste = await mariaDbKoleksiyonGetir<any>('sistem_bildirimleri', 100, { yetkiliMi: true });
        if ((!liste || liste.length === 0) && aktif) {
          liste = await mariaDbSorgula<any>('sistem_bildirimleri', { maks: 100, yetkiliMi: true });
        }
        if (aktif && Array.isArray(liste) && liste.length > 0) {
          setHamBildirimler(liste);
        }
      } catch (err) {
        console.warn('Sistem bildirimleri doğrudan sorgu uyarısı:', err);
      }
    };

    const bildirimAbonelik = mariaDbKoleksiyonDinle<any>(
      'sistem_bildirimleri',
      (veriler) => {
        if (!aktif) return;
        if (Array.isArray(veriler) && veriler.length > 0) {
          setHamBildirimler(veriler);
        } else {
          dogrudanBildirimleriCek();
        }
      },
      100,
      3500,
      undefined,
      { yetkiliMi: true, arkaPlandaDevamEt: true }
    );

    const okumaAbonelik = mariaDbKoleksiyonDinle<any>(
      'sistem_bildirim_okumalari',
      (veriler) => {
        if (!aktif) return;
        setSunucuOkumaKayitlari(Array.isArray(veriler) ? veriler : []);
      },
      250,
      6000,
      undefined,
      { yetkiliMi: true, arkaPlandaDevamEt: true }
    );

    // İlk anda doğrudan bir kez çek
    dogrudanBildirimleriCek();

    // Sekme odağı veya olay tetiklendiğinde hemen sorgula
    const tetikleYenileme = () => {
      dogrudanBildirimleriCek();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('focus', tetikleYenileme);
      window.addEventListener('online', tetikleYenileme);
      window.addEventListener(MARIADB_DEGISIM_OLAYI, tetikleYenileme);
      window.addEventListener('afyon_patron_yeni_bildirim', tetikleYenileme);
      window.addEventListener('afyon_sistem_bildirimi_eklendi', tetikleYenileme);
      window.addEventListener('storage', tetikleYenileme);
    }

    return () => {
      aktif = false;
      bildirimAbonelik();
      okumaAbonelik();
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', tetikleYenileme);
        window.removeEventListener('online', tetikleYenileme);
        window.removeEventListener(MARIADB_DEGISIM_OLAYI, tetikleYenileme);
        window.removeEventListener('afyon_patron_yeni_bildirim', tetikleYenileme);
        window.removeEventListener('afyon_sistem_bildirimi_eklendi', tetikleYenileme);
        window.removeEventListener('storage', tetikleYenileme);
      }
    };
  }, [temizKuryeId]);

  const sunucuOkunanBildirimIdleri = useMemo(() => {
    const seti = new Set<string>();
    if (kuryeKimlikleri.length === 0) return seti;

    for (const kayit of sunucuOkumaKayitlari) {
      const kayitId = String(kayit?.id || '').trim();
      const bildirimId = String(kayit?.bildirim_id || '').trim();
      const kayitKurye = String(kayit?.kurye_id || kayit?.kullanici_id || '').trim();

      let eslesti = false;
      for (const kimlik of kuryeKimlikleri) {
        const beklenenSonEk = `__${kimlik}`;
        if (kayitId.endsWith(beklenenSonEk)) {
          const cikarilanId = kayitId.slice(0, -beklenenSonEk.length);
          if (cikarilanId) seti.add(cikarilanId);
          eslesti = true;
          break;
        }
      }

      if (!eslesti && bildirimId && kuryeKimlikleri.includes(kayitKurye)) {
        seti.add(bildirimId);
      }
    }
    return seti;
  }, [sunucuOkumaKayitlari, kuryeKimlikleri]);

  const bildirimler = useMemo<SistemBildirimiKaydi[]>(() => {
    const simdiMs = Date.now();
    return hamBildirimler
      .filter((k) => bildirimKuryeyeUygunMu(k, kuryeKimlikleri, simdiMs))
      .map((k) => {
        const id = String(k.id || k.bildirim_id || k.belge_id || '').trim();
        const okunduMu =
          sunucuOkunanBildirimIdleri.has(id) || yerelOkunanIdler.has(id);
        return {
          id,
          baslik: String(k.baslik || k.title || 'Sistem Bildirimi'),
          mesaj: String(k.mesaj || k.icerik || k.aciklama || k.detay || ''),
          oncelik: k.oncelik ? String(k.oncelik) : undefined,
          hedef_rol: String(k.hedef_rol || k.rol || 'kurye'),
          hedef_id: k.hedef_id ?? null,
          tiklama_eylemi: k.tiklama_eylemi ? String(k.tiklama_eylemi).trim() : '',
          aktif: k.aktif,
          bitis_tarihi: k.bitis_tarihi ?? null,
          olusturulma_tarihi:
            k.olusturulma_tarihi || k.olusturma_tarihi || k.guncellenme_tarihi || k.tarih || '',
          okunduMu
        };
      })
      .filter((b) => Boolean(b.id))
      .sort((a, b) => {
        const aZaman = zamanDamgasiMilisaniyeCoz(a.olusturulma_tarihi) ?? 0;
        const bZaman = zamanDamgasiMilisaniyeCoz(b.olusturulma_tarihi) ?? 0;
        if (bZaman !== aZaman) return bZaman - aZaman;
        return b.id.localeCompare(a.id);
      });
  }, [hamBildirimler, kuryeKimlikleri, sunucuOkunanBildirimIdleri, yerelOkunanIdler]);

  const okunmamisSayisi = useMemo(
    () => bildirimler.filter((b) => !b.okunduMu).length,
    [bildirimler]
  );

  // Yeni okunmamış sistem bildirimi düştüğünde kuryeye anında sesli ve titreşimli alarm ver
  useEffect(() => {
    const suAnkiOkunmamisIdler = new Set(
      bildirimler.filter((b) => !b.okunduMu).map((b) => b.id)
    );

    if (!ilkYuklemeBittiRef.current) {
      ilkYuklemeBittiRef.current = true;
      bilinenOkunmamisIdlerRef.current = suAnkiOkunmamisIdler;
      return;
    }

    const yeniGelenler = bildirimler.filter(
      (b) => !b.okunduMu && !bilinenOkunmamisIdlerRef.current.has(b.id)
    );

    if (yeniGelenler.length > 0) {
      const ilkYeni = yeniGelenler[0];
      kuryeZiliCal('📢 Yeni Sistem Bildirimi!', ilkYeni.baslik || ilkYeni.mesaj, {
        kesintisiz: false,
        sureSn: 6
      });
    }

    bilinenOkunmamisIdlerRef.current = suAnkiOkunmamisIdler;
  }, [bildirimler]);

  const bildirimiOkunduIsaretle = useCallback(
    async (bildirimId: string) => {
      const temizBildirimId = String(bildirimId || '').trim();
      if (!temizBildirimId || !temizKuryeId) return;

      setYerelOkunanIdler((onceki) => {
        if (onceki.has(temizBildirimId)) return onceki;
        const yeni = new Set(onceki);
        yeni.add(temizBildirimId);
        yerelOkumaKimlikleriniYaz(temizKuryeId, yeni);
        return yeni;
      });

      const okumaBelgeId = `${temizBildirimId}__${temizKuryeId}`;
      await mariaDbBelgeKaydet(
        'sistem_bildirim_okumalari',
        okumaBelgeId,
        {
          id: okumaBelgeId,
          bildirim_id: temizBildirimId,
          kurye_id: temizKuryeId,
          kullanici_id: temizKuryeId,
          rol: 'kurye',
          okundu_mu: true,
          okunma_tarihi: new Date().toISOString()
        },
        true,
        { yetkiliMi: true }
      );
    },
    [temizKuryeId]
  );

  const tumunuOkunduIsaretle = useCallback(async () => {
    const okunmamislar = bildirimler.filter((b) => !b.okunduMu);
    if (okunmamislar.length === 0) return;
    await Promise.allSettled(
      okunmamislar.map((b) => bildirimiOkunduIsaretle(b.id))
    );
  }, [bildirimler, bildirimiOkunduIsaretle]);

  return {
    bildirimler,
    okunmamisSayisi,
    bildirimiOkunduIsaretle,
    tumunuOkunduIsaretle
  };
}
