import { doc, getDoc, runTransaction, updateDoc } from 'firebase/firestore';
import { db, canliFirebaseAktifMi } from '@/src/veritabani/FirebaseIstemcisi';
import { firestoreHatasiniYonet, IslemTipi } from '@/src/veritabani/FirebaseHataYoneticisi';
import {
  mariaDbBelgeKaydet,
  mariaDbSubeStokIadeEt,
  type SubeStokKalemi
} from '@/src/veritabani/MariaDbIstemcisi';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { hukukiDelilDamgala } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukiDelilServisi';
import { tamamlananSiparisVeHakedisKaydet } from './TamamlananSiparisServisi';

export interface SubeSiparisUrunu {
  urun_id?: string;
  id?: string;
  ad?: string;
  urun_adi?: string;
  adet?: number;
  miktar?: number;
  fiyat?: number;
  birim_fiyat?: number;
}

export interface SubeSiparisi {
  id: string;
  sube_id?: string;
  sube_adi?: string;
  siparis_kodu?: string;
  pin_kodu?: string | number;
  teslimat_tipi?: string;
  durum?: string;
  teslimat_adresi_metni?: string;
  musteri_adi?: string;
  musteri_telefon?: string;
  musteri_konum?: { enlem: number; boylam: number };
  toplam_tutar?: number;
  urun_tutari?: number;
  teslimat_ucreti?: number;
  kurye_payi?: number;
  kurye_ucreti?: number;
  komisyon_orani?: number;
  komisyon_tutari?: number;
  platform_bedeli?: number;
  net_hakedis?: number;
  siparis_notu?: string;
  kurye_id?: string | null;
  kurye_adi?: string | null;
  kurye_telefon?: string | null;
  stok_iade_edildi_mi?: boolean;
  urunler?: SubeSiparisUrunu[];
  olusturulma_tarihi?: any;
  teslim_tarihi?: string;
}

function yetkiHatasiMi(hata: unknown): boolean {
  if (!hata) return false;
  const mesaj = hata instanceof Error ? hata.message : String(hata);
  return (
    mesaj.includes('permission') ||
    mesaj.includes('insufficient') ||
    (hata as any)?.code === 'permission-denied'
  );
}

/**
 * 1. Kurye şube işini kabul ettiğinde (şubeye almaya giderken):
 *    `sube_siparisleri/{siparisId}` üzerinde yalnızca
 *    `{ kurye_id, kurye_adi, kurye_telefon }` alanlarını günceller (`durum` 'teslime_hazir' kalır).
 */
export async function subeSiparisiKabulEt(
  siparisId: string,
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = ''
): Promise<{ basarili: boolean; mesaj: string }> {
  if (!canliFirebaseAktifMi()) {
    return { basarili: false, mesaj: 'Canlı Firestore bağlantısı aktif değil.' };
  }

  const siparisYolu = `sube_siparisleri/${siparisId}`;
  try {
    const sonuc = await runTransaction(db, async (tx) => {
      const siparisRef = doc(db, 'sube_siparisleri', siparisId);
      const siparisSnap = await tx.get(siparisRef);

      if (!siparisSnap.exists()) {
        return { basarili: false, mesaj: 'Şube siparişi bulunamadı.' };
      }

      const veri = siparisSnap.data() as SubeSiparisi;
      if (veri.durum !== 'teslime_hazir') {
        return {
          basarili: false,
          mesaj: 'Bu şube siparişi artık teslimata hazır durumda değil.'
        };
      }

      if (veri.kurye_id && veri.kurye_id !== '' && veri.kurye_id !== kuryeId) {
        return {
          basarili: false,
          mesaj: 'Bu şube siparişi az önce başka bir kurye tarafından kabul edildi.'
        };
      }

      tx.update(siparisRef, {
        kurye_id: kuryeId,
        kurye_adi: kuryeAdi,
        kurye_telefon: String(kuryeTelefon || '').trim()
      });

      return {
        basarili: true,
        mesaj: 'Şube siparişi kabul edildi! Şubeye gidip paketi teslim alabilirsiniz.',
        siparisKodu: veri.siparis_kodu || siparisId,
        subeAdi: veri.sube_adi || 'Şube'
      };
    });

    if (sonuc.basarili) {
      patronBildirimiEkle(
        'siparis_durumu',
        'Şube Siparişi Kurye Tarafından Kabul Edildi 🛵',
        `Kurye ${kuryeAdi}, ${sonuc.subeAdi} (#${sonuc.siparisKodu}) siparişini almak için şubeye yöneldi.`,
        siparisId
      );

      hukukiDelilDamgala({
        sozlesmeTuru: 'kurye_paket_teslim_alma',
        sozlesmeVersiyonu: '1.0.0',
        islemTuru: 'ozel_onay',
        onaylandiMi: true,
        ilgiliKayitId: String(sonuc.siparisKodu || siparisId),
        kullaniciKimlik: kuryeId,
        kullaniciTelefon: kuryeTelefon,
        kullaniciAdSoyad: kuryeAdi,
        ekDetay: {
          adim: 'sube_isi_kabul',
          kaynak: 'sube_siparisleri',
          subeAdi: sonuc.subeAdi
        }
      }).catch((err) => {
        console.warn('Şube işi kabul hukuki damga uyarısı:', err);
      });
    }

    return { basarili: sonuc.basarili, mesaj: sonuc.mesaj };
  } catch (hata: any) {
    if (yetkiHatasiMi(hata)) {
      firestoreHatasiniYonet(hata, IslemTipi.UPDATE, siparisYolu);
    }
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube siparişi kabul edilirken hata oluştu.'
    };
  }
}

