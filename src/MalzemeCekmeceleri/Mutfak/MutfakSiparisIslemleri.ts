import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import { yerelSiparisDurumGuncelle } from '@/src/MalzemeCekmeceleri/useMusteriSiparisleri';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';

async function siparisBelgeleriniHedefliBul(siparisId: string, siparisKodu?: string): Promise<any[]> {
  const bulunan = new Map<string, any>();

  if (siparisId) {
    const dogrudan = await mariaDbBelgeGetir<any>('siparisler', siparisId);
    if (dogrudan?.id) bulunan.set(dogrudan.id, dogrudan);
  }

  if (siparisKodu && siparisKodu !== siparisId) {
    const kodBelge = await mariaDbBelgeGetir<any>('siparisler', siparisKodu);
    if (kodBelge?.id) bulunan.set(kodBelge.id, kodBelge);
  }

  if (bulunan.size === 0) {
    const aranan = siparisKodu || siparisId;
    if (aranan) {
      const sorgu1 = await mariaDbSorgula<any>('siparisler', {
        alan: 'siparis_kodu',
        deger: aranan,
        maks: 3
      });
      sorgu1.forEach((d) => {
        if (d?.id) bulunan.set(d.id, d);
      });

      if (bulunan.size === 0) {
        const sorgu2 = await mariaDbSorgula<any>('siparisler', {
          alan: 'siparisKodu',
          deger: aranan,
          maks: 3
        });
        sorgu2.forEach((d) => {
          if (d?.id) bulunan.set(d.id, d);
        });
      }
    }
  }

  return Array.from(bulunan.values());
}

export type MutfakSiparisDurum =
  | 'beklemede'
  | 'hazirlaniyor'
  | 'paketlendi'
  | 'teslime_hazir'
  | 'kuryede'
  | 'yolda'
  | 'teslim_edildi'
  | 'iptal';

