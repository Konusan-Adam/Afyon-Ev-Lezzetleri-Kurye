import {
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbSorgula
} from '@/src/veritabani/MariaDbIstemcisi';
import { patronBildirimiEkle } from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';
import { yerelSiparisDurumGuncelle, yerelSiparisleriGetir } from '@/src/MalzemeCekmeceleri/useMusteriSiparisleri';
import { kuryeTeslimZiliCal } from '@/src/MalzemeCekmeceleri/KuryeTeslimZili';
import { hukukiDelilDamgala } from '@/src/MalzemeCekmeceleri/HukukVeSozlesmeler/hukukiDelilServisi';
import { tamamlananSiparisVeHakedisKaydet } from './TamamlananSiparisServisi';
import {
  kuryeDurumuYoldaYap,
  kuryeSiparisSonrasiDurumSifirla
} from './kuryeKonumGonderici';

async function siparisiHedefliBul(siparisAnahtari: string): Promise<any[]> {
  const dogrudan = await mariaDbBelgeGetir<any>('siparisler', siparisAnahtari);
  if (dogrudan) return [dogrudan];

  const kodIle = await mariaDbSorgula<any>('siparisler', {
    alan: 'siparis_kodu',
    deger: siparisAnahtari,
    maks: 3
  });
  if (kodIle.length > 0) return kodIle;

  return mariaDbSorgula<any>('siparisler', {
    alan: 'siparisKodu',
    deger: siparisAnahtari,
    maks: 3
  });
}

export async function kuryePaketiUzerineAl(
  siparisId: string,
  kuryeId: string,
  kuryeAdi: string,
  kuryeTelefonParam: string = '',
  tahminiDakika: number = 15
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    // 🛡️ Tekil belge okuması: Tüm kullanıcıları çekmek yerine sadece ilgili kuryeyi oku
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
          'Belgelerinizi yükleyip Patron onayını almadan paket alamazsınız. Lütfen "Belgelerim" alanından eksik evraklarınızı tamamlayın.'
      };
    }

    const bulunanlar = await siparisiHedefliBul(siparisId);
    const siparis = bulunanlar[0];
    if (!siparis) return { basarili: false, mesaj: 'Sipariş bulunamadı.' };

    const durum = (siparis.durum || '').toLowerCase();
    const asama = (siparis.asama || '').toLowerCase();
    const mutfakPaketlediMi =
      durum === 'paketlendi' ||
      durum === 'teslime_hazir' ||
      durum === 'yolda' ||
      durum === 'kuryede' ||
      asama === 'paketlendi' ||
      asama === 'kurye_geliyor' ||
      asama === 'kuryede';

    if (!mutfakPaketlediMi) {
      return {
        basarili: false,
        mesaj: 'HATA: Mutfak henüz "Kurye Gelsin (Paketle)" butonuna basmadı! Mutfak onaylamadan kurye bu paketi alamaz.'
      };
    }

    if (siparis.kurye_id && siparis.kurye_id !== kuryeId) {
      return { basarili: false, mesaj: 'Bu paket az önce başka bir kurye tarafından alındı!' };
    }

    const kuryeTelefon = String(kuryeTelefonParam || kuryeKaydi?.telefon || '').trim();
    const gecerliTahminiDakika = Number(tahminiDakika) > 0 ? Number(tahminiDakika) : 15;
    const aciklamaMetni = `Kurye (${kuryeAdi}) paketi almak için yola çıktı. 5 dakika içinde teslim alması gerekmektedir!`;

    const kuryeAtamaAlanlari = {
      kurye_id: kuryeId,
      kurye_adi: kuryeAdi,
      kurye_telefon: kuryeTelefon,
      kurye_tahmini_dakika: gecerliTahminiDakika,
      asama: 'kurye_geliyor',
      kurye_alis_zamani: Date.now(),
      kurye_teslim_aldi_mi: false
    };

    yerelSiparisDurumGuncelle(siparis.id || siparisId, 'paketlendi', aciklamaMetni, kuryeAtamaAlanlari);
    if (siparis.siparis_kodu) {
      yerelSiparisDurumGuncelle(siparis.siparis_kodu, 'paketlendi', aciklamaMetni, kuryeAtamaAlanlari);
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afyon_siparis_durum_degisti', {
          detail: {
            siparisKimligi: siparis.id || siparisId,
            durum: 'paketlendi',
            ...kuryeAtamaAlanlari
          }
        })
      );
    }

    const kayit = await mariaDbBelgeKaydet('siparisler', siparis.id || siparisId, {
      ...siparis,
      ...kuryeAtamaAlanlari,
      durum: 'paketlendi',
      durumAciklamasi: aciklamaMetni,
      durum_aciklamasi: aciklamaMetni
    });

    patronBildirimiEkle(
      'siparis_durumu',
      'Kurye Yola Çıktı! 🛵',
      `Kurye ${kuryeAdi}, #${siparis.siparis_kodu || siparis.id} nolu paketi almak için mutfağa doğru yola çıktı. (5 dk süre başladı)`,
      siparis.id
    );

    if (kayit) {
      const hedefKod = String(siparis.siparis_kodu || siparis.siparisKodu || siparis.id || siparisId);
      hukukiDelilDamgala({
        sozlesmeTuru: 'kurye_paket_teslim_alma',
        sozlesmeVersiyonu: '1.0.0',
        islemTuru: 'ozel_onay',
        onaylandiMi: true,
        ilgiliKayitId: hedefKod,
        kullaniciKimlik: kuryeId,
        kullaniciTelefon: kuryeTelefon,
        kullaniciAdSoyad: kuryeAdi,
        ekDetay: {
          adim: 'paketi_uzerine_alma',
          kaynak: 'siparisler',
          tahminiDakika: gecerliTahminiDakika
        }
      }).catch((err) => {
        console.warn('Paket üzerine alma hukuki damga uyarısı:', err);
      });
    }

    return kayit
      ? { basarili: true, mesaj: 'Paket üzerinize kilitlendi! 5 dakika içinde mutfaktan teslim almanız gerekmektedir.' }
      : { basarili: false, mesaj: 'Kayıt sırasında hata oluştu.' };
  } catch {
    return { basarili: false, mesaj: 'Bağlantı hatası oluştu.' };
  }
}