/**
 * 2. Kurye paketi şubeden teslim aldığında (isteğe bağlı `pin_kodu` doğrulaması ile):
 *    `sube_siparisleri/{siparisId}` üzerinde `{ durum: 'yolda', kurye_id, kurye_adi, kurye_telefon }` günceller.
 */
export async function subeSiparisiTeslimAl(
  siparisId: string,
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = '',
  girilenPin?: string
): Promise<{ basarili: boolean; mesaj: string }> {
  if (!canliFirebaseAktifMi()) {
    return { basarili: false, mesaj: 'Canlı Firestore bağlantısı aktif değil.' };
  }

  const siparisYolu = `sube_siparisleri/${siparisId}`;
  try {
    const sonuc = await runTransaction(db, async (tx) => {
      const siparisRef = doc(db, 'sube_siparisleri', siparisId);
      const siparisSnap = await tx.get(siparisRef);

      if (!siparisSnap.exists()) {
        return { basarili: false, mesaj: 'Şube siparişi bulunamadı.' };
      }

      const veri = siparisSnap.data() as SubeSiparisi;
      if (veri.durum !== 'teslime_hazir' && veri.durum !== 'yolda') {
        return {
          basarili: false,
          mesaj: 'Sipariş şubeden teslim alınabilecek durumda değil.'
        };
      }

      const temizGirilenPin = String(girilenPin || '').trim();
      const gercekPin = String(veri.pin_kodu ?? '').trim();
      if (temizGirilenPin !== '' && gercekPin !== '' && temizGirilenPin !== gercekPin) {
        return {
          basarili: false,
          mesaj: 'Hatalı PIN kodu! Lütfen şube siparişindeki PIN kodunu kontrol ediniz.'
        };
      }

      tx.update(siparisRef, {
        durum: 'yolda',
        kurye_id: kuryeId,
        kurye_adi: kuryeAdi,
        kurye_telefon: String(kuryeTelefon || '').trim()
      });

      return {
        basarili: true,
        mesaj: 'Paket şubeden teslim alındı! Müşteri adresine teslimat başlatıldı.',
        siparisKodu: veri.siparis_kodu || siparisId
      };
    });

    if (sonuc.basarili) {
      patronBildirimiEkle(
        'siparis_durumu',
        'Şube Paketi Yola Çıktı 📦',
        `Kurye ${kuryeAdi}, #${sonuc.siparisKodu} nolu şube siparişini teslim aldı ve müşteriye doğru yola çıktı.`,
        siparisId
      );

      hukukiDelilDamgala({
        sozlesmeTuru: 'kurye_paket_teslim_alma',
        sozlesmeVersiyonu: '1.0.0',
        islemTuru: 'ozel_onay',
        onaylandiMi: true,
        ilgiliKayitId: String(sonuc.siparisKodu || siparisId),
        kullaniciKimlik: kuryeId,
        kullaniciTelefon: kuryeTelefon,
        kullaniciAdSoyad: kuryeAdi,
        ekDetay: {
          adim: 'subeden_teslim_alma',
          kaynak: 'sube_siparisleri',
          pinDogrulandiMi: Boolean(girilenPin && girilenPin.trim())
        }
      }).catch((err) => {
        console.warn('Şubeden teslim alma hukuki damga uyarısı:', err);
      });
    }

    return { basarili: sonuc.basarili, mesaj: sonuc.mesaj };
  } catch (hata: any) {
    if (yetkiHatasiMi(hata)) {
      firestoreHatasiniYonet(hata, IslemTipi.UPDATE, siparisYolu);
    }
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube paketi teslim alınırken hata oluştu.'
    };
  }
}

