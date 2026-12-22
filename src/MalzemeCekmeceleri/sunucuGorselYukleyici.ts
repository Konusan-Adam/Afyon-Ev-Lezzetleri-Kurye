/**
 * Afyon Ev Lezzetleri — Sunucu Görsel Yükleyici Servisi
 * Bu servis, seçilen görselleri istemci tarafında WebP formatına sıkıştırıp
 * Abi'nin cPanel sunucusuna (yedek.pazarafyon.com.tr/yukle.php) doğrudan FormData ile POST eder.
 * Ağ engeli durumunda yerel /api/gorsel-yukle köprüsü üzerinden iletir.
 * uploads/yemekler/ ve uploads/kategoriler/ klasör mimarisini tam destekler.
 */

export type GorselKlasorTipi = 'yemekler' | 'kategoriler' | 'afisler' | 'mutfaklar' | 'belgeler';

export interface YuklemeSonucu {
  basarili: boolean;
  url?: string;
  klasor?: string;
  dosyaAdi?: string;
  hata?: string;
}

/**
 * Dosyanın bir görsel olup olmadığını MIME veya uzantıdan doğrular.
 */
function dosyaGorselMi(dosya: File): boolean {
  if (dosya.type && dosya.type.startsWith('image/')) return true;
  const isim = (dosya.name || '').toLowerCase();
  return /\.(jpe?g|png|webp|gif|bmp|heic|heif|avif)$/i.test(isim);
}

/**
 * Görsel URL'sini tarayıcıda SSL ve karma içerik sorunlarına takılmadan
 * güvenli bir şekilde görüntülenecek yerel köprüye veya orijinal adrese dönüştürür.
 */
export function gorselUrlGuvenliYap(url?: string): string {
  if (!url) return '';
  const temizUrl = url.trim();
  if (temizUrl.startsWith('data:image/') || temizUrl.startsWith('blob:')) {
    return temizUrl;
  }
  // Doğrudan cPanel üzerinden HTTPS ile servis et (Proxy redirect engellerini aşar)
  if (temizUrl.includes('yedek.pazarafyon.com.tr/')) {
    return temizUrl.replace('http://', 'https://');
  }
  return temizUrl;
}

function tuvaldenGorselUret(
  resim: HTMLImageElement,
  maxBoyut: number,
  kalite: number,
  klasor: GorselKlasorTipi
): Promise<{ blob: Blob; veriUrl: string; dosyaAdi: string } | null> {
  return new Promise((resolve) => {
    let genislik = resim.naturalWidth || resim.width;
    let yukseklik = resim.naturalHeight || resim.height;
    if (!genislik || !yukseklik) {
      resolve(null);
      return;
    }

    if (genislik > maxBoyut || yukseklik > maxBoyut) {
      if (genislik > yukseklik) {
        yukseklik = Math.max(1, Math.round((yukseklik * maxBoyut) / genislik));
        genislik = maxBoyut;
      } else {
        genislik = Math.max(1, Math.round((genislik * maxBoyut) / yukseklik));
        yukseklik = maxBoyut;
      }
    }

    const tuval = document.createElement('canvas');
    tuval.width = genislik;
    tuval.height = yukseklik;
    const ctx = tuval.getContext('2d');
    if (!ctx) {
      resolve(null);
      return;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(resim, 0, 0, genislik, yukseklik);

    const webpUrl = tuval.toDataURL('image/webp', kalite);
    const webpDestekli = webpUrl.startsWith('data:image/webp');
    const mimeTuru = webpDestekli ? 'image/webp' : 'image/jpeg';
    const uzanti = webpDestekli ? 'webp' : 'jpg';
    const veriUrl = webpDestekli ? webpUrl : tuval.toDataURL('image/jpeg', kalite);
    const optimizeDosyaAdi = `afyon_${klasor}_${Date.now()}.${uzanti}`;

    tuval.toBlob(
      (blob) => {
        if (blob) {
          resolve({ blob, veriUrl, dosyaAdi: optimizeDosyaAdi });
        } else {
          resolve(null);
        }
      },
      mimeTuru,
      kalite
    );
  });
}

async function resmiYukleVeOptimizeEt(
  dosya: File,
  klasor: GorselKlasorTipi
): Promise<{ blob: Blob; veriUrl: string; dosyaAdi: string } | null> {
  const nesneUrl = typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(dosya) : '';

  const resimAc = (kaynak: string) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      const resim = new Image();
      resim.onload = () => resolve(resim);
      resim.onerror = () => resolve(null);
      resim.src = kaynak;
    });

  try {
    let resim: HTMLImageElement | null = nesneUrl ? await resimAc(nesneUrl) : null;
    if (!resim) {
      const dataUrl = await new Promise<string | null>((resolve) => {
        const okuyucu = new FileReader();
        okuyucu.onload = (e) => resolve((e.target?.result as string) || null);
        okuyucu.onerror = () => resolve(null);
        okuyucu.readAsDataURL(dosya);
      });
      if (dataUrl) {
        resim = await resimAc(dataUrl);
      }
    }
    if (!resim) return null;

    const ilkMax = klasor === 'afisler' ? 1200 : 800;
    let sonuc = await tuvaldenGorselUret(resim, ilkMax, 0.78, klasor);
    if (sonuc && sonuc.veriUrl.length > 180000) {
      const kucukSonuc = await tuvaldenGorselUret(resim, 600, 0.65, klasor);
      if (kucukSonuc) {
        sonuc = kucukSonuc;
      }
    }
    return sonuc;
  } finally {
    if (nesneUrl && URL.revokeObjectURL) {
      URL.revokeObjectURL(nesneUrl);
    }
  }
}

