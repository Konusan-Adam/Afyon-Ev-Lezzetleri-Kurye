import {
  mariaDbKoleksiyonGetir,
  mariaDbSiparisOlusturAtomik
} from '@/src/veritabani/MariaDbIstemcisi';
import { TestSiparis, TestSiparisElemani } from '@/src/veritabani/CanliVeriYardimcisi';
import { yerelSiparisKaydet } from '@/src/MalzemeCekmeceleri/useMusteriSiparisleri';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { siparisFiyatiniZirhlaDogrula } from '@/src/MalzemeCekmeceleri/GuvenlikZirhi/SiparisFiyatDogrulayici';
import { kuponuKullanildiOlarakIsaretle } from '@/src/MalzemeCekmeceleri/useKuponHesaplayici';
import { komisyonHesapla } from '@/src/MalzemeCekmeceleri/komisyonServisi';
import { KomisyonAyarTipi } from '@/src/veritabani/VeriTipleri';

export interface YeniSiparisGirdisi {
  musteriId: string;
  musteriAdi?: string;
  musteriTelefon?: string;
  misafirMi?: boolean;
  teslimatAdresiMetni?: string;
  mutfakId: string;
  elemanlar: TestSiparisElemani[];
  toplamTutar: number;
  teslimatUcreti: number;
  kuponKodu?: string;
  kuponIndirimTutari?: number;
  odemeYontemi: 'kapida_nakit' | 'kapida_kart' | 'online_cuzdan';
  tahminiTeslimat?: string;
  adresNotu?: string;
}

export async function veritabaninaSiparisOlustur(
  girdi: YeniSiparisGirdisi
): Promise<TestSiparis | null> {
  const kuponIndirimi = Number(girdi.kuponIndirimTutari) || 0;

  // Komisyon Hesaplama (Yalnızca teslimat ücreti hariç ürün tutarı üzerinden)
  const baslangicUrunTutari = Math.max(
    0,
    Math.round((Number(girdi.toplamTutar) - Number(girdi.teslimatUcreti || 0)) * 100) / 100
  );
  let komisyonDetaylari = {
    urunTutari: baslangicUrunTutari,
    teslimatUcreti: Number(girdi.teslimatUcreti) || 0,
    komisyonOrani: 0,
    komisyonTutari: 0,
    platformBedeli: 0,
    netHakedis: baslangicUrunTutari
  };
  try {
    const komisyonAyarlari = await mariaDbKoleksiyonGetir<KomisyonAyarTipi>(
      'komisyon_ayarlari',
      100,
      { yetkiliMi: false }
    );
    komisyonDetaylari = komisyonHesapla(
      girdi.toplamTutar,
      komisyonAyarlari,
      girdi.mutfakId,
      girdi.teslimatUcreti
    );
  } catch (err) {
    console.warn('Komisyon ayarları okunamadı, varsayılan ürün tutarı kullanılıyor:', err);
  }

  // 🛡️ Güvenlik Zırhı: Fiyat Manipülasyon Kontrolü (Kupon İndirimi Dahil)
  const dogrulama = siparisFiyatiniZirhlaDogrula(
    girdi.elemanlar,
    girdi.toplamTutar,
    girdi.teslimatUcreti,
    kuponIndirimi
  );
  if (!dogrulama.guvenliMi) {
    console.error('[GÜVENLİK ENGELİ]:', dogrulama.hataMesaji);
    throw new Error(dogrulama.hataMesaji || 'Güvenlik hatası: Tutar uyuşmazlığı');
  }

  const siparisKodu = 'AFY-' + Math.floor(100000 + Math.random() * 900000);
  const siparisId = 'sip_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
  // 🔐 Kalıcı 4 Haneli Güvenlik PIN Kodu (Müşteri & Kurye Doğrulama Kilidi)
  const pinKodu = String(Math.floor(1000 + Math.random() * 9000));
  const kesinUrunTutari = Math.max(
    0,
    Math.round((dogrulama.hesaplananToplam - Number(girdi.teslimatUcreti || 0)) * 100) / 100
  );

  const yeniSiparisKaydi: TestSiparis = {
    id: siparisId,
    siparisKodu,
    siparis_kodu: siparisKodu,
    pinKodu,
    pin_kodu: pinKodu,
    teslimat_kodu: pinKodu,
    musteri_id: girdi.musteriId,
    musteri_adi: girdi.musteriAdi || 'Müşteri',
    musteri_telefon: girdi.musteriTelefon || '',
    misafir_mi: girdi.misafirMi || false,
    teslimat_adresi_metni: girdi.teslimatAdresiMetni || '',
    mutfak_id: girdi.mutfakId,
    durum: 'beklemede',
    durum_aciklamasi: 'Sipariş alındı, mutfağın onaylaması bekleniyor.',
    elemanlar: girdi.elemanlar,
    toplam_tutar: dogrulama.hesaplananToplam,
    tutar: dogrulama.hesaplananToplam,
    toplamTutar: dogrulama.hesaplananToplam,
    urun_tutari: kesinUrunTutari,
    teslimat_ucreti: girdi.teslimatUcreti,
    kurye_payi: Number(girdi.teslimatUcreti) || 0,
    kurye_ucreti: Number(girdi.teslimatUcreti) || 0,
    kupon_kodu: girdi.kuponKodu || '',
    kupon_indirimi: kuponIndirimi,
    komisyon_orani: komisyonDetaylari.komisyonOrani,
    komisyon_tutari: komisyonDetaylari.komisyonTutari,
    platform_bedeli: komisyonDetaylari.platformBedeli,
    net_hakedis: komisyonDetaylari.netHakedis,
    odeme_yontemi: girdi.odemeYontemi,
    olusturma_tarihi:
      new Date().toLocaleDateString('tr-TR') +
      ' ' +
      new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
    tahmini_teslimat: girdi.tahminiTeslimat || '40-50 dk'
  };

  // 1. Önce PHP API stok kilitlemeli atomik sipariş ucuna gönder (X-Api-Key gönderilmez)
  const atomikSonuc = await mariaDbSiparisOlusturAtomik(yeniSiparisKaydi, {
    yetkiliMi: false
  });
  if (!atomikSonuc.basarili) {
    throw new Error(atomikSonuc.mesaj || 'Stok kilitleme sırasında sipariş oluşturulamadı.');
  }

  // 2. Atomik kayıt onaylandıktan sonra yerel depoya kaydet ve canlı olayları yayınla
  yerelSiparisKaydet(yeniSiparisKaydi);

  if (girdi.kuponKodu) {
    kuponuKullanildiOlarakIsaretle(girdi.kuponKodu, girdi.musteriTelefon);
  }

  // 🔔 Patron Masasına Canlı Bildirim & Ses Gönder
  patronBildirimiEkle(
    'yeni_siparis',
    'Yeni Sipariş Alındı! 🛍️',
    `#${siparisKodu} nolu ${girdi.toplamTutar} ₺ tutarındaki sipariş mutfağa iletildi. Müşteri: ${yeniSiparisKaydi.musteri_adi}`,
    yeniSiparisKaydi.id
  );

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afyon_siparis_eklendi', { detail: yeniSiparisKaydi }));
    window.dispatchEvent(new CustomEvent('afyon_yeni_mutfak_siparisi', { detail: yeniSiparisKaydi }));
    window.dispatchEvent(
      new CustomEvent('afyon_siparis_durum_degisti', {
        detail: { siparisKimligi: yeniSiparisKaydi.id, durum: 'beklemede' }
      })
    );
  }

  return yeniSiparisKaydi;
}