/**
 * 3. Kurye siparişi müşteriye teslim ettiğinde:
 *    Önce MariaDB `tamamlanan_siparisler` arşivine yazar ve `"durum":"basarili"` olduğunu doğrular;
 *    ardından `sube_siparisleri/{siparisId}` üzerinde `{ durum: 'teslim_edildi' }` günceller
 *    (müşteri puanlama ekranı için aktif belgeyi silmez).
 */
export async function subeSiparisiTeslimEt(
  siparisId: string,
  ekBilgi?: {
    siparisKodu?: string;
    kuryeId?: string;
    kuryeAdi?: string;
    kuryeTelefon?: string;
    tutar?: number;
    girilenPin?: string;
    dogrulamaYontemi?: 'pin' | 'qr';
  }
): Promise<{ basarili: boolean; mesaj: string }> {
  if (!canliFirebaseAktifMi()) {
    return { basarili: false, mesaj: 'Canlı Firestore bağlantısı aktif değil.' };
  }

  const siparisYolu = `sube_siparisleri/${siparisId}`;
  try {
    const siparisRef = doc(db, 'sube_siparisleri', siparisId);
    const mevcutSnap = await getDoc(siparisRef);
    const mevcutVeri: Record<string, any> = mevcutSnap.exists()
      ? { id: mevcutSnap.id, ...mevcutSnap.data() }
      : {
          id: siparisId,
          siparis_kodu: ekBilgi?.siparisKodu || siparisId,
          toplam_tutar: Number(ekBilgi?.tutar ?? 0),
          kurye_id: ekBilgi?.kuryeId || '',
          kurye_adi: ekBilgi?.kuryeAdi || '',
          kurye_telefon: ekBilgi?.kuryeTelefon || ''
        };

    const gercekPin = String(
      mevcutVeri.pin_kodu ??
        mevcutVeri.pinKodu ??
        mevcutVeri.teslimat_kodu ??
        mevcutVeri.pin ??
        ''
    ).trim();

    const girilenTemiz = String(ekBilgi?.girilenPin || '').trim();
    const hedefSiparisKodu = String(
      mevcutVeri.siparis_kodu || ekBilgi?.siparisKodu || siparisId
    )
      .trim()
      .toUpperCase();

    let dogrulamaYontemi: 'pin' | 'qr' = ekBilgi?.dogrulamaYontemi || 'pin';

    if (gercekPin !== '') {
      if (!girilenTemiz) {
        return {
          basarili: false,
          mesaj: 'Lütfen müşterinin teslimat PIN kodunu giriniz veya QR kodunu okutunuz.'
        };
      }

      const pinGecerli = gercekPin === girilenTemiz;
      const qrGecerli =
        girilenTemiz.length >= 4 &&
        (girilenTemiz.toUpperCase().includes(hedefSiparisKodu) ||
          girilenTemiz.toUpperCase().startsWith('AFYON-TESLIMAT-')) &&
        girilenTemiz.includes(gercekPin);

      if (!pinGecerli && !qrGecerli) {
        if (girilenTemiz.length > 4) {
          return {
            basarili: false,
            mesaj: 'Geçersiz QR kodu! Bu QR bu şube siparişine ait değil.'
          };
        }
        return {
          basarili: false,
          mesaj: 'Hatalı PIN kodu! Lütfen müşterinin teslimat PIN kodunu kontrol ediniz.'
        };
      }

      if (!ekBilgi?.dogrulamaYontemi) {
        dogrulamaYontemi = qrGecerli && !pinGecerli ? 'qr' : 'pin';
      }
    }

    const oncekiDurum = String(mevcutVeri.durum || '');
    const { ayrilmis } = await tamamlananSiparisVeHakedisKaydet({
      siparis: mevcutVeri,
      kaynakKoleksiyon: 'sube_siparisleri',
      dogrulamaYontemi,
      oncekiDurum,
      kuryeId: ekBilgi?.kuryeId || mevcutVeri.kurye_id || '',
      kuryeAdi: ekBilgi?.kuryeAdi || mevcutVeri.kurye_adi || '',
      kuryeTelefon: ekBilgi?.kuryeTelefon || mevcutVeri.kurye_telefon || ''
    });

    await updateDoc(siparisRef, {
      durum: 'teslim_edildi',
      teslim_tarihi: new Date().toISOString(),
      dogrulama_yontemi: dogrulamaYontemi,
      toplam_tutar: ayrilmis.toplamTutar,
      urun_tutari: ayrilmis.urunTutari,
      teslimat_ucreti: ayrilmis.teslimatUcreti,
      kurye_payi: ayrilmis.kuryePayi,
      kurye_ucreti: ayrilmis.kuryePayi,
      komisyon_orani: ayrilmis.komisyonOrani,
      komisyon_tutari: ayrilmis.komisyonTutari,
      platform_bedeli: ayrilmis.platformBedeli,
      net_hakedis: ayrilmis.netHakedis
    });

    const siparisKodu = String(ekBilgi?.siparisKodu || mevcutVeri.siparis_kodu || siparisId);
    patronBildirimiEkle(
      'siparis_durumu',
      'Şube Siparişi Teslim Edildi 🎉',
      `#${siparisKodu} nolu şube siparişi müşteriye teslim edildi.`,
      siparisId
    );

    hukukiDelilDamgala({
      sozlesmeTuru: 'teslimat_pin_qr_onayi',
      sozlesmeVersiyonu: '1.0.0',
      islemTuru: 'teslimat',
      onaylandiMi: true,
      ilgiliKayitId: siparisKodu,
      kullaniciKimlik: ekBilgi?.kuryeId || '',
      kullaniciTelefon: ekBilgi?.kuryeTelefon || '',
      kullaniciAdSoyad: ekBilgi?.kuryeAdi || '',
      ekDetay: {
        dogrulamaYontemi,
        kuryeId: ekBilgi?.kuryeId || '',
        tutar: ayrilmis.toplamTutar,
        urunTutari: ayrilmis.urunTutari,
        teslimatUcreti: ayrilmis.teslimatUcreti,
        kuryePayi: ayrilmis.kuryePayi,
        komisyonTutari: ayrilmis.komisyonTutari,
        netHakedis: ayrilmis.netHakedis,
        kaynak: 'sube_siparisleri'
      }
    }).catch((err) => {
      console.warn('Şube teslimat hukuki damga uyarısı:', err);
    });

    return {
      basarili: true,
      mesaj: `Şube siparişi teslim edildi! ${ayrilmis.kuryePayi.toLocaleString('tr-TR')} ₺ kurye hakedişiniz hesabınıza eklendi.`
    };
  } catch (hata: any) {
    if (yetkiHatasiMi(hata)) {
      firestoreHatasiniYonet(hata, IslemTipi.UPDATE, siparisYolu);
    }
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube siparişi teslim edilirken hata oluştu.'
    };
  }
}

