import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula,
  mariaDbSubeStokIadeEt,
  type SubeStokKalemi
} from '@/src/veritabani/MariaDbIstemcisi';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { hukukiDelilDamgala } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukiDelilServisi';
import { tamamlananSiparisVeHakedisKaydet } from './TamamlananSiparisServisi';
import {
  kuryeDurumuYoldaYap,
  kuryeSiparisSonrasiDurumSifirla
} from './kuryeKonumGonderici';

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

async function subeSiparisiBul(siparisId: string): Promise<SubeSiparisi | null> {
  const dogrudan = await mariaDbBelgeGetir<SubeSiparisi>('sube_siparisleri', siparisId);
  if (dogrudan) return dogrudan;

  const kodIle = await mariaDbSorgula<SubeSiparisi>('sube_siparisleri', {
    alan: 'siparis_kodu',
    deger: siparisId,
    maks: 2
  });
  return kodIle[0] || null;
}

/**
 * 1. Kurye şube işini kabul ettiğinde (şubeye almaya giderken):
 *    MariaDB `sube_siparisleri` üzerinde `{ kurye_id, kurye_adi, kurye_telefon }` alanlarını günceller.
 */
export async function subeSiparisiKabulEt(
  siparisId: string,
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = ''
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    const kuryeKaydi =
      (await mariaDbBelgeGetir<any>('kullanicilar', kuryeId)) ||
      (await mariaDbBelgeGetir<any>('kuryeler', kuryeId));

    if (
      kuryeKaydi &&
      (kuryeKaydi.onayli_mi === false ||
        kuryeKaydi.askida_mi === true ||
        kuryeKaydi.onay_durumu === 'beklemede' ||
        kuryeKaydi.onay_durumu === 'askida' ||
        kuryeKaydi.onay_durumu === 'reddedildi')
    ) {
      return {
        basarili: false,
        mesaj:
          'Belgelerinizi yükleyip Patron onayını almadan iş kabul edemezsiniz. Lütfen "Belgelerim" alanından eksik evraklarınızı tamamlayın.'
      };
    }

    const veri = await subeSiparisiBul(siparisId);
    if (!veri) {
      return { basarili: false, mesaj: 'Şube siparişi bulunamadı.' };
    }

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

    const hedefId = veri.id || siparisId;
    const kaydedildi = await mariaDbBelgeKaydet(
      'sube_siparisleri',
      hedefId,
      {
        kurye_id: kuryeId,
        kurye_adi: kuryeAdi,
        kurye_telefon: String(kuryeTelefon || '').trim()
      },
      true
    );

    if (!kaydedildi) {
      return { basarili: false, mesaj: 'Şube siparişi sunucuya kaydedilemedi.' };
    }

    const siparisKodu = veri.siparis_kodu || hedefId;
    const subeAdi = veri.sube_adi || 'Şube';

    patronBildirimiEkle(
      'siparis_durumu',
      'Şube Siparişi Kurye Tarafından Kabul Edildi 🛵',
      `Kurye ${kuryeAdi}, ${subeAdi} (#${siparisKodu}) siparişini almak için şubeye yöneldi.`,
      hedefId
    );

    hukukiDelilDamgala({
      sozlesmeTuru: 'kurye_paket_teslim_alma',
      sozlesmeVersiyonu: '1.0.0',
      islemTuru: 'ozel_onay',
      onaylandiMi: true,
      ilgiliKayitId: String(siparisKodu || hedefId),
      kullaniciKimlik: kuryeId,
      kullaniciTelefon: kuryeTelefon,
      kullaniciAdSoyad: kuryeAdi,
      ekDetay: {
        adim: 'sube_isi_kabul',
        kaynak: 'sube_siparisleri',
        subeAdi
      }
    }).catch((err) => {
      console.warn('Şube işi kabul hukuki damga uyarısı:', err);
    });

    return {
      basarili: true,
      mesaj: 'Şube siparişi kabul edildi! Şubeye gidip paketi teslim alabilirsiniz.'
    };
  } catch (hata: any) {
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube siparişi kabul edilirken hata oluştu.'
    };
  }
}