export async function kuryePaketiTeslimAldi(
  siparisId: string,
  kuryeId: string
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    const bulunanlar = await siparisiHedefliBul(siparisId);
    const siparis = bulunanlar[0];
    if (!siparis) return { basarili: false, mesaj: 'Sipariş bulunamadı.' };

    const mutfakTeslimEttiMi =
      siparis.durum === 'yolda' ||
      siparis.durum === 'kuryede' ||
      siparis.durum === 'teslim_edildi' ||
      siparis.asama === 'kuryede' ||
      siparis.asama === 'teslim_edildi';

    if (!mutfakTeslimEttiMi) {
      return {
        basarili: false,
        mesaj: 'HATA: Mutfak henüz "Kuryeye Teslim Edildi" onayını vermedi! Mutfak onaylamadan paketi teslim alamazsınız.'
      };
    }

    const aciklamaMetni = 'Kurye paketi mutfaktan teslim aldı, adrese doğru yola çıktı!';

    yerelSiparisDurumGuncelle(siparis.id || siparisId, 'yolda', aciklamaMetni, {
      asama: 'kuryede',
      kurye_teslim_aldi_mi: true
    });
    if (siparis.siparis_kodu) {
      yerelSiparisDurumGuncelle(siparis.siparis_kodu, 'yolda', aciklamaMetni, {
        asama: 'kuryede',
        kurye_teslim_aldi_mi: true
      });
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afyon_siparis_durum_degisti', {
          detail: { siparisKimligi: siparis.id || siparisId, durum: 'yolda', asama: 'kuryede' }
        })
      );
    }

    const kayit = await mariaDbBelgeKaydet('siparisler', siparis.id || siparisId, {
      ...siparis,
      asama: 'kuryede',
      durum: 'yolda',
      kurye_teslim_aldi_mi: true,
      teslim_aldi_zamani: Date.now(),
      durumAciklamasi: aciklamaMetni,
      durum_aciklamasi: aciklamaMetni
    });

    if (kayit && kuryeId) {
      await kuryeDurumuYoldaYap(kuryeId, String(siparis.id || siparisId));
    }

    patronBildirimiEkle(
      'siparis_durumu',
      'Paket Kurye Tarafından Teslim Alındı! 🛵',
      `Kurye, #${siparis.siparis_kodu || siparis.id} nolu paketi mutfaktan teslim aldı ve yola çıktı.`,
      siparis.id
    );

    if (kayit) {
      const hedefKod = String(siparis.siparis_kodu || siparis.siparisKodu || siparis.id || siparisId);
      hukukiDelilDamgala({
        sozlesmeTuru: 'kurye_paket_teslim_alma',
        sozlesmeVersiyonu: '1.0.0',
        islemTuru: 'ozel_onay',
        onaylandiMi: true,
        ilgiliKayitId: hedefKod,
        kullaniciKimlik: kuryeId,
        kullaniciTelefon: String(siparis.kurye_telefon || ''),
        kullaniciAdSoyad: String(siparis.kurye_adi || ''),
        ekDetay: {
          adim: 'mutfaktan_teslim_alma',
          kaynak: 'siparisler'
        }
      }).catch((err) => {
        console.warn('Mutfaktan teslim alma hukuki damga uyarısı:', err);
      });
    }

    return kayit
      ? { basarili: true, mesaj: 'Paket teslim alındı! Müşteri açık adresi ve canlı takip aktif edildi.' }
      : { basarili: false, mesaj: 'Kayıt sırasında hata oluştu.' };
  } catch {
    return { basarili: false, mesaj: 'Bağlantı hatası oluştu.' };
  }
}

