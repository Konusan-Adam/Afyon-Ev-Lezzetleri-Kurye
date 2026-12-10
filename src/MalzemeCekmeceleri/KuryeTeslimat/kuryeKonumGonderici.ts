import {
  guvenliBelgeGetir,
  guvenliBelgeKaydet
} from './GuvenliFirestoreYardimcisi';

export interface KuryeKonumGonderiVerisi {
  kuryeId: string;
  kuryeAdi: string;
  telefon?: string;
  aracTipi?: string;
  plaka?: string;
  enlem: number;
  boylam: number;
  hizKmh?: number;
  aktifSiparisIdleri?: string[];
}

export async function kuryeKonumunuFirebaseKaydet(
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
    guncellenme_zamani: guncelTarih,
    gps_aktif_mi: true,
    durum: 'gorevde'
  };

  try {
    await guvenliBelgeKaydet('kurye_konumlari', veri.kuryeId, konumPaketi);

    if (veri.aktifSiparisIdleri && veri.aktifSiparisIdleri.length > 0) {
      for (const siparisId of veri.aktifSiparisIdleri) {
        if (siparisId) {
          await guvenliBelgeKaydet('kurye_konumlari', siparisId, {
            ...konumPaketi,
            siparis_id: siparisId
          });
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
  return guvenliBelgeKaydet('kurye_konumlari', kuryeId, {
    kurye_id: kuryeId,
    gps_aktif_mi: false,
    durum,
    guncellenme_zamani: new Date().toISOString()
  });
}

export async function kuryeDurumunuFirebaseKaydet(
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
    const [kullaniciBelge, kuryeBelge] = await Promise.all([
      guvenliBelgeGetir<any>('kullanicilar', kuryeId),
      guvenliBelgeGetir<any>('kuryeler', kuryeId)
    ]);

    const yazmalar: Promise<boolean>[] = [
      guvenliBelgeKaydet('kurye_konumlari', kuryeId, {
        kurye_id: kuryeId,
        gps_aktif_mi: gorevdeMi,
        durum: gorevdeMi ? 'gorevde' : 'molada',
        guncellenme_zamani: guncellemeZamani
      })
    ];

    if (kullaniciBelge) {
      yazmalar.push(guvenliBelgeKaydet('kullanicilar', kuryeId, alanlar));
    }
    if (kuryeBelge) {
      yazmalar.push(guvenliBelgeKaydet('kuryeler', kuryeId, alanlar));
    }

    await Promise.all(yazmalar);
    return true;
  } catch (hata) {
    console.warn('Kurye görev durumu kaydetme uyarısı:', hata);
    return false;
  }
}
