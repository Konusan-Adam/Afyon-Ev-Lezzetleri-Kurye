import { KomisyonAyarTipi, KuryeAyarlari } from '@/src/veritabani/VeriTipleri';
import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonGetir
} from '@/src/veritabani/MariaDbIstemcisi';
import { kuryeAyarlariniGetir } from '@/src/MalzemeCekmeceleri/useKuryeAyarlari';
import {
  AyrilmisSiparisTutarlari,
  siparisTutarlariniAyristir
} from './TeslimatHakedisHesaplayici';
import {
  oturumKuryeBakiyesiniSenkronizeEt,
  yerelHakedisHareketiKaydet,
  yerelTamamlananSiparisKaydet
} from './YerelHakedisDeposu';

export interface TamamlananSiparisKayitGirdisi {
  siparis: any;
  kaynakKoleksiyon: 'siparisler' | 'sube_siparisleri';
  dogrulamaYontemi?: 'pin' | 'qr';
  oncekiDurum?: string;
  kuryeId?: string;
  kuryeAdi?: string;
  kuryeTelefon?: string;
}

export async function tabanKuryeUcretiniGetir(): Promise<number> {
  const yerelTaban = Number(kuryeAyarlariniGetir().taban_ucret) || 35;
  const genelAyar = await mariaDbBelgeGetir<KuryeAyarlari>('genel_ayarlar', 'genel_ayarlar');
  if (genelAyar && Number(genelAyar.taban_ucret) > 0) {
    return Number(genelAyar.taban_ucret);
  }
  const kuryeAyar = await mariaDbBelgeGetir<KuryeAyarlari>('kurye_ayarlari', 'genel_ayarlar');
  if (kuryeAyar && Number(kuryeAyar.taban_ucret) > 0) {
    return Number(kuryeAyar.taban_ucret);
  }
  return yerelTaban;
}

export async function komisyonAyarlariniGuvenliGetir(): Promise<KomisyonAyarTipi[]> {
  return await mariaDbKoleksiyonGetir<KomisyonAyarTipi>('komisyon_ayarlari', 200);
}

async function gercekKuryeBilgisiniCoz(
  hamKuryeId: string,
  kuryeTelefon: string
): Promise<{ kuryeId: string; kullanici: any | null }> {
  const temizId = String(hamKuryeId || '').trim();
  if (temizId) {
    const dogrudan = await mariaDbBelgeGetir<any>('kullanicilar', temizId);
    if (dogrudan) {
      return { kuryeId: String(dogrudan.id || dogrudan.kimlik || temizId), kullanici: dogrudan };
    }
  }

  const telRakam = String(kuryeTelefon || temizId || '').replace(/\D/g, '');
  if (telRakam.length >= 10) {
    const son10 = telRakam.slice(-10);
    const standartTelId = `tel_0${son10}`;
    if (standartTelId !== temizId) {
      const telKayit = await mariaDbBelgeGetir<any>('kullanicilar', standartTelId);
      if (telKayit) {
        return { kuryeId: String(telKayit.id || telKayit.kimlik || standartTelId), kullanici: telKayit };
      }
    }
    return { kuryeId: temizId || standartTelId, kullanici: null };
  }

  return { kuryeId: temizId, kullanici: null };
}

async function kuryeBakiyesiniGuncelle(
  kuryeId: string,
  eklenenKuryePayi: number,
  mevcutKullanici?: any | null
): Promise<void> {
  if (!kuryeId) return;
  const tutar = Math.round(Math.max(0, eklenenKuryePayi) * 100) / 100;

  const kullanici =
    mevcutKullanici !== undefined
      ? mevcutKullanici
      : await mariaDbBelgeGetir<any>('kullanicilar', kuryeId);
  const canliKurye = await mariaDbBelgeGetir<any>('kuryeler', kuryeId);
  const hedef = kullanici || canliKurye;

  const yeniBakiye = Math.round(((Number(hedef?.bakiye) || 0) + tutar) * 100) / 100;
  const yeniToplamTeslimat = (Number(hedef?.toplam_teslimat) || 0) + 1;

  if (kullanici) {
    await mariaDbBelgeKaydet('kullanicilar', kuryeId, {
      bakiye: yeniBakiye,
      toplam_teslimat: yeniToplamTeslimat,
      tamamlanan_siparis: yeniToplamTeslimat
    });
  }

  if (canliKurye) {
    await mariaDbBelgeKaydet('kuryeler', kuryeId, {
      bakiye: Math.round(((Number(canliKurye.bakiye) || 0) + tutar) * 100) / 100,
      toplam_teslimat: (Number(canliKurye.toplam_teslimat) || 0) + 1,
      tamamlanan_siparis: (Number(canliKurye.tamamlanan_siparis) || 0) + 1
    });
  }

  oturumKuryeBakiyesiniSenkronizeEt(kuryeId, yeniBakiye, yeniToplamTeslimat);
}

