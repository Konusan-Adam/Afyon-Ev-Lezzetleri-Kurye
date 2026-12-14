import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router, type Request } from 'express';

const IZINLI_KLASORLER = new Set([
  'yemekler',
  'kategoriler',
  'afisler',
  'mutfaklar',
  'belgeler'
]);

const UZANTI_HARITASI: Record<string, string> = {
  'image/webp': 'webp',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/gif': 'gif',
  'image/avif': 'avif'
};

const MAKS_BAYT = 4 * 1024 * 1024;
const UZAK_YUKLEME_URL = 'https://yedek.pazarafyon.com.tr/yukle.php';
const HIZ_SINIRI_PENCERE_MS = 60_000;
const HIZ_SINIRI_MAKS_ISTEK = 20;

const ipIstekSayaclari = new Map<string, { sayac: number; sifirlamaZamani: number }>();

function istemciIpAl(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  const ham =
    typeof xff === 'string' && xff.trim() !== ''
      ? xff.split(',')[0].trim()
      : req.ip || req.socket?.remoteAddress || 'bilinmiyor';
  return ham.startsWith('::ffff:') ? ham.slice(7) : ham;
}

function hizSiniriKontrolEt(ip: string): { izinli: boolean; kalanSaniye: number } {
  const simdi = Date.now();
  if (ipIstekSayaclari.size > 500) {
    for (const [anahtar, kayit] of ipIstekSayaclari.entries()) {
      if (kayit.sifirlamaZamani <= simdi) ipIstekSayaclari.delete(anahtar);
    }
  }
  const mevcut = ipIstekSayaclari.get(ip);
  if (!mevcut || mevcut.sifirlamaZamani <= simdi) {
    ipIstekSayaclari.set(ip, { sayac: 1, sifirlamaZamani: simdi + HIZ_SINIRI_PENCERE_MS });
    return { izinli: true, kalanSaniye: 0 };
  }
  mevcut.sayac += 1;
  if (mevcut.sayac > HIZ_SINIRI_MAKS_ISTEK) {
    return {
      izinli: false,
      kalanSaniye: Math.max(1, Math.ceil((mevcut.sifirlamaZamani - simdi) / 1000))
    };
  }
  return { izinli: true, kalanSaniye: 0 };
}

function sihirliBaytlarlaGorselTuruTespitEt(tampon: Buffer): string | null {
  if (tampon.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    tampon[0] === 0x89 &&
    tampon[1] === 0x50 &&
    tampon[2] === 0x4e &&
    tampon[3] === 0x47 &&
    tampon[4] === 0x0d &&
    tampon[5] === 0x0a &&
    tampon[6] === 0x1a &&
    tampon[7] === 0x0a
  ) {
    return 'png';
  }
  // JPEG: FF D8 FF
  if (tampon[0] === 0xff && tampon[1] === 0xd8 && tampon[2] === 0xff) {
    return 'jpg';
  }
  // GIF: GIF87a / GIF89a
  if (
    tampon[0] === 0x47 &&
    tampon[1] === 0x49 &&
    tampon[2] === 0x46 &&
    tampon[3] === 0x38 &&
    (tampon[4] === 0x37 || tampon[4] === 0x39) &&
    tampon[5] === 0x61
  ) {
    return 'gif';
  }
  // WEBP: RIFF....WEBP
  if (
    tampon.subarray(0, 4).toString('ascii') === 'RIFF' &&
    tampon.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }
  // AVIF: ....ftypavif / ....ftypavis
  if (tampon.subarray(4, 8).toString('ascii') === 'ftyp') {
    const marka = tampon.subarray(8, 12).toString('ascii');
    if (marka === 'avif' || marka === 'avis') {
      return 'avif';
    }
  }
  return null;
}

