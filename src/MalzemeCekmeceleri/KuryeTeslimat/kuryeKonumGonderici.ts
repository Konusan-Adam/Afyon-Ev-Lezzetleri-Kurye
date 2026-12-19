import { mariaDbBelgeKaydet } from '@/src/veritabani/MariaDbIstemcisi';

export interface KuryeKonumGonderiVerisi {
  kuryeId: string;
  kuryeAdi: string;
  telefon?: string;
  aracTipi?: string;
  plaka?: string;
  enlem: number;
  boylam: number;
  hizKmh?: number;
  batarya?: number;
  dogrulukM?: number;
  tamamlandiMi?: boolean;
  aktifSiparisIdleri?: string[];
}

function koordinatGecerliMi(enlem: number, boylam: number): boolean {
  return (
    Number.isFinite(enlem) &&
    Number.isFinite(boylam) &&
    enlem !== 0 &&
    boylam !== 0 &&
    Math.abs(enlem) <= 90 &&
    Math.abs(boylam) <= 180
  );
}

export async function kuryeKonumunuKaydet(
  veri: KuryeKonumGonderiVerisi
): Promise<boolean> {
  const temizKuryeId = String(veri.kuryeId || '').trim();
  if (!temizKuryeId || !koordinatGecerliMi(veri.enlem, veri.boylam)) {
    return false;
  }

  const guncelTarih = new Date().toISOString();
  const ilkAktifSiparisId =
    Array.isArray(veri.aktifSiparisIdleri) && veri.aktifSiparisIdleri.length > 0
      ? String(veri.aktifSiparisIdleri[0] || '').trim()
      : '';

  const konumPaketi = {
    id: temizKuryeId,
    kurye_id: temizKuryeId,
    kurye_adi: veri.kuryeAdi || 'Kurye',
    kurye_telefon: veri.telefon || '',
    enlem: Number(veri.enlem),
    boylam: Number(veri.boylam),
    anlik_hiz_kmh: Math.max(0, Math.round(Number(veri.hizKmh) || 0)),
    batarya_yuzde: Math.max(0, Math.min(100, Math.round(Number(veri.batarya ?? 100)))),
    dogruluk_m: Math.max(0, Math.round(Number(veri.dogrulukM) || 0)),
    siparis_id: ilkAktifSiparisId,
    arac_tipi: veri.aracTipi || 'Motosiklet',
    plaka: veri.plaka || '',
    gps_aktif_mi: true,
    gorevde_mi: true,
    durum: 'gorevde',
    tamamlandi_mi: veri.tamamlandiMi === true,
    guncellenme_tarihi: guncelTarih,
    guncellenme_zamani: guncelTarih
  };

  try {
    await mariaDbBelgeKaydet('kurye_konumlari', temizKuryeId, konumPaketi, true);

    if (veri.aktifSiparisIdleri && veri.aktifSiparisIdleri.length > 0) {
      for (const siparisId of veri.aktifSiparisIdleri) {
        const temizSiparisId = String(siparisId || '').trim();
        if (temizSiparisId && temizSiparisId !== temizKuryeId) {
          await mariaDbBelgeKaydet(
            'kurye_konumlari',
            temizSiparisId,
            {
              ...konumPaketi,
              id: temizSiparisId,
              siparis_id: temizSiparisId
            },
            true
          );
        }
      }
    }
    return true;
  } catch (hata) {
    console.warn('Kurye GPS kaydetme uyarısı:', hata);
    return false;
  }
}

export async function kuryeKonumunuPasifYap(
  kuryeId: string,
  durum: 'molada' | 'cevrimdisi' = 'molada',
  aktifSiparisIdleri: string[] = []
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return false;
  const simdi = new Date().toISOString();
  const pasifVeri = {
    id: temizKuryeId,
    kurye_id: temizKuryeId,
    gps_aktif_mi: false,
    gorevde_mi: false,
    durum,
    tamamlandi_mi: true,
    guncellenme_tarihi: simdi,
    guncellenme_zamani: simdi
  };

  const islemler: Promise<any>[] = [
    mariaDbBelgeKaydet('kurye_konumlari', temizKuryeId, pasifVeri, true)
  ];

  for (const siparisId of aktifSiparisIdleri) {
    const temizSiparisId = String(siparisId || '').trim();
    if (temizSiparisId && temizSiparisId !== temizKuryeId) {
      islemler.push(
        mariaDbBelgeKaydet(
          'kurye_konumlari',
          temizSiparisId,
          {
            ...pasifVeri,
            id: temizSiparisId,
            siparis_id: temizSiparisId
          },
          true
        )
      );
    }
  }

  const sonuclar = await Promise.allSettled(islemler);
  return sonuclar[0]?.status === 'fulfilled' && Boolean(sonuclar[0].value);
}

export async function kuryeDurumunuKaydet(
  kuryeId: string,
  gorevdeMi: boolean,
  aktifSiparisIdleri: string[] = []
): Promise<boolean> {
  const temizKuryeId = String(kuryeId || '').trim();
  if (!temizKuryeId) return false;

  const yeniDurum = gorevdeMi ? 'bosta' : 'molada';
  const konumDurumu = gorevdeMi ? 'gorevde' : 'molada';
  const guncellemeZamani = new Date().toISOString();
  const alanlar = {
    durum: yeniDurum,
    gorevde_mi: gorevdeMi,
    son_durum_zamani: guncellemeZamani,
    guncellenme_tarihi: guncellemeZamani
  };
  const konumAlanlari = {
    id: temizKuryeId,
    kurye_id: temizKuryeId,
    gps_aktif_mi: gorevdeMi,
    gorevde_mi: gorevdeMi,
    durum: konumDurumu,
    tamamlandi_mi: !gorevdeMi,
    guncellenme_tarihi: guncellemeZamani,
    guncellenme_zamani: guncellemeZamani
  };

  try {
    const islemler: Promise<any>[] = [
      mariaDbBelgeKaydet('kurye_konumlari', temizKuryeId, konumAlanlari, true),
      mariaDbBelgeKaydet('kullanicilar', temizKuryeId, alanlar, true),
      mariaDbBelgeKaydet('kuryeler', temizKuryeId, alanlar, true)
    ];

    if (!gorevdeMi && aktifSiparisIdleri.length > 0) {
      for (const siparisId of aktifSiparisIdleri) {
        const temizSiparisId = String(siparisId || '').trim();
        if (temizSiparisId && temizSiparisId !== temizKuryeId) {
          islemler.push(
            mariaDbBelgeKaydet(
              'kurye_konumlari',
              temizSiparisId,
              {
                ...konumAlanlari,
                id: temizSiparisId,
                siparis_id: temizSiparisId
              },
              true
            )
          );
        }
      }
    }

    const sonuclar = await Promise.allSettled(islemler);
    return sonuclar[0]?.status === 'fulfilled' && Boolean(sonuclar[0].value);
  } catch (hata) {
    console.warn('Kurye görev durumu kaydetme uyarısı:', hata);
    return false;
  }
}
