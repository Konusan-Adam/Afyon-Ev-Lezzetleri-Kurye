import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { yerelSiparisDurumGuncelle, yerelSiparisleriGetir } from '@/src/MalzemeCekmeceleri/useMusteriSiparisleri';
import { kuryeIptalBeyaniDamgala } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukiDelilServisi';
import { kuryeSiparisSonrasiDurumSifirla } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/kuryeKonumGonderici';

async function siparisiHedefliBul(siparisKimligi: string): Promise<any[]> {
  if (!siparisKimligi) return [];
  const dogrudan = await mariaDbBelgeGetir<any>('siparisler', siparisKimligi);
  if (dogrudan) return [dogrudan];

  const kodIle = await mariaDbSorgula<any>('siparisler', {
    alan: 'siparis_kodu',
    deger: siparisKimligi,
    maks: 3
  });
  if (kodIle.length > 0) return kodIle;

  return mariaDbSorgula<any>('siparisler', {
    alan: 'siparisKodu',
    deger: siparisKimligi,
    maks: 3
  });
}

export async function siparisIptalEt(
  siparisKimligi: string,
  gerekceBaslik: string,
  detayNot?: string,
  iptalKaynagi: 'kurye' | 'admin' | 'mutfak' = 'admin',
  urunler?: any[],
  kuryeBilgi?: {
    kuryeId?: string;
    kuryeAdi?: string;
    kuryeTelefon?: string;
  }
): Promise<boolean> {
  const aciklamaMetni =
    detayNot && detayNot.trim()
      ? `Sipariş İptal Edildi (${iptalKaynagi}): ${gerekceBaslik} (${detayNot.trim()})`
      : `Sipariş İptal Edildi (${iptalKaynagi}): ${gerekceBaslik}`;

  const yerelListe = yerelSiparisleriGetir();
  const yerelEslesen = yerelListe.find(
    (s: any) =>
      s.id === siparisKimligi ||
      s.siparis_kodu === siparisKimligi ||
      s.siparisKodu === siparisKimligi
  );

  let fbEslesenler: any[] = [];
  try {
    fbEslesenler = await siparisiHedefliBul(siparisKimligi);
  } catch (hata) {
    console.warn('MariaDB sipariş arama hatası:', hata);
  }

  const referansSiparis = fbEslesenler[0] || yerelEslesen;
  const stokDusulduMu = referansSiparis?.stok_dusuldu_mu === true;
  const iadeUrunleri = urunler || referansSiparis?.elemanlar || referansSiparis?.urunler;
  const simdiIso = new Date().toISOString();

  const iptalEkAlanlari = {
    asama: 'iptal',
    iptal_kaynagi: iptalKaynagi,
    iptal_gerekcesi: gerekceBaslik,
    iptal_notu: detayNot?.trim() || '',
    iptal_zamani: simdiIso,
    kurye_id: kuryeBilgi?.kuryeId || referansSiparis?.kurye_id || '',
    kurye_adi: kuryeBilgi?.kuryeAdi || referansSiparis?.kurye_adi || '',
    kurye_telefon: kuryeBilgi?.kuryeTelefon || referansSiparis?.kurye_telefon || ''
  };

  // 1. Önce MariaDB `tamamlanan_siparisler` arşivine `iptal_edildi` olarak yaz ve "basarili" cevabını doğrula
  const arsivBelgeId = String(referansSiparis?.id || siparisKimligi);
  const arsivKayitBasarili = await mariaDbBelgeKaydet(
    'tamamlanan_siparisler',
    arsivBelgeId,
    {
      ...(referansSiparis || {}),
      id: arsivBelgeId,
      siparis_id: arsivBelgeId,
      siparis_kodu: referansSiparis?.siparis_kodu || referansSiparis?.siparisKodu || arsivBelgeId,
      kaynak_koleksiyon: 'siparisler',
      durum: 'iptal_edildi',
      ...iptalEkAlanlari,
      durumAciklamasi: aciklamaMetni,
      durum_aciklamasi: aciklamaMetni,
      tamamlanma_tarihi: simdiIso
    },
    true
  );

  if (!arsivKayitBasarili) {
    console.error('İptal edilen sipariş MariaDB tamamlanan_siparisler arşivine yazılamadı.');
    return false;
  }

  // 2. Yerel depolama ve localStorage güncellemesi
  yerelSiparisDurumGuncelle(siparisKimligi, 'iptal', aciklamaMetni, iptalEkAlanlari);
  if (referansSiparis?.id && referansSiparis.id !== siparisKimligi) {
    yerelSiparisDurumGuncelle(referansSiparis.id, 'iptal', aciklamaMetni, iptalEkAlanlari);
  }
  if (referansSiparis?.siparis_kodu && referansSiparis.siparis_kodu !== siparisKimligi) {
    yerelSiparisDurumGuncelle(referansSiparis.siparis_kodu, 'iptal', aciklamaMetni, iptalEkAlanlari);
  }

  // Yalnızca stok_dusuldu_mu === true ise günlük porsiyonları yerel depoya da iade et
  if (stokDusulduMu && Array.isArray(iadeUrunleri) && iadeUrunleri.length > 0) {
    try {
      const { porsiyonIade } = await import('@/src/MalzemeCekmeceleri/OnSiparisVePorsiyon/PorsiyonServisi');
      iadeUrunleri.forEach((item: any) => {
        const yemekId = item.yemek_id || item.yemek?.id || item.id;
        const adet = Number(item.adet || 1);
        if (yemekId) {
          porsiyonIade(yemekId, adet);
        }
      });
    } catch (e) {
      console.warn('Stok iade hatası:', e);
    }
  }

  // 3. Canlı MariaDB siparisler güncellemesi (aktif belgeyi silmez, durumunu günceller)
  try {
    const guncellenecekVeri = {
      durum: 'iptal_edildi',
      ...iptalEkAlanlari,
      durumAciklamasi: aciklamaMetni,
      durum_aciklamasi: aciklamaMetni,
      sonGuncelleme: new Date().toLocaleTimeString('tr-TR')
    };

    if (fbEslesenler.length > 0) {
      for (const dbDoc of fbEslesenler) {
        await mariaDbBelgeKaydet('siparisler', dbDoc.id, { ...dbDoc, ...guncellenecekVeri });
      }
    } else {
      await mariaDbBelgeKaydet('siparisler', siparisKimligi, guncellenecekVeri);
    }
  } catch (hata) {
    console.warn('MariaDB sipariş iptal güncelleme hatası:', hata);
  }

  // 4. Kurye kaynaklı iptalde RFC 3161 + SHA-256 zaman damgalı hukuki delil kaydı
  if (iptalKaynagi === 'kurye') {
    const damgaKod = String(
      referansSiparis?.siparis_kodu || referansSiparis?.siparisKodu || referansSiparis?.id || siparisKimligi
    );
    kuryeIptalBeyaniDamgala({
      siparisKodu: damgaKod,
      kuryeId: String(kuryeBilgi?.kuryeId || referansSiparis?.kurye_id || ''),
      kuryeAdSoyad: String(kuryeBilgi?.kuryeAdi || referansSiparis?.kurye_adi || 'Kurye'),
      kuryeTelefon: String(kuryeBilgi?.kuryeTelefon || referansSiparis?.kurye_telefon || ''),
      gerekce: gerekceBaslik,
      detayNot,
      kaynak: 'siparisler'
    }).catch((err) => {
      console.warn('Kurye iptal hukuki damga uyarısı:', err);
    });
  }

  // 4.5. Kuryeye atanmış sipariş iptal edildiyse kuryenin 'yolda' / 'siparis_id' bilgisini hemen sıfırla
  const ilgiliKuryeId = String(kuryeBilgi?.kuryeId || referansSiparis?.kurye_id || '').trim();
  if (ilgiliKuryeId) {
    await kuryeSiparisSonrasiDurumSifirla(ilgiliKuryeId, arsivBelgeId);
  }

  // 5. Patron Bildirimi Ekle
  patronBildirimiEkle(
    'iade_talebi',
    'Sipariş İptal Edildi ⚠️',
    `#${(referansSiparis?.siparis_kodu || siparisKimligi).substring(0, 10)} nolu sipariş (${iptalKaynagi}) tarafından iptal edildi. Gerekçe: ${gerekceBaslik}`
  );

  // 6. Global olay tetikle
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent('afyon_siparis_durum_degisti', {
        detail: {
          siparisKimligi: referansSiparis?.id || siparisKimligi,
          siparisKodu: referansSiparis?.siparis_kodu || siparisKimligi,
          durum: 'iptal_edildi',
          asama: 'iptal',
          iptal_kaynagi: iptalKaynagi
        }
      })
    );
  }

  return true;
}