/**
 * 2. Kurye paketi şubeden teslim aldığında (isteğe bağlı `pin_kodu` doğrulaması ile):
 *    MariaDB `sube_siparisleri` üzerinde `{ durum: 'yolda', kurye_id, kurye_adi, kurye_telefon }` günceller.
 */
export async function subeSiparisiTeslimAl(
  siparisId: string,
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefon: string = '',
  girilenPin?: string
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    const veri = await subeSiparisiBul(siparisId);
    if (!veri) {
      return { basarili: false, mesaj: 'Şube siparişi bulunamadı.' };
    }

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

    const hedefId = veri.id || siparisId;
    const kaydedildi = await mariaDbBelgeKaydet(
      'sube_siparisleri',
      hedefId,
      {
        durum: 'yolda',
        kurye_id: kuryeId,
        kurye_adi: kuryeAdi,
        kurye_telefon: String(kuryeTelefon || '').trim()
      },
      true
    );

    if (!kaydedildi) {
      return { basarili: false, mesaj: 'Şube paketi teslim alma kaydı sunucuya yazılamadı.' };
    }

    await kuryeDurumuYoldaYap(kuryeId, hedefId);

    const siparisKodu = veri.siparis_kodu || hedefId;

    patronBildirimiEkle(
      'siparis_durumu',
      'Şube Paketi Yola Çıktı 📦',
      `Kurye ${kuryeAdi}, #${siparisKodu} nolu şube siparişini teslim aldı ve müşteriye doğru yola çıktı.`,
      hedefId
    );

    hukukiDelilDamgala({
      sozlesmeTuru: 'kurye_paket_teslim_alma',
      sozlesmeVersiyonu: '1.0.0',
      islemTuru: 'ozel_onay',
      onaylandiMi: true,
      ilgiliKayitId: String(siparisKodu || hedefId),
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

    return {
      basarili: true,
      mesaj: 'Paket şubeden teslim alındı! Müşteri adresine teslimat başlatıldı.'
    };
  } catch (hata: any) {
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube paketi teslim alınırken hata oluştu.'
    };
  }
}

