import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';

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

export function gorselYuklemeRotasiOlustur(): Router {
  const router = Router();
  router.use(express.json({ limit: '6mb' }));

  router.post('/', async (req, res) => {
    try {
      const govde = (req.body || {}) as {
        resimBase64?: unknown;
        dosyaAdi?: unknown;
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
      const uzanti = UZANTI_HARITASI[mimeTipi] || 'webp';
      const tampon = Buffer.from(eslesme[2], 'base64');

      if (tampon.length === 0 || tampon.length > MAKS_BAYT) {
        res.status(413).json({ basarili: false, hata: 'Görsel boyutu 4 MB sınırını aşıyor.' });
        return;
      }

      const hamAd =
        typeof govde.dosyaAdi === 'string' && govde.dosyaAdi.trim() !== ''
          ? path.basename(govde.dosyaAdi.trim())
          : `afyon_${klasor}_${Date.now()}.${uzanti}`;
      const temizAd = hamAd.replace(/[^a-zA-Z0-9._-]/g, '_');
      const nihaiDosyaAdi = temizAd.includes('.') ? temizAd : `${temizAd}.${uzanti}`;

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
