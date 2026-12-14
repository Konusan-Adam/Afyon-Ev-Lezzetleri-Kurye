import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { zamanDamgasiRotasiOlustur } from './server/ZamanDamgasi/zamanDamgasiRotasi';
import { gorselYuklemeRotasiOlustur } from './server/GorselYukleme/gorselYuklemeRotasi';

const APK_CIKTI_DIZIN = path.resolve(process.cwd(), 'android', 'cikti');
const APK_DOSYA_YOLU = path.join(APK_CIKTI_DIZIN, 'afyon-kurye.apk');
const APK_META_YOLU = path.join(APK_CIKTI_DIZIN, 'apk-meta.json');
const YEREL_UPLOADS_DIZIN = path.resolve(process.cwd(), 'public', 'uploads');

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.set('trust proxy', true);
  // Görsel yükleme rotası kendi 6mb JSON sınırını kullanır
  app.use('/api/gorsel-yukle', gorselYuklemeRotasiOlustur());
  app.use('/uploads', express.static(YEREL_UPLOADS_DIZIN));

  app.use(express.json({ limit: '256kb' }));

  // Health and ping routes
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // RFC 3161 + SHA-256 Zaman Damgası Rotası
  app.use('/api/zaman-damgasi', zamanDamgasiRotasiOlustur());

  // Android APK ve sürüm meta dosyası indirme rotaları (public/ dışında android/cikti/'den servis edilir)
  const apkMetaGonder = (_req: express.Request, res: express.Response) => {
    if (!fs.existsSync(APK_META_YOLU)) {
      res.status(404).json({ hata: 'apk-meta.json henüz oluşturulmadı.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.type('application/json').sendFile(APK_META_YOLU);
  };

  const apkDosyasiGonder = (_req: express.Request, res: express.Response) => {
    if (!fs.existsSync(APK_DOSYA_YOLU)) {
      res.status(404).json({ hata: 'afyon-kurye.apk henüz derlenmedi.' });
      return;
    }
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="afyon-kurye.apk"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(APK_DOSYA_YOLU);
  };

  app.get('/apk-meta.json', apkMetaGonder);
  app.get('/api/apk/meta', apkMetaGonder);
  app.get('/afyon-kurye.apk', apkDosyasiGonder);
  app.get('/api/apk/indir', apkDosyasiGonder);

  // Tanımsız /api/* isteklerini SPA index.html yerine JSON 404 ile karşıla
  app.use('/api', (_req, res) => {
    res.status(404).json({
      basarili: false,
      hata: 'İstenen API uç noktası bulunamadı.'
    });
  });

  if (process.env.NODE_ENV === 'production') {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Genel sunucu hata yakalayıcısı (JSON bozukluğu ve beklenmeyen 500 hataları)
  app.use(
    (
      hata: unknown,
      req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (hata instanceof SyntaxError && 'body' in hata) {
        res.status(400).json({
          basarili: false,
          hata: 'Geçersiz JSON istek gövdesi.'
        });
        return;
      }

      console.error('[Sunucu Hatası]:', req.method, req.originalUrl, hata);
      if (res.headersSent) return;
      res.status(500).json({
        basarili: false,
        hata: 'Sunucu içi beklenmeyen bir hata oluştu.'
      });
    }
  );

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((hata) => {
  console.error('[Sunucu Başlatma Hatası]:', hata);
  process.exit(1);
});