/**
 * Görseli istemci tarafında optimize edip doğrudan cPanel sunucusuna aktarır.
 */
export async function sunucuyaGorselYukle(
  dosya: File,
  klasor: GorselKlasorTipi = 'yemekler'
): Promise<YuklemeSonucu> {
  if (!dosyaGorselMi(dosya)) {
    return { basarili: false, hata: 'Lütfen geçerli bir görsel dosyası seçin (PNG, JPG, WEBP).' };
  }

  const optimizasyonSonucu = await resmiYukleVeOptimizeEt(dosya, klasor);
  const yuklenecekDosya = optimizasyonSonucu?.blob || dosya;
  const nihaiDosyaAdi = optimizasyonSonucu?.dosyaAdi || `afyon_${klasor}_${Date.now()}_${dosya.name || 'belge.jpg'}`;
  const base64Verisi = optimizasyonSonucu?.veriUrl;

  // 1. ÖNCELİK: Doğrudan sunucuya POST (15 saniye zaman aşımı korumalı)
  const kontrolcu = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const zamanlayici = kontrolcu ? setTimeout(() => kontrolcu.abort(), 15000) : null;
  try {
    const formVerisi = new FormData();
    formVerisi.append('dosya', yuklenecekDosya, nihaiDosyaAdi);
    formVerisi.append('klasor', klasor);

    const dogrudanYanit = await fetch('https://yedek.pazarafyon.com.tr/yukle.php', {
      method: 'POST',
      body: formVerisi,
      ...(kontrolcu ? { signal: kontrolcu.signal } : {})
    });

    if (dogrudanYanit.ok) {
      const ayrilmis = await dogrudanYanit.json();
      const basarili = (ayrilmis.basarili === true || ayrilmis.durum === 'basarili') && ayrilmis.url;
      if (basarili) {
        return {
          basarili: true,
          url: ayrilmis.url,
          klasor: ayrilmis.klasor || klasor,
          dosyaAdi: ayrilmis.dosyaAdi || nihaiDosyaAdi,
        };
      }
    }
  } catch (dogrudanHata) {
    console.warn('Doğrudan sunucu yüklemesi başarısız, yedek deneniyor:', dogrudanHata);
  } finally {
    if (zamanlayici) clearTimeout(zamanlayici);
  }

  // 2. YÖNTEM: Yerel Express Köprüsü (/api/gorsel-yukle) — APK içinde yerel sunucu olmadığından atlanır
  const androidApkIcinde =
    typeof window !== 'undefined' &&
    (Boolean((window as any).AfyonKuryeAndroid) ||
      window.location?.hostname === 'appassets.androidplatform.net');

  if (base64Verisi && !androidApkIcinde) {
    try {
      const kopruYaniti = await fetch('/api/gorsel-yukle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          resimBase64: base64Verisi,
          dosyaAdi: nihaiDosyaAdi,
          klasor,
        }),
      });

      if (kopruYaniti.ok) {
        const kopruJson = await kopruYaniti.json();
        const basarili = (kopruJson.basarili === true || kopruJson.durum === 'basarili') && (kopruJson.url || kopruJson.yerelUrl);
        if (basarili) {
          return {
            basarili: true,
            url: kopruJson.url || kopruJson.yerelUrl,
            klasor: kopruJson.klasor || klasor,
            dosyaAdi: kopruJson.dosyaAdi || nihaiDosyaAdi,
          };
        }
      }
    } catch (kopruHatasi) {
      console.warn('Yerel köprü üzerinden aktarım başarısız oldu:', kopruHatasi);
    }
  }

  // 3. YEDEK: Sunucuya ulaşılamazsa sıkıştırılmış Base64 veri URL'si kullan
  if (base64Verisi) {
    return {
      basarili: true,
      url: base64Verisi,
      klasor,
      dosyaAdi: nihaiDosyaAdi,
    };
  }

  return {
    basarili: false,
    hata: 'Görsel işlenemedi. Lütfen geçerli bir resim dosyası seçin (PNG, JPG, WEBP).',
  };
}