/**
 * 3. Kurye siparişi müşteriye teslim ettiğinde:
 *    Önce MariaDB `tamamlanan_siparisler` arşivine yazar; ardından `sube_siparisleri` üzerinde `teslim_edildi` günceller.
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
  try {
    const mevcutKayit = await subeSiparisiBul(siparisId);
    const mevcutVeri: Record<string, any> = mevcutKayit
      ? { ...mevcutKayit, id: mevcutKayit.id || siparisId }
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
    const { ayrilmis, tamamlananBelge } = await tamamlananSiparisVeHakedisKaydet({
      siparis: mevcutVeri,
      kaynakKoleksiyon: 'sube_siparisleri',
      dogrulamaYontemi,
      oncekiDurum,
      kuryeId: ekBilgi?.kuryeId || mevcutVeri.kurye_id || '',
      kuryeAdi: ekBilgi?.kuryeAdi || mevcutVeri.kurye_adi || '',
      kuryeTelefon: ekBilgi?.kuryeTelefon || mevcutVeri.kurye_telefon || ''
    });

    const hedefId = String(mevcutVeri.id || siparisId);
    const simdiIso = new Date().toISOString();
    const teslimEdenKuryeId = String(
      tamamlananBelge.kurye_id || ekBilgi?.kuryeId || mevcutVeri.kurye_id || ''
    ).trim();

    await mariaDbBelgeKaydet(
      'sube_siparisleri',
      hedefId,
      {
        durum: 'teslim_edildi',
        asama: 'teslim_edildi',
        teslim_edildi_mi: true,
        tamamlandi_mi: true,
        teslim_tarihi: simdiIso,
        teslimTarihi: simdiIso,
        tamamlanma_tarihi: simdiIso,
        guncellenme_zamani: simdiIso,
        dogrulama_yontemi: dogrulamaYontemi,
        ...(mevcutVeri.mutfak_id ? { mutfak_id: mevcutVeri.mutfak_id } : {}),
        ...(mevcutVeri.sube_id ? { sube_id: mevcutVeri.sube_id } : {}),
        ...(teslimEdenKuryeId ? { kurye_id: teslimEdenKuryeId } : {}),
        toplam_tutar: ayrilmis.toplamTutar,
        urun_tutari: ayrilmis.urunTutari,
        teslimat_ucreti: ayrilmis.teslimatUcreti,
        kurye_payi: ayrilmis.kuryePayi,
        kurye_ucreti: ayrilmis.kuryePayi,
        kurye_hakedis: ayrilmis.kuryePayi,
        komisyon_orani: ayrilmis.komisyonOrani,
        komisyon_tutari: ayrilmis.komisyonTutari,
        platform_bedeli: ayrilmis.platformBedeli,
        net_hakedis: ayrilmis.netHakedis
      },
      true
    );

    if (teslimEdenKuryeId) {
      await kuryeSiparisSonrasiDurumSifirla(teslimEdenKuryeId, hedefId);
    }

    const siparisKodu = String(ekBilgi?.siparisKodu || mevcutVeri.siparis_kodu || hedefId);
    patronBildirimiEkle(
      'siparis_durumu',
      'Şube Siparişi Teslim Edildi 🎉',
      `#${siparisKodu} nolu şube siparişi müşteriye teslim edildi.`,
      hedefId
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
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube siparişi teslim edilirken hata oluştu.'
    };
  }
}

/**
 * 4. MariaDB İptal & Stok İadesi Senkronizasyonu:
 *    - `sube_siparisleri/{siparisId}` üzerinde `stok_iade_edildi_mi: true` kilidini alır.
 *    - Stok iadesi MariaDB `POST ?islem=sube_stok_iade` üzerinden atomik yapılır.
 *    - Ayrıca iptal edilen şube siparişi `tamamlanan_siparisler` arşivine yazılır.
 */
export async function subeSiparisStokIadeEtTransaction(siparisId: string): Promise<boolean> {
  try {
    const siparisVeri = await subeSiparisiBul(siparisId);
    if (!siparisVeri) return false;

    const durumKucuk = String(siparisVeri.durum || '').toLowerCase();
    const iptalMi = durumKucuk === 'iptal' || durumKucuk === 'iptal_edildi';

    if (!iptalMi || siparisVeri.stok_iade_edildi_mi === true) {
      return false;
    }

    const urunMiktarHaritasi = new Map<string, number>();
    const urunler = Array.isArray(siparisVeri.urunler) ? siparisVeri.urunler : [];

    for (const urun of urunler) {
      const hamUrunId = String(urun?.urun_id || urun?.id || '').trim();
      if (!hamUrunId) continue;
      const adet = Number(urun?.adet ?? urun?.miktar ?? 1);
      if (!Number.isFinite(adet) || adet <= 0) continue;
      urunMiktarHaritasi.set(hamUrunId, (urunMiktarHaritasi.get(hamUrunId) || 0) + adet);
    }

    const kalemler: SubeStokKalemi[] = Array.from(urunMiktarHaritasi.entries()).map(
      ([urunId, adet]) => ({ urunId, adet })
    );

    const hedefId = siparisVeri.id || siparisId;
    const kilitAlindi = await mariaDbBelgeKaydet(
      'sube_siparisleri',
      hedefId,
      { stok_iade_edildi_mi: true },
      true
    );
    if (!kilitAlindi) return false;

    if (kalemler.length > 0) {
      const iadeSonuc = await mariaDbSubeStokIadeEt(kalemler);
      if (!iadeSonuc.basarili) {
        await mariaDbBelgeKaydet(
          'sube_siparisleri',
          hedefId,
          { stok_iade_edildi_mi: false },
          true
        ).catch(() => {});
        console.warn(`Şube siparişi (${hedefId}) MariaDB stok iadesi hatası:`, iadeSonuc.mesaj);
        return false;
      }
    }

    const arsivKayitBasarili = await mariaDbBelgeKaydet(
      'tamamlanan_siparisler',
      hedefId,
      {
        ...siparisVeri,
        id: hedefId,
        siparis_id: hedefId,
        kaynak_koleksiyon: 'sube_siparisleri',
        durum: 'iptal_edildi',
        asama: 'iptal',
        stok_iade_edildi_mi: true,
        tamamlanma_tarihi: new Date().toISOString()
      },
      true
    );
    if (!arsivKayitBasarili) {
      console.warn(`İptal edilen şube siparişi (${hedefId}) MariaDB tamamlanan_siparisler arşivine yazılamadı.`);
    }

    return true;
  } catch (hata: any) {
    console.warn(`Şube siparişi (${siparisId}) stok iadesi hatası:`, hata);
    return false;
  }
}