/**
 * 4. Hibrit İptal & Stok İadesi Senkronizasyonu:
 *    - Firestore transaction yalnızca `sube_siparisleri/{siparisId}` üzerinde çalışarak
 *      `stok_iade_edildi_mi: true` kilidini alır.
 *    - Stok iadesi MariaDB `POST ?islem=sube_stok_iade` (`{ koleksiyon: 'sube_stoklari', kalemler: [{ urunId, adet }] }`)
 *      üzerinden atomik yapılır; hata olursa Firestore kilidi geri alınır.
 *    - Ayrıca iptal edilen şube siparişi `tamamlanan_siparisler` arşivine yazılır (aktif belge silinmez).
 */
export async function subeSiparisStokIadeEtTransaction(siparisId: string): Promise<boolean> {
  if (!canliFirebaseAktifMi()) return false;

  const siparisYolu = `sube_siparisleri/${siparisId}`;
  try {
    const islem = await runTransaction(db, async (tx) => {
      const siparisRef = doc(db, 'sube_siparisleri', siparisId);
      const siparisSnap = await tx.get(siparisRef);

      if (!siparisSnap.exists()) {
        return { claimEdildi: false, kalemler: [] as SubeStokKalemi[], siparisVeri: null as SubeSiparisi | null };
      }

      const siparisVeri: SubeSiparisi = { ...(siparisSnap.data() as SubeSiparisi), id: siparisSnap.id };
      const durumKucuk = String(siparisVeri.durum || '').toLowerCase();
      const iptalMi = durumKucuk === 'iptal' || durumKucuk === 'iptal_edildi';

      if (!iptalMi || siparisVeri.stok_iade_edildi_mi === true) {
        return { claimEdildi: false, kalemler: [] as SubeStokKalemi[], siparisVeri: null as SubeSiparisi | null };
      }

      const urunMiktarHaritasi = new Map<string, number>();
      const urunler = Array.isArray(siparisVeri.urunler) ? siparisVeri.urunler : [];

      for (const urun of urunler) {
        const hamUrunId = String(urun?.urun_id || urun?.id || '').trim();
        if (!hamUrunId) continue;
        const hedefUrunId =
          siparisVeri.sube_id && !hamUrunId.startsWith(`${siparisVeri.sube_id}_`)
            ? hamUrunId
            : hamUrunId;
        const adet = Number(urun?.adet ?? urun?.miktar ?? 1);
        if (!Number.isFinite(adet) || adet <= 0) continue;
        urunMiktarHaritasi.set(hedefUrunId, (urunMiktarHaritasi.get(hedefUrunId) || 0) + adet);
      }

      const kalemler: SubeStokKalemi[] = Array.from(urunMiktarHaritasi.entries()).map(
        ([urunId, adet]) => ({ urunId, adet })
      );

      tx.update(siparisRef, {
        stok_iade_edildi_mi: true
      });

      return { claimEdildi: true, kalemler, siparisVeri };
    });

    if (!islem.claimEdildi) return false;

    if (islem.kalemler.length > 0) {
      const iadeSonuc = await mariaDbSubeStokIadeEt(islem.kalemler);
      if (!iadeSonuc.basarili) {
        // MariaDB iadesi başarısızsa tekrar denenebilmesi için kilidi geri aç
        await updateDoc(doc(db, 'sube_siparisleri', siparisId), {
          stok_iade_edildi_mi: false
        }).catch(() => {});
        console.warn(`Şube siparişi (${siparisId}) MariaDB stok iadesi hatası:`, iadeSonuc.mesaj);
        return false;
      }
    }

    if (islem.siparisVeri) {
      const arsivKayitBasarili = await mariaDbBelgeKaydet(
        'tamamlanan_siparisler',
        siparisId,
        {
          ...islem.siparisVeri,
          id: siparisId,
          siparis_id: siparisId,
          kaynak_koleksiyon: 'sube_siparisleri',
          durum: 'iptal_edildi',
          asama: 'iptal',
          stok_iade_edildi_mi: true,
          tamamlanma_tarihi: new Date().toISOString()
        },
        true
      );
      if (!arsivKayitBasarili) {
        console.warn(`İptal edilen şube siparişi (${siparisId}) MariaDB tamamlanan_siparisler arşivine yazılamadı.`);
      }
    }

    return true;
  } catch (hata) {
    if (yetkiHatasiMi(hata)) {
      firestoreHatasiniYonet(hata, IslemTipi.WRITE, siparisYolu);
    }
    console.warn(`Şube siparişi (${siparisId}) stok iadesi hatası:`, hata);
    return false;
  }
}
