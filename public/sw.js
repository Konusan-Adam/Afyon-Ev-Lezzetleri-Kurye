/* Afyon Ev Lezzetleri Kurye — Service Worker */
const ONBELLEK_ADI = 'afyon-kurye-kabuk-v3';
const STATIK_VARLIKLAR = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.png',
  '/favicon.png',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/assets/aistudio/image_48081a60_bc73ebae.jpg'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(ONBELLEK_ADI)
      .then((cache) => cache.addAll(STATIK_VARLIKLAR).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((isimler) =>
        Promise.all(
          isimler.filter((ad) => ad !== ONBELLEK_ADI).map((ad) => caches.delete(ad))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  const veri = event.data;
  if (!veri || typeof veri !== 'object') return;

  if (veri.type === 'BILDIRIM_GOSTER') {
    const baslik = String(veri.baslik || 'Afyon Ev Lezzetleri Kurye');
    const secenekler = {
      body: String(veri.detay || ''),
      icon: veri.icon || '/favicon.png',
      badge: '/favicon.png',
      tag: veri.tag || 'afyon-kurye-bildirim',
      renotify: true,
      vibrate: [300, 120, 300]
    };
    event.waitUntil(self.registration.showNotification(baslik, secenekler).catch(() => undefined));
  }

  // KALP_ATISI mesajı servis işçisini uyanık tutmak için kabul edilir
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((istemciler) => {
      for (const istemci of istemciler) {
        if ('focus' in istemci) {
          return istemci.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('/');
      }
      return undefined;
    })
  );
});

self.addEventListener('fetch', (event) => {
  const istek = event.request;
  if (istek.method !== 'GET') return;

  const url = new URL(istek.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/uploads/') || url.pathname.endsWith('.apk') || url.pathname.endsWith('apk-meta.json')) {
    return;
  }

  if (istek.mode === 'navigate') {
    event.respondWith(
      fetch(istek)
        .then((yanit) => {
          if (yanit && yanit.ok) {
            const kopya = yanit.clone();
            caches.open(ONBELLEK_ADI).then((cache) => cache.put('/index.html', kopya)).catch(() => undefined);
          }
          return yanit;
        })
        .catch(() => caches.match('/index.html').then((kayitli) => kayitli || caches.match('/')))
    );
    return;
  }

  if (STATIK_VARLIKLAR.includes(url.pathname) || /\.(png|jpg|jpeg|webp|svg|css|js|mp3|wav)$/i.test(url.pathname)) {
    event.respondWith(
      caches.match(istek).then((onbellekYaniti) => {
        const agIstegi = fetch(istek)
          .then((yanit) => {
            if (yanit && yanit.ok && yanit.type === 'basic') {
              const kopya = yanit.clone();
              caches.open(ONBELLEK_ADI).then((cache) => cache.put(istek, kopya)).catch(() => undefined);
            }
            return yanit;
          })
          .catch(() => onbellekYaniti);

        return onbellekYaniti || agIstegi;
      })
    );
  }
});
