import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet
} from '@/src/veritabani/MariaDbIstemcisi';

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
  aktifSiparisIdleri?: string[];
}

export async function kuryeKonumunuKaydet(
  veri: KuryeKonumGonderiVerisi
): Promise<boolean> {
  if (!veri.kuryeId) return false;
  const guncelTarih = new Date().toISOString();
  const konumPaketi = {
    kurye_id: veri.kuryeId,
    kurye_adi: veri.kuryeAdi,
    telefon: veri.telefon || '',
    arac_tipi: veri.aracTipi || 'Motosiklet',
    plaka: veri.plaka || '',
    enlem: veri.enlem,
    boylam: veri.boylam,
    hiz_kmh: veri.hizKmh || 0,
    batarya: veri.batarya ?? 100,
    guncellenme_zamani: guncelTarih,
    gps_aktif_mi: true,
    durum: 'gorevde'
  };

  try {
    await mariaDbBelgeKaydet('kurye_konumlari', veri.kuryeId, konumPaketi, true);

    if (veri.aktifSiparisIdleri && veri.aktifSiparisIdleri.length > 0) {
      for (const siparisId of veri.aktifSiparisIdleri) {
        if (siparisId) {
          await mariaDbBelgeKaydet(
            'kurye_konumlari',
            siparisId,
            {
              ...konumPaketi,
              siparis_id: siparisId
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
  durum: 'molada' | 'cevrimdisi' = 'molada'
): Promise<boolean> {
  if (!kuryeId) return false;
  return mariaDbBelgeKaydet(
    'kurye_konumlari',
    kuryeId,
    {
      kurye_id: kuryeId,
      gps_aktif_mi: false,
      durum,
      guncellenme_zamani: new Date().toISOString()
    },
    true
  );
}

export async function kuryeDurumunuKaydet(
  kuryeId: string,
  gorevdeMi: boolean
): Promise<boolean> {
  if (!kuryeId) return false;

  const yeniDurum = gorevdeMi ? 'bosta' : 'molada';
  const guncellemeZamani = new Date().toISOString();
  const alanlar = {
    durum: yeniDurum,
    gorevde_mi: gorevdeMi,
    son_durum_zamani: guncellemeZamani
  };

  try {
    await mariaDbBelgeKaydet(
      'kurye_konumlari',
      kuryeId,
      {
        kurye_id: kuryeId,
        gps_aktif_mi: gorevdeMi,
        durum: gorevdeMi ? 'gorevde' : 'molada',
        guncellenme_zamani: guncellemeZamani
      },
      true
    );

    const kullaniciBelge = await mariaDbBelgeGetir<any>('kullanicilar', kuryeId);
    if (kullaniciBelge) {
      await mariaDbBelgeKaydet('kullanicilar', kuryeId, alanlar, true);
    }

    const kuryeBelge = await mariaDbBelgeGetir<any>('kuryeler', kuryeId);
    if (kuryeBelge) {
      await mariaDbBelgeKaydet('kuryeler', kuryeId, alanlar, true);
    }
    return true;
  } catch (hata) {
    console.warn('Kurye görev durumu kaydetme uyarısı:', hata);
    return false;
  }
}