export type SubeSiparisDurum =
  | 'beklemede'
  | 'hazirlaniyor'
  | 'teslime_hazir'
  | 'kuryede'
  | 'yolda'
  | 'teslim_edildi'
  | 'iptal';

/**
 * 5. Şube / Admin tarafından durum değişikliği (`teslime_hazir`, `kuryede`, `teslim_edildi`, `iptal`)
 *    ve `kurye_id` atamasını doğrudan `islem=belge_kaydet` ile gönderir (sunucu yanıtı bekletmeden anında FCM push tetikler).
 */
export async function subeSiparisDurumuGuncelle(
  siparisId: string,
  yeniDurum: SubeSiparisDurum,
  kuryeBilgi?: {
    kuryeId?: string;
    kuryeAdi?: string;
    kuryeTelefon?: string;
  }
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    const mevcut = await subeSiparisiBul(siparisId);
    const hedefId = mevcut?.id || siparisId;
    if (!hedefId) {
      return { basarili: false, mesaj: 'Şube sipariş kimliği bulunamadı.' };
    }

    const simdiIso = new Date().toISOString();
    const guncelAlanlar: Record<string, any> = {
      durum: yeniDurum,
      guncellenme_zamani: simdiIso,
      ...(kuryeBilgi?.kuryeId ? { kurye_id: kuryeBilgi.kuryeId } : {}),
      ...(kuryeBilgi?.kuryeAdi ? { kurye_adi: kuryeBilgi.kuryeAdi } : {}),
      ...(kuryeBilgi?.kuryeTelefon ? { kurye_telefon: String(kuryeBilgi.kuryeTelefon).trim() } : {}),
      ...(yeniDurum === 'teslim_edildi'
        ? {
            asama: 'teslim_edildi',
            teslim_edildi_mi: true,
            tamamlandi_mi: true,
            teslim_tarihi: simdiIso,
            tamamlanma_tarihi: simdiIso
          }
        : {})
    };

    const kaydedildi = await mariaDbBelgeKaydet(
      'sube_siparisleri',
      hedefId,
      guncelAlanlar,
      true
    );

    if (!kaydedildi) {
      return { basarili: false, mesaj: 'Şube sipariş durumu sunucuya kaydedilemedi.' };
    }

    const ilgiliKuryeId = String(kuryeBilgi?.kuryeId || mevcut?.kurye_id || '').trim();
    if (ilgiliKuryeId) {
      if (yeniDurum === 'yolda' || yeniDurum === 'kuryede') {
        await kuryeDurumuYoldaYap(ilgiliKuryeId, hedefId);
      } else if (yeniDurum === 'teslim_edildi' || yeniDurum === 'iptal') {
        await kuryeSiparisSonrasiDurumSifirla(ilgiliKuryeId, hedefId);
      }
    }

    return { basarili: true, mesaj: 'Şube sipariş durumu güncellendi.' };
  } catch (hata: any) {
    return {
      basarili: false,
      mesaj: hata?.message || 'Şube sipariş durumu güncellenirken hata oluştu.'
    };
  }
}