export function gorselYuklemeRotasiOlustur(): Router {
  const router = Router();
  router.use(express.json({ limit: '6mb' }));

  router.post('/', async (req, res) => {
    try {
      const hizKontrol = hizSiniriKontrolEt(istemciIpAl(req));
      if (!hizKontrol.izinli) {
        res.status(429).json({
          basarili: false,
          hata: `Çok fazla görsel yükleme isteği. Lütfen ${hizKontrol.kalanSaniye} saniye sonra tekrar deneyiniz.`
        });
        return;
      }

      const govde = (req.body || {}) as {
        resimBase64?: unknown;
        klasor?: unknown;
      };

      const klasor =
        typeof govde.klasor === 'string' && IZINLI_KLASORLER.has(govde.klasor.trim())
          ? govde.klasor.trim()
          : 'belgeler';

      if (typeof govde.resimBase64 !== 'string') {
        res.status(400).json({ basarili: false, hata: 'Geçersiz görsel verisi.' });
        return;
      }

      const eslesme = govde.resimBase64.match(
        /^data:(image\/(?:webp|png|jpe?g|gif|avif));base64,([A-Za-z0-9+/=]+)$/i
      );
      if (!eslesme) {
        res.status(400).json({ basarili: false, hata: 'Desteklenmeyen görsel biçimi.' });
        return;
      }

      const mimeTipi = eslesme[1].toLowerCase();
      const beklenenUzanti = UZANTI_HARITASI[mimeTipi];
      const tampon = Buffer.from(eslesme[2], 'base64');

      if (tampon.length === 0 || tampon.length > MAKS_BAYT) {
        res.status(413).json({ basarili: false, hata: 'Görsel boyutu 4 MB sınırını aşıyor.' });
        return;
      }

      const gercekUzanti = sihirliBaytlarlaGorselTuruTespitEt(tampon);
      if (!gercekUzanti || (beklenenUzanti && gercekUzanti !== beklenenUzanti)) {
        res.status(400).json({
          basarili: false,
          hata: 'Görsel dosya imzası geçersiz veya beyan edilen türle uyuşmuyor.'
        });
        return;
      }

      const rastgeleEk = crypto.randomBytes(6).toString('hex');
      const nihaiDosyaAdi = `afyon_${klasor}_${Date.now()}_${rastgeleEk}.${gercekUzanti}`;

      // 1. Önce uzak cPanel sunucusuna köprülemeyi dene
      try {
        const form = new FormData();
        const blob = new Blob([new Uint8Array(tampon)], { type: mimeTipi });
        form.append('dosya', blob, nihaiDosyaAdi);
        form.append('klasor', klasor);

        const kontrolcu = new AbortController();
        const zamanlayici = setTimeout(() => kontrolcu.abort(), 7000);
        try {
          const uzakYanit = await fetch(UZAK_YUKLEME_URL, {
            method: 'POST',
            body: form,
            signal: kontrolcu.signal
          });
          if (uzakYanit.ok) {
            const veri = (await uzakYanit.json()) as Record<string, any>;
            if ((veri.basarili === true || veri.durum === 'basarili') && veri.url) {
              res.json({
                basarili: true,
                url: String(veri.url),
                klasor: String(veri.klasor || klasor),
                dosyaAdi: String(veri.dosyaAdi || nihaiDosyaAdi)
              });
              return;
            }
          }
        } finally {
          clearTimeout(zamanlayici);
        }
      } catch {
        // Uzak sunucu erişilemezse yerel diske yaz
      }

      // 2. Yerel public/uploads/<klasor>/ altına kaydet
      const hedefKlasor = path.resolve(process.cwd(), 'public', 'uploads', klasor);
      fs.mkdirSync(hedefKlasor, { recursive: true });
      const hedefDosya = path.join(hedefKlasor, nihaiDosyaAdi);
      fs.writeFileSync(hedefDosya, tampon);

      const yerelUrl = `/uploads/${klasor}/${nihaiDosyaAdi}`;
      res.json({
        basarili: true,
        url: yerelUrl,
        yerelUrl,
        klasor,
        dosyaAdi: nihaiDosyaAdi
      });
    } catch (hata) {
      res.status(500).json({
        basarili: false,
        hata: hata instanceof Error ? hata.message : 'Görsel yükleme sunucu hatası.'
      });
    }
  });

  return router;
}
