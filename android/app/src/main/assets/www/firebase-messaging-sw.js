/* Afyon Ev Lezzetleri — Firebase Cloud Messaging (FCM) Arka Plan Servis İşçisi */
/* Yalnızca kendi alan adımızda çalışacak şekilde yapılandırılmıştır. */

const KENDI_ORIGIN = self.location.origin;

importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/13.4.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyA51ZkBX48fqkZMVeFzojgDIOXkgdVZRW0',
  authDomain: 'afyon-ev-lezzetleri-54dfc.firebaseapp.com',
  projectId: 'afyon-ev-lezzetleri-54dfc',
  storageBucket: 'afyon-ev-lezzetleri-54dfc.firebasestorage.app',
  messagingSenderId: '110249498303',
  appId: '1:110249498303:web:5d3f8e5a99397d4daf980a'
});

const messaging = firebase.messaging();

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

async function acikPencerelereSesliUyariGonder(payload) {
  const istemciler = await self.clients.matchAll({
    type: 'window',
    includeUncontrolled: true
  });
  for (const istemci of istemciler) {
    try {
      const istemciUrl = new URL(istemci.url, KENDI_ORIGIN);
      if (istemciUrl.origin === KENDI_ORIGIN) {
        istemci.postMessage({
          type: 'FCM_ARKA_PLAN_BILDIRIMI',
          payload
        });
      }
    } catch {
      // Farklı origin istemcileri yoksay
    }
  }
}

messaging.onBackgroundMessage((payload) => {
  const bildirim = (payload && payload.notification) || {};
  const veri = (payload && payload.data) || {};

  const baslik = String(
    bildirim.title || veri.title || veri.baslik || 'Afyon Ev Lezzetleri — Yeni Sipariş!'
  );
  const govde = String(
    bildirim.body ||
      veri.body ||
      veri.detay ||
      veri.mesaj ||
      'Yeni bir sipariş veya kurye görevi sizi bekliyor.'
  );
  const siparisEtiketi = String(veri.siparis_id || veri.siparis_kodu || (payload && payload.messageId) || 'genel');

  const secenekler = {
    body: govde,
    icon: bildirim.icon || '/pwa-192x192.png',
    badge: '/favicon.png',
    tag: 'afyon-fcm-' + siparisEtiketi,
    renotify: true,
    requireInteraction: true,
    silent: false,
    urgency: 'high',
    vibrate: [450, 150, 450, 150, 600],
    data: {
      ...veri,
      url: veri.link || '/',
      sesliUyari: true
    }
  };

  return Promise.allSettled([
    acikPencerelereSesliUyariGonder(payload),
    self.registration.showNotification(baslik, secenekler)
  ]);
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const veri = (event.notification && event.notification.data) || {};
  const hedefYol = typeof veri.url === 'string' && veri.url.startsWith('/') ? veri.url : '/';
  const hedefTamUrl = new URL(hedefYol, KENDI_ORIGIN).href;

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((istemciler) => {
      for (const istemci of istemciler) {
        try {
          if (new URL(istemci.url, KENDI_ORIGIN).origin === KENDI_ORIGIN && 'focus' in istemci) {
            return istemci.focus();
          }
        } catch {
          // Yoksay
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(hedefTamUrl);
      }
      return undefined;
    })
  );
});