// ⏱️ 5 Dakika Kuralı Zaman Aşımı Kontrolü (Yalnızca aday paket varsa sorgular)
export async function kuryeZamanAsimiKontrolEt(onbellekPaketler?: any[]) {
  try {
    const adaylar = Array.isArray(onbellekPaketler)
      ? onbellekPaketler
      : await mariaDbSorgula<any>('siparisler', {
          alan: 'asama',
          deger: 'kurye_geliyor',
          maks: 25
        });

    const simdi = Date.now();
    const BEKLEME_SURESI_MS = 5 * 60 * 1000;

    for (const sip of adaylar) {
      if (
        sip.kurye_id &&
        sip.asama === 'kurye_geliyor' &&
        !sip.kurye_teslim_aldi_mi &&
        sip.kurye_alis_zamani &&
        simdi - sip.kurye_alis_zamani > BEKLEME_SURESI_MS
      ) {
        const guncelVeri = {
          kurye_id: null,
          kurye_adi: null,
          kurye_telefon: null,
          kurye_tahmini_dakika: null,
          asama: 'paketlendi',
          durum: 'paketlendi',
          kurye_alis_zamani: null,
          kurye_teslim_aldi_mi: false,
          durumAciklamasi: 'Kurye 5 dakika içinde teslim almadığı için sistem tarafından havuza geri düşürüldü.'
        };

        await mariaDbBelgeKaydet('siparisler', sip.id, { ...sip, ...guncelVeri });
        yerelSiparisDurumGuncelle(sip.id, 'paketlendi', guncelVeri.durumAciklamasi, guncelVeri);

        patronBildirimiEkle(
          'siparis_durumu',
          '⏱️ 5 Dakika Kuralı İhlali! Kurye Değiştirildi',
          `#${sip.siparis_kodu || sip.id} nolu paketi 5 dakika içinde teslim almayan kurye cezalandırılarak paket havuza geri düşürüldü.`,
          sip.id
        );
      }
    }
  } catch (err) {
    console.warn('Kurye zaman aşımı kontrol hatası:', err);
  }
}

