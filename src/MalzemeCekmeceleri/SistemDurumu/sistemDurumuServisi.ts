import { useEffect, useState } from 'react';
import {
  MARIADB_API_TABAN_URL,
  mariaDbBelgeDinle
} from '@/src/veritabani/MariaDbIstemcisi';

export const UYGULAMA_KIMLIGI = 'kurye';
const SISTEM_DURUMU_TABLO = 'genel_ayarlar';
const SISTEM_DURUMU_BELGE_ID = 'sistem_durumu';
const SISTEM_DURUMU_DINLEME_MS = 15000;
const HATA_TEKRAR_ENGEL_MS = 15000;

export interface SistemDurumuKaydi {
  bakim_modu_aktif?: boolean;
  baslik?: string;
  mesaj?: string;
  tahmini_sure?: string;
}

export interface SistemHatasiBildirimi {
  hata_kodu: string;
  mesaj: string;
  kaynak: string;
  uygulama?: string;
}

const gonderilenHataZamanlari = new Map<string, number>();

export async function sistemHatasiBildir(
  bildirim: SistemHatasiBildirimi
): Promise<void> {
  const hataKodu = String(bildirim.hata_kodu || 'BILINMEYEN_HATA').trim().slice(0, 80);
  const mesaj = String(bildirim.mesaj || 'Beklenmeyen bir ekran hatası oluştu.')
    .trim()
    .slice(0, 1000);
  const kaynak = String(bildirim.kaynak || 'istemci').trim().slice(0, 300);
  const uygulama = String(bildirim.uygulama || UYGULAMA_KIMLIGI).trim().slice(0, 80);

  const tekrarAnahtari = `${hataKodu}|${mesaj.slice(0, 120)}|${kaynak.slice(0, 80)}`;
  const simdi = Date.now();
  const oncekiZaman = gonderilenHataZamanlari.get(tekrarAnahtari) || 0;
  if (simdi - oncekiZaman < HATA_TEKRAR_ENGEL_MS) {
    return;
  }
  gonderilenHataZamanlari.set(tekrarAnahtari, simdi);

  try {
    await fetch(`${MARIADB_API_TABAN_URL}?islem=sistem_hatasi_bildir`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        hata_kodu: hataKodu,
        mesaj,
        kaynak,
        uygulama
      }),
      keepalive: true
    });
  } catch {
    // Hata bildirimi başarısız olursa uygulamayı tekrar hataya düşürme
  }
}

export function useSistemDurumu(): {
  bakimModuAktif: boolean;
  baslik: string;
  mesaj: string;
  tahminiSure: string;
} {
  const [durum, setDurum] = useState<SistemDurumuKaydi | null>(null);

  useEffect(() => {
    let aktif = true;

    const durdur = mariaDbBelgeDinle<SistemDurumuKaydi>(
      SISTEM_DURUMU_TABLO,
      SISTEM_DURUMU_BELGE_ID,
      (veri) => {
        if (!aktif || !veri) return;
        setDurum(veri);
      },
      SISTEM_DURUMU_DINLEME_MS,
      { sessizMi: true, arkaPlandaDevamEt: false }
    );

    return () => {
      aktif = false;
      durdur();
    };
  }, []);

  return {
    bakimModuAktif: durum?.bakim_modu_aktif === true,
    baslik: String(durum?.baslik || '').trim(),
    mesaj: String(durum?.mesaj || '').trim(),
    tahminiSure: String(durum?.tahmini_sure || '').trim()
  };
}