export async function mutfakSiparisDurumuGuncelle(
  siparisId: string,
  yeniDurum: MutfakSiparisDurum,
  dakika: number,
  ozelAciklama?: string,
  siparisKodu?: string,
  kuryeBilgi?: {
    kuryeId?: string;
    kuryeAdi?: string;
    kuryeTelefon?: string;
  }
) {
  const varsayilanAciklama =
    yeniDurum === 'beklemede'
      ? 'Sipariş alındı, mutfağın onaylaması bekleniyor.'
      : yeniDurum === 'paketlendi' || yeniDurum === 'teslime_hazir'
      ? `Sipariş paketlendi, kurye çağrıldı. Tahmini ${dakika} dk içinde teslim edilecek.`
      : yeniDurum === 'yolda' || yeniDurum === 'kuryede'
      ? 'Sipariş kuryeye teslim edildi, sıcak şekilde yola çıktı!'
      : yeniDurum === 'teslim_edildi'
      ? 'Sipariş başarıyla teslim edildi. Afiyet olsun!'
      : yeniDurum === 'iptal'
      ? 'Sipariş iptal edildi.'
      : `Sipariş mutfakta özenle pişiriliyor. Tahmini pişme: ${dakika} dakika.`;

  const aciklama = ozelAciklama && ozelAciklama.trim() ? ozelAciklama.trim() : varsayilanAciklama;
  const yeniAsama =
    yeniDurum === 'beklemede'
      ? 'beklemede'
      : yeniDurum === 'hazirlaniyor'
      ? 'ocakta'
      : yeniDurum === 'paketlendi' || yeniDurum === 'teslime_hazir'
      ? 'paketlendi'
      : yeniDurum === 'yolda' || yeniDurum === 'kuryede'
      ? 'kuryede'
      : yeniDurum === 'iptal'
      ? 'iptal'
      : 'teslim_edildi';

  const simdiIso = new Date().toISOString();
  const guncellenecekVeri: Record<string, any> = {
    durum: yeniDurum,
    asama: yeniAsama,
    hazirlanmaSuresiDakika: dakika,
    durum_aciklamasi: aciklama,
    durumAciklamasi: aciklama,
    sonGuncelleme: new Date().toLocaleTimeString('tr-TR'),
    guncellenme_zamani: simdiIso,
    ...(kuryeBilgi?.kuryeId ? { kurye_id: kuryeBilgi.kuryeId } : {}),
    ...(kuryeBilgi?.kuryeAdi ? { kurye_adi: kuryeBilgi.kuryeAdi } : {}),
    ...(kuryeBilgi?.kuryeTelefon ? { kurye_telefon: kuryeBilgi.kuryeTelefon } : {}),
    ...(yeniDurum === 'teslim_edildi'
      ? {
          teslim_edildi_mi: true,
          tamamlandi_mi: true,
          teslim_tarihi: simdiIso,
          teslimTarihi: simdiIso,
          tamamlanma_tarihi: simdiIso
        }
      : {}),
    ...(yeniDurum === 'iptal'
      ? { iptal_zamani: simdiIso, tamamlanma_tarihi: simdiIso }
      : {})
  };

  let eslesenBelgeler: any[] = [];
  try {
    eslesenBelgeler = await siparisBelgeleriniHedefliBul(siparisId, siparisKodu);
  } catch (hata) {
    console.warn('MariaDB mutfak sipariş arama hatası:', hata);
  }

  // 1. Yerel depoyu güncelle
  yerelSiparisDurumGuncelle(siparisId, yeniDurum, aciklama, guncellenecekVeri);
  if (siparisKodu && siparisKodu !== siparisId) {
    yerelSiparisDurumGuncelle(siparisKodu, yeniDurum, aciklama, guncellenecekVeri);
  }

  // 2. Canlı event fırlat
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('afyon_siparis_durum_degisti', {
        detail: {
          siparisKimligi: siparisId,
          siparisKodu,
          durum: yeniDurum,
          aciklama,
          asama: yeniAsama,
          ...(kuryeBilgi?.kuryeId ? { kurye_id: kuryeBilgi.kuryeId } : {})
        }
      })
    );
  }

  // 3. Canlı MariaDB siparisler tablosunu doğrudan islem=belge_kaydet ile güncelle (anında FCM push tetikler)
  const canliKayitIslemi = (async () => {
    if (eslesenBelgeler.length > 0) {
      await Promise.all(
        eslesenBelgeler.map((dbDoc) =>
          mariaDbBelgeKaydet('siparisler', dbDoc.id, { ...dbDoc, ...guncellenecekVeri })
        )
      );
    } else if (siparisId) {
      await mariaDbBelgeKaydet('siparisler', siparisId, guncellenecekVeri);
    }
  })();

  // Sıcak-Soğuk Arşiv Kuralı: teslim_edildi veya iptal olduğunda tamamlanan_siparisler arşivine de eşzamanlı yaz
  const arsivKayitIslemi =
    yeniDurum === 'teslim_edildi' || yeniDurum === 'iptal'
      ? (async () => {
          const hedefBelge = eslesenBelgeler[0] || {
            id: siparisId,
            siparis_kodu: siparisKodu || siparisId
          };
          const arsivId = String(hedefBelge.id || siparisId || siparisKodu);
          const arsivDurum = yeniDurum === 'iptal' ? 'iptal_edildi' : 'teslim_edildi';
          const arsivBasarili = await mariaDbBelgeKaydet(
            'tamamlanan_siparisler',
            arsivId,
            {
              ...hedefBelge,
              ...guncellenecekVeri,
              durum: arsivDurum,
              id: arsivId,
              siparis_id: arsivId,
              siparis_kodu: hedefBelge.siparis_kodu || siparisKodu || arsivId,
              kaynak_koleksiyon: 'siparisler'
            },
            true
          );

          if (!arsivBasarili) {
            console.warn('Tamamlanan sipariş MariaDB tamamlanan_siparisler arşivine yazılamadı.');
          }
        })()
      : Promise.resolve();

  try {
    await Promise.all([canliKayitIslemi, arsivKayitIslemi]);

    if (yeniDurum === 'paketlendi' || yeniDurum === 'teslime_hazir') {
      patronBildirimiEkle(
        'siparis_durumu',
        'Kurye Çağrıldı! 🚴‍♂️',
        `#${siparisKodu || siparisId} nolu sipariş paketlendi, kurye bekleniyor.`,
        siparisId
      );
    } else if (yeniDurum === 'yolda' || yeniDurum === 'kuryede') {
      patronBildirimiEkle(
        'siparis_durumu',
        'Paket Kuryeye Teslim Edildi! 🛵',
        `#${siparisKodu || siparisId} nolu sipariş kuryeye teslim edildi ve yola çıktı.`,
        siparisId
      );
    }
  } catch (hata) {
    console.warn('MariaDB mutfak durum güncelleme hatası:', hata);
  }
}