export async function kuryePinDogrulaVeTeslimEt(
  siparisKodu: string,
  girilenPin: string,
  dogrulamaYontemiParam?: 'pin' | 'qr'
): Promise<{ basarili: boolean; mesaj: string }> {
  try {
    const girilenTemiz = String(girilenPin || '').trim();
    if (!girilenTemiz) {
      return { basarili: false, mesaj: 'Lütfen müşterinin 4 haneli teslimat PIN kodunu giriniz.' };
    }

    const eslesenler = await siparisiHedefliBul(siparisKodu);

    const yerelListe = yerelSiparisleriGetir();
    const yerelSiparis = yerelListe.find(
      (s: any) => s.siparisKodu === siparisKodu || s.id === siparisKodu || s.siparis_kodu === siparisKodu
    );

    const siparis =
      eslesenler.find((s) => s.pinKodu || s.pin_kodu || s.teslimat_kodu || s.pin) ||
      eslesenler[0] ||
      yerelSiparis;

    if (!siparis) {
      return { basarili: false, mesaj: 'Sipariş kaydı bulunamadı.' };
    }

    const gercekPin = String(
      siparis.pinKodu ||
        siparis.pin_kodu ||
        siparis.teslimat_kodu ||
        siparis.pin ||
        (yerelSiparis &&
          (yerelSiparis.pinKodu || (yerelSiparis as any).pin_kodu || (yerelSiparis as any).teslimat_kodu)) ||
        ''
    ).trim();

    const hedefSiparisKodu = String(
      siparis.siparisKodu || siparis.siparis_kodu || siparis.id || siparisKodu
    )
      .trim()
      .toUpperCase();

    const pinGecerli = gercekPin !== '' && gercekPin === girilenTemiz;
    const qrGecerli =
      gercekPin !== '' &&
      girilenTemiz.length >= 4 &&
      (girilenTemiz.toUpperCase().includes(hedefSiparisKodu) ||
        girilenTemiz.toUpperCase().startsWith('AFYON-TESLIMAT-')) &&
      girilenTemiz.includes(gercekPin);

    if (!pinGecerli && !qrGecerli) {
      if (girilenTemiz.length > 4) {
        return {
          basarili: false,
          mesaj: 'Geçersiz QR kodu! Bu QR bu siparişe ait değil. Lütfen müşterinin ekranındaki doğru teslimat QR kodunu okutunuz.'
        };
      }
      return {
        basarili: false,
        mesaj: 'Hatalı PIN kodu! Lütfen müşterinin ekranındaki 4 haneli PIN kodunu kontrol ediniz.'
      };
    }

    const oncekiDurum = String(siparis.durum || siparis.asama || '');
    const dogrulamaYontemi: 'pin' | 'qr' =
      dogrulamaYontemiParam || (qrGecerli && !pinGecerli ? 'qr' : 'pin');

    const { ayrilmis, tamamlananBelge } = await tamamlananSiparisVeHakedisKaydet({
      siparis,
      kaynakKoleksiyon: 'siparisler',
      dogrulamaYontemi,
      oncekiDurum,
      kuryeId: String(siparis.kurye_id || ''),
      kuryeAdi: String(siparis.kurye_adi || ''),
      kuryeTelefon: String(siparis.kurye_telefon || '')
    });

    const simdiIso = new Date().toISOString();
    const guncelVeri = {
      asama: 'teslim_edildi',
      durum: 'teslim_edildi',
      teslim_edildi_mi: true,
      tamamlandi_mi: true,
      dogrulama_yontemi: dogrulamaYontemi,
      durum_aciklamasi: 'Sipariş başarıyla teslim edildi. Afiyet olsun!',
      durumAciklamasi: 'Sipariş başarıyla teslim edildi. Afiyet olsun!',
      teslimTarihi: simdiIso,
      teslim_tarihi: simdiIso,
      tamamlanma_tarihi: simdiIso,
      sonGuncelleme: new Date().toLocaleTimeString('tr-TR'),
      guncellenme_zamani: simdiIso,
      ...(tamamlananBelge.mutfak_id || siparis.mutfak_id
        ? { mutfak_id: tamamlananBelge.mutfak_id || siparis.mutfak_id }
        : {}),
      ...(tamamlananBelge.kurye_id || siparis.kurye_id
        ? { kurye_id: tamamlananBelge.kurye_id || siparis.kurye_id }
        : {}),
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
    };

    if (eslesenler.length > 0) {
      for (const eslesme of eslesenler) {
        await mariaDbBelgeKaydet('siparisler', eslesme.id, {
          ...eslesme,
          ...guncelVeri
        });
      }
    } else {
      await mariaDbBelgeKaydet('siparisler', String(siparis.id || siparisKodu), guncelVeri);
    }

    yerelSiparisDurumGuncelle(
      siparis.id || siparisKodu,
      'teslim_edildi',
      guncelVeri.durum_aciklamasi,
      guncelVeri
    );
    if (siparis.siparis_kodu) {
      yerelSiparisDurumGuncelle(
        siparis.siparis_kodu,
        'teslim_edildi',
        guncelVeri.durum_aciklamasi,
        guncelVeri
      );
    }

    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('afyon_siparis_durum_degisti', {
          detail: {
            siparisKimligi: siparis.id || siparisKodu,
            siparisKodu: siparis.siparis_kodu || siparisKodu,
            durum: 'teslim_edildi',
            asama: 'teslim_edildi',
            teslim_edildi_mi: true,
            tamamlandi_mi: true
          }
        })
      );
    }

    const teslimEdenKuryeId = String(tamamlananBelge.kurye_id || siparis.kurye_id || '').trim();
    if (teslimEdenKuryeId) {
      await kuryeSiparisSonrasiDurumSifirla(
        teslimEdenKuryeId,
        String(siparis.id || siparisKodu)
      );
    }

    patronBildirimiEkle(
      'siparis_durumu',
      'Sipariş Teslim Edildi! 🎉',
      `#${siparis.siparis_kodu || siparisKodu} nolu sipariş kurye ${siparis.kurye_adi || ''} tarafından teslim edildi.`,
      siparis.id || siparisKodu
    );

    kuryeTeslimZiliCal(siparis.siparis_kodu || siparisKodu);

    const damgaSiparisKodu = String(siparis.siparis_kodu || siparis.siparisKodu || siparis.id || siparisKodu);

    hukukiDelilDamgala({
      sozlesmeTuru: 'teslimat_pin_qr_onayi',
      sozlesmeVersiyonu: '1.0.0',
      islemTuru: 'teslimat',
      onaylandiMi: true,
      ilgiliKayitId: damgaSiparisKodu,
      kullaniciKimlik: String(siparis.kurye_id || ''),
      kullaniciTelefon: String(siparis.kurye_telefon || ''),
      kullaniciAdSoyad: String(siparis.kurye_adi || ''),
      ekDetay: {
        dogrulamaYontemi,
        kuryeId: String(siparis.kurye_id || ''),
        tutar: ayrilmis.toplamTutar,
        urunTutari: ayrilmis.urunTutari,
        teslimatUcreti: ayrilmis.teslimatUcreti,
        kuryePayi: ayrilmis.kuryePayi,
        komisyonTutari: ayrilmis.komisyonTutari,
        netHakedis: ayrilmis.netHakedis,
        kaynak: 'siparisler'
      }
    }).catch((err) => {
      console.warn('Teslimat PIN/QR hukuki damga uyarısı:', err);
    });

    return {
      basarili: true,
      mesaj: `Teslimat başarıyla tamamlandı! ${ayrilmis.kuryePayi.toLocaleString('tr-TR')} ₺ kurye hakedişiniz hesabınıza eklendi.`
    };
  } catch (hata: any) {
    return { basarili: false, mesaj: hata?.message || 'Teslimat onaylanırken hata oluştu.' };
  }
}
