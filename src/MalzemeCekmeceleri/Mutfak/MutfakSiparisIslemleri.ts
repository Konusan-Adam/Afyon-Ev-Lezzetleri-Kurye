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

export async function mutfakSiparisDurumuGuncelle(
  siparisId: string,
  yeniDurum: 'beklemede' | 'hazirlaniyor' | 'paketlendi' | 'yolda' | 'teslim_edildi',
  dakika: number,
  ozelAciklama?: string,
  siparisKodu?: string
) {
  const varsayilanAciklama =
    yeniDurum === 'beklemede'
      ? 'Sipariş alındı, mutfağın onaylaması bekleniyor.'
      : yeniDurum === 'paketlendi'
      ? `Sipariş paketlendi, kurye çağrıldı. Tahmini ${dakika} dk içinde teslim edilecek.`
      : yeniDurum === 'yolda'
      ? 'Sipariş kuryeye teslim edildi, sıcak şekilde yola çıktı!'
      : yeniDurum === 'teslim_edildi'
      ? 'Sipariş başarıyla teslim edildi. Afiyet olsun!'
      : `Sipariş mutfakta özenle pişiriliyor. Tahmini pişme: ${dakika} dakika.`;

  const aciklama = ozelAciklama && ozelAciklama.trim() ? ozelAciklama.trim() : varsayilanAciklama;
  const yeniAsama =
    yeniDurum === 'beklemede'
      ? 'beklemede'
      : yeniDurum === 'hazirlaniyor'
      ? 'ocakta'
      : yeniDurum === 'paketlendi'
      ? 'paketlendi'
      : yeniDurum === 'yolda'
      ? 'kuryede'
      : 'teslim_edildi';

  const simdiIso = new Date().toISOString();
  const guncellenecekVeri = {
    durum: yeniDurum,
    asama: yeniAsama,
    hazirlanmaSuresiDakika: dakika,
    durum_aciklamasi: aciklama,
    durumAciklamasi: aciklama,
    sonGuncelleme: new Date().toLocaleTimeString('tr-TR'),
    guncellenme_zamani: simdiIso,
    ...(yeniDurum === 'teslim_edildi'
      ? { teslim_tarihi: simdiIso, teslimTarihi: simdiIso, tamamlanma_tarihi: simdiIso }
      : {})
  };

  let eslesenBelgeler: any[] = [];
  try {
    eslesenBelgeler = await siparisBelgeleriniHedefliBul(siparisId, siparisKodu);
  } catch (hata) {
    console.warn('MariaDB mutfak sipariş arama hatası:', hata);
  }

  // Sıcak-Soğuk Arşiv Kuralı: teslim_edildi olduğunda ÖNCE MariaDB tamamlanan_siparisler'e yaz ve doğrula
  if (yeniDurum === 'teslim_edildi') {
    const hedefBelge = eslesenBelgeler[0] || {
      id: siparisId,
      siparis_kodu: siparisKodu || siparisId
    };
    const arsivId = String(hedefBelge.id || siparisId || siparisKodu);
    const arsivBasarili = await mariaDbBelgeKaydet(
      'tamamlanan_siparisler',
      arsivId,
      {
        ...hedefBelge,
        ...guncellenecekVeri,
        id: arsivId,
        siparis_id: arsivId,
        siparis_kodu: hedefBelge.siparis_kodu || siparisKodu || arsivId,
        kaynak_koleksiyon: 'siparisler'
      },
      true
    );

    if (!arsivBasarili) {
      throw new Error('Teslim edilen sipariş MariaDB tamamlanan_siparisler arşivine yazılamadı.');
    }
  }

  // 1. Yerel depoyu güncelle
  yerelSiparisDurumGuncelle(siparisId, yeniDurum, aciklama);
  if (siparisKodu && siparisKodu !== siparisId) {
    yerelSiparisDurumGuncelle(siparisKodu, yeniDurum, aciklama);
  }

  // 2. Canlı event fırlat
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('afyon_siparis_durum_degisti', {
        detail: { siparisKimligi: siparisId, siparisKodu, durum: yeniDurum, aciklama, asama: yeniAsama }
      })
    );
  }

  // 3. Canlı MariaDB siparisler tablosunu güncelle
  try {
    if (eslesenBelgeler.length > 0) {
      for (const dbDoc of eslesenBelgeler) {
        await mariaDbBelgeKaydet('siparisler', dbDoc.id, { ...dbDoc, ...guncellenecekVeri });
      }
    } else if (siparisId) {
      await mariaDbBelgeKaydet('siparisler', siparisId, guncellenecekVeri);
    }

    if (yeniDurum === 'paketlendi') {
      patronBildirimiEkle(
        'siparis_durumu',
        'Kurye Çağrıldı! 🚴‍♂️',
        `#${siparisKodu || siparisId} nolu sipariş paketlendi, kurye bekleniyor.`,
        siparisId
      );
    } else if (yeniDurum === 'yolda') {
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
