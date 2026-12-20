import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonDinle
} from '@/src/veritabani/MariaDbIstemcisi';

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
  const parsed = Date.parse(metin);
  return Number.isFinite(parsed) ? parsed : null;
}

function bildirimAktifMi(kayit: any): boolean {
  const deger = kayit?.aktif;
  return deger === 1 || deger === '1' || deger === true;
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
    const bitisMs = zamanDamgasiMilisaniyeCoz(aday);
    if (bitisMs !== null) {
      return bitisMs > simdiMs;
    }
  }
  return true;
}

function bildirimKuryeyeUygunMu(
  kayit: any,
  kuryeKimlikleri: string[],
  simdiMs: number
): boolean {
  if (!kayit || !bildirimAktifMi(kayit)) return false;
  if (!bildirimSuresiGecerliMi(kayit, simdiMs)) return false;

  const hedefRol = String(kayit?.hedef_rol ?? '').trim().toLowerCase();
  if (hedefRol !== 'tumu' && hedefRol !== 'kurye') return false;

  const hedefId = String(kayit?.hedef_id ?? '').trim();
  if (!hedefId) return true;
  return kuryeKimlikleri.includes(hedefId);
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

  useEffect(() => {
    if (!temizKuryeId) {
      setHamBildirimler([]);
      setSunucuOkumaKayitlari([]);
      return;
    }

    const bildirimAbonelik = mariaDbKoleksiyonDinle<any>(
      'sistem_bildirimleri',
      (veriler) => {
        setHamBildirimler(Array.isArray(veriler) ? veriler : []);
      },
      100,
      15000,
      undefined,
      { yetkiliMi: true }
    );

    const okumaAbonelik = mariaDbKoleksiyonDinle<any>(
      'sistem_bildirim_okumalari',
      (veriler) => {
        setSunucuOkumaKayitlari(Array.isArray(veriler) ? veriler : []);
      },
      250,
      20000,
      undefined,
      { yetkiliMi: true }
    );

    return () => {
      bildirimAbonelik();
      okumaAbonelik();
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
        const id = String(k.id || k.bildirim_id || '').trim();
        const okunduMu =
          sunucuOkunanBildirimIdleri.has(id) || yerelOkunanIdler.has(id);
        return {
          id,
          baslik: String(k.baslik || k.title || 'Sistem Bildirimi'),
          mesaj: String(k.mesaj || k.icerik || k.aciklama || ''),
          oncelik: k.oncelik ? String(k.oncelik) : undefined,
          hedef_rol: String(k.hedef_rol || 'kurye'),
          hedef_id: k.hedef_id ?? null,
          tiklama_eylemi: k.tiklama_eylemi ? String(k.tiklama_eylemi).trim() : '',
          aktif: k.aktif,
          bitis_tarihi: k.bitis_tarihi ?? null,
          olusturulma_tarihi:
            k.olusturulma_tarihi || k.olusturma_tarihi || k.guncellenme_tarihi || '',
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