export async function tamamlananSiparisVeHakedisKaydet(
  girdi: TamamlananSiparisKayitGirdisi
): Promise<{ ayrilmis: AyrilmisSiparisTutarlari; tamamlananBelge: Record<string, any> }> {
  const { siparis, kaynakKoleksiyon, dogrulamaYontemi = 'pin', oncekiDurum } = girdi;
  const komisyonAyarlari = await komisyonAyarlariniGuvenliGetir();
  const tabanKuryeUcreti = await tabanKuryeUcretiniGetir();

  const ayrilmis = siparisTutarlariniAyristir(siparis, komisyonAyarlari, tabanKuryeUcreti);
  const simdiIso = new Date().toISOString();
  const belgeId = String(siparis?.id || siparis?.siparis_kodu || siparis?.siparisKodu || `sip_${Date.now()}`);
  const siparisKodu = String(siparis?.siparis_kodu || siparis?.siparisKodu || belgeId);
  const hamKuryeId = String(girdi.kuryeId || siparis?.kurye_id || '').trim();
  const kuryeAdi = String(girdi.kuryeAdi || siparis?.kurye_adi || 'Kurye');
  const kuryeTelefon = String(girdi.kuryeTelefon || siparis?.kurye_telefon || '');
  const cozulmusKurye = hamKuryeId || kuryeTelefon
    ? await gercekKuryeBilgisiniCoz(hamKuryeId, kuryeTelefon)
    : { kuryeId: '', kullanici: null };
  const kuryeId = cozulmusKurye.kuryeId;
  const mutfakId = String(siparis?.mutfak_id || siparis?.mutfakId || '').trim();
  const mutfakAdi = String(siparis?.mutfak_adi || siparis?.mutfakAdi || '');
  const subeId = String(siparis?.sube_id || siparis?.subeId || '').trim();
  const subeAdi = String(siparis?.sube_adi || '');

  const tamamlananBelge: Record<string, any> = {
    ...siparis,
    id: belgeId,
    siparis_id: belgeId,
    siparis_kodu: siparisKodu,
    siparisKodu,
    kaynak_koleksiyon: kaynakKoleksiyon,
    asama: 'teslim_edildi',
    durum: 'teslim_edildi',
    teslim_edildi_mi: true,
    tamamlandi_mi: true,
    dogrulama_yontemi: dogrulamaYontemi,
    kurye_id: kuryeId,
    kurye_adi: kuryeAdi,
    kurye_telefon: kuryeTelefon,
    teslim_tarihi: simdiIso,
    tamamlanma_tarihi: simdiIso,
    teslimTarihi: simdiIso,
    toplam_tutar: ayrilmis.toplamTutar,
    urun_tutari: ayrilmis.urunTutari,
    teslimat_ucreti: ayrilmis.teslimatUcreti,
    kurye_payi: ayrilmis.kuryePayi,
    kurye_ucreti: ayrilmis.kuryePayi,
    komisyon_orani: ayrilmis.komisyonOrani,
    komisyon_tutari: ayrilmis.komisyonTutari,
    platform_bedeli: ayrilmis.platformBedeli,
    net_hakedis: ayrilmis.netHakedis
  };

  // Önce MariaDB tamamlanan_siparisler arşivine yaz ve "basarili" cevabını doğrula
  const arsivKayitBasarili = await mariaDbBelgeKaydet(
    'tamamlanan_siparisler',
    belgeId,
    tamamlananBelge,
    true
  );

  if (!arsivKayitBasarili) {
    throw new Error(
      'Sipariş MariaDB tamamlanan_siparisler arşivine yazılamadı. Bağlantıyı kontrol edip tekrar deneyiniz.'
    );
  }

  yerelTamamlananSiparisKaydet(tamamlananBelge);

  if (kuryeId) {
    const kuryeHareketId = `hakedis_kurye_${belgeId}`;
    const kuryeHareketi = {
      id: kuryeHareketId,
      hareket_id: kuryeHareketId,
      rol: 'kurye',
      rol_tipi: 'kurye',
      tip: 'teslimat_kazanci',
      yon: 'alacak',
      durum: 'tamamlandi',
      siparis_id: belgeId,
      siparis_kodu: siparisKodu,
      kaynak_koleksiyon: kaynakKoleksiyon,
      alici_id: kuryeId,
      kurye_id: kuryeId,
      kurye_adi: kuryeAdi,
      mutfak_id: mutfakId,
      sube_id: subeId,
      tutar: ayrilmis.kuryePayi,
      net_tutar: ayrilmis.kuryePayi,
      kurye_payi: ayrilmis.kuryePayi,
      kurye_ucreti: ayrilmis.kuryePayi,
      teslimat_ucreti: ayrilmis.teslimatUcreti,
      urun_tutari: ayrilmis.urunTutari,
      toplam_tutar: ayrilmis.toplamTutar,
      komisyon_tutari: ayrilmis.komisyonTutari,
      platform_bedeli: ayrilmis.platformBedeli,
      net_hakedis: ayrilmis.netHakedis,
      aciklama: `#${siparisKodu} teslimatı kurye payı`,
      tarih: simdiIso,
      olusturma_tarihi: simdiIso
    };
    yerelHakedisHareketiKaydet(kuryeHareketi);
    await mariaDbBelgeKaydet('hakedis_hareketleri', kuryeHareketId, kuryeHareketi, true);
  }

  if (mutfakId || subeId) {
    const mutfakHareketId = `hakedis_mutfak_${belgeId}`;
    const mutfakHareketi = {
      id: mutfakHareketId,
      hareket_id: mutfakHareketId,
      rol: subeId ? 'sube' : 'mutfak',
      rol_tipi: subeId ? 'sube' : 'mutfak',
      tip: 'siparis_hakedisi',
      yon: 'alacak',
      durum: 'tamamlandi',
      siparis_id: belgeId,
      siparis_kodu: siparisKodu,
      kaynak_koleksiyon: kaynakKoleksiyon,
      alici_id: mutfakId || subeId,
      mutfak_id: mutfakId,
      mutfak_adi: mutfakAdi,
      sube_id: subeId,
      sube_adi: subeAdi,
      kurye_id: kuryeId,
      tutar: ayrilmis.netHakedis,
      net_tutar: ayrilmis.netHakedis,
      urun_tutari: ayrilmis.urunTutari,
      teslimat_ucreti: ayrilmis.teslimatUcreti,
      toplam_tutar: ayrilmis.toplamTutar,
      komisyon_orani: ayrilmis.komisyonOrani,
      komisyon_tutari: ayrilmis.komisyonTutari,
      platform_bedeli: ayrilmis.platformBedeli,
      net_hakedis: ayrilmis.netHakedis,
      kurye_payi: ayrilmis.kuryePayi,
      aciklama: `#${siparisKodu} ürün net hakedişi (teslimat ücreti hariç)`,
      tarih: simdiIso,
      olusturma_tarihi: simdiIso
    };
    yerelHakedisHareketiKaydet(mutfakHareketi);
    await mariaDbBelgeKaydet('hakedis_hareketleri', mutfakHareketId, mutfakHareketi, true);
  }

  const zatenTeslimEdilmisti =
    String(oncekiDurum || '').toLowerCase() === 'teslim_edildi';
  if (!zatenTeslimEdilmisti && kuryeId) {
    await kuryeBakiyesiniGuncelle(kuryeId, ayrilmis.kuryePayi, cozulmusKurye.kullanici);
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('afyon_hakedis_guncellendi'));
  }

  return { ayrilmis, tamamlananBelge };
}
