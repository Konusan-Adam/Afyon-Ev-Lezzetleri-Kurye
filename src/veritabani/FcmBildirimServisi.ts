import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type MessagePayload,
  type Messaging
} from 'firebase/messaging';
import { mariaDbFcmTokenKaydet } from './MariaDbIstemcisi';
import { kuryeZiliCal } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/KuryeZilServisi';
import { mutfakZiliCal } from '@/src/MalzemeCekmeceleri/Mutfak/MutfakZilServisi';
import {
  masaustuBildirimGonder,
  patronZilSesiCal
} from '@/src/MalzemeCekmeceleri/PatronBildirimServisi';

export const YENI_FCM_AYARLARI = {
  apiKey: 'AIzaSyA51ZkBX48fqkZMVeFzojgDIOXkgdVZRW0',
  authDomain: 'afyon-ev-lezzetleri-54dfc.firebaseapp.com',
  projectId: 'afyon-ev-lezzetleri-54dfc',
  storageBucket: 'afyon-ev-lezzetleri-54dfc.firebasestorage.app',
  messagingSenderId: '110249498303',
  appId: '1:110249498303:web:5d3f8e5a99397d4daf980a'
} as const;

export const FCM_VAPID_ANAHTARI =
  'BBqRZpgpMude63aOxOUOBOIQX0HDpmEau4vmGeirFT7pHjZ9GQmXWKAZ8uFpM1sRuAL2CfU1keXV8lu6hKjuNiU';

const FCM_SW_YOLU = '/firebase-messaging-sw.js';
const FCM_SW_KAPSAMI = '/firebase-cloud-messaging-push-scope';
const FCM_APP_ADI = 'afyon-bildirim-uygulamasi';

export type FcmHedefRol = 'mutfak' | 'ev_mutfagi' | 'restoran' | 'asci' | 'sube' | 'gel_al_subesi' | 'kurye' | 'admin' | string;

let fcmUygulamasi: FirebaseApp | null = null;
let onPlanDinleyiciKapat: (() => void) | null = null;
let swMesajDinleyiciBaglandi = false;

export interface FcmTokenKayitSonucu {
  basarili: boolean;
  token?: string;
  sebep?: string;
}

function fcmUygulamasiniGetir(): FirebaseApp {
  if (fcmUygulamasi) return fcmUygulamasi;
  const mevcutlar = getApps();
  const kayitli = mevcutlar.find((app) => app.name === FCM_APP_ADI);
  fcmUygulamasi = kayitli || initializeApp(YENI_FCM_AYARLARI, FCM_APP_ADI);
  return fcmUygulamasi;
}

export function rolIcinFcmTabloBelirle(
  rol?: FcmHedefRol
): 'mutfaklar' | 'gel_al_subeleri' | 'kullanicilar' {
  const normalize = String(rol || '').trim().toLowerCase();
  if (
    normalize === 'mutfak' ||
    normalize === 'ev_mutfagi' ||
    normalize === 'restoran' ||
    normalize === 'asci'
  ) {
    return 'mutfaklar';
  }
  if (normalize === 'sube' || normalize === 'gel_al_subesi') {
    return 'gel_al_subeleri';
  }
  return 'kullanicilar';
}

export function fcmHedefIdCozumle(
  rol: FcmHedefRol | undefined,
  kayit: Record<string, any> | null | undefined
): string {
  if (!kayit || typeof kayit !== 'object') return '';
  const tablo = rolIcinFcmTabloBelirle(rol);
  if (tablo === 'mutfaklar') {
    return String(kayit.mutfak_id || kayit.id || kayit.kimlik || '').trim();
  }
  if (tablo === 'gel_al_subeleri') {
    return String(kayit.sube_id || kayit.id || kayit.kimlik || '').trim();
  }
  return String(kayit.id || kayit.kullanici_id || kayit.kimlik || '').trim();
}

export function fcmKendiAlanAdimizdaMi(): boolean {
  if (typeof window === 'undefined') return false;
  const { protocol, hostname } = window.location;
  if (!hostname) return false;
  // Android WebView yerel dosya sunucusunda tarayıcı Web Push SW kaydı açma (native servis devrededir)
  if (hostname === 'appassets.androidplatform.net') return false;
  if (protocol === 'https:') return true;
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

async function fcmServisIscisiniKaydet(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return null;
  if (!fcmKendiAlanAdimizdaMi()) return null;

  const swTamUrl = new URL(FCM_SW_YOLU, window.location.origin);
  if (swTamUrl.origin !== window.location.origin) return null;

  try {
    const kayit = await navigator.serviceWorker.register(swTamUrl.href, {
      scope: FCM_SW_KAPSAMI,
      updateViaCache: 'none'
    });
    return kayit;
  } catch (hata) {
    console.warn('FCM Service Worker kayıt uyarısı:', hata);
    return null;
  }
}

function bildirimSesliUyarisiTetikle(
  payload: MessagePayload | Record<string, any>,
  rol?: FcmHedefRol,
  arkaPlandanGeldiMi: boolean = false
): void {
  const veri = (payload as any)?.data || {};
  const bildirim = (payload as any)?.notification || {};
  const baslik = String(
    bildirim.title || veri.title || veri.baslik || 'Yeni Sipariş Bildirimi! 🔔'
  );
  const detay = String(
    bildirim.body ||
      veri.body ||
      veri.detay ||
      veri.mesaj ||
      'Bekleyen yeni bir sipariş veya teslimat görevi var.'
  );

  const etkinRol = String(rol || veri.rol || '').trim().toLowerCase();
  const tablo = rolIcinFcmTabloBelirle(etkinRol);

  if (tablo === 'mutfaklar') {
    mutfakZiliCal(baslik, detay);
    return;
  }

  if (etkinRol === 'admin' || etkinRol === 'patron' || etkinRol === 'super_admin') {
    patronZilSesiCal();
    if (!arkaPlandanGeldiMi) {
      masaustuBildirimGonder(baslik, detay);
    }
    return;
  }

  kuryeZiliCal(baslik, detay, {
    kesintisiz: true,
    sureSn: 20,
    bildirimGosterme: arkaPlandanGeldiMi
  });
}

function onPlanVeArkaPlanMesajlariniDinle(messaging: Messaging, rol?: FcmHedefRol): void {
  if (onPlanDinleyiciKapat) {
    onPlanDinleyiciKapat();
    onPlanDinleyiciKapat = null;
  }

  onPlanDinleyiciKapat = onMessage(messaging, (payload) => {
    bildirimSesliUyarisiTetikle(payload, rol, false);
  });

  if (!swMesajDinleyiciBaglandi && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    swMesajDinleyiciBaglandi = true;
    navigator.serviceWorker.addEventListener('message', (olay: MessageEvent) => {
      const veri = olay.data;
      if (!veri || typeof veri !== 'object') return;
      if (veri.type === 'FCM_ARKA_PLAN_BILDIRIMI' && veri.payload) {
        bildirimSesliUyarisiTetikle(veri.payload, rol, true);
      }
    });
  }
}

/**
 * Mutfak, Şube ve Kurye kullanıcıları giriş yaptığında bildirim izni ister,
 * yalnızca kendi alan adımızda SW kaydı yaparak FCM token alır ve PHP API'ye kaydeder.
 */
export async function fcmBildirimIzniveTokenKaydet(param: {
  rol?: FcmHedefRol;
  hedefId: string;
}): Promise<FcmTokenKayitSonucu> {
  if (typeof window === 'undefined') {
    return { basarili: false, sebep: 'Tarayıcı ortamı yok.' };
  }
  if (!param.hedefId) {
    return { basarili: false, sebep: 'Kullanıcı/kayıt kimliği bulunamadı.' };
  }
  if (!fcmKendiAlanAdimizdaMi()) {
    return { basarili: false, sebep: 'FCM Service Worker yalnızca güvenli alan adımızda kaydedilir.' };
  }
  if (!('Notification' in window)) {
    return { basarili: false, sebep: 'Tarayıcı bildirim API desteği sunmuyor.' };
  }

  try {
    const destekleniyor = await isSupported();
    if (!destekleniyor) {
      return { basarili: false, sebep: 'Bu tarayıcı Firebase Messaging desteklemiyor.' };
    }

    const izin =
      Notification.permission === 'granted'
        ? 'granted'
        : await Notification.requestPermission();

    if (izin !== 'granted') {
      return { basarili: false, sebep: 'Bildirim izni kullanıcı tarafından verilmedi.' };
    }

    const swKaydi = await fcmServisIscisiniKaydet();
    if (!swKaydi) {
      return { basarili: false, sebep: 'FCM Service Worker kaydedilemedi.' };
    }

    const app = fcmUygulamasiniGetir();
    const messaging = getMessaging(app);
    onPlanVeArkaPlanMesajlariniDinle(messaging, param.rol);

    const token = await getToken(messaging, {
      vapidKey: FCM_VAPID_ANAHTARI,
      serviceWorkerRegistration: swKaydi
    });

    if (!token) {
      return { basarili: false, sebep: 'FCM token alınamadı.' };
    }

    const hedefTablo = rolIcinFcmTabloBelirle(param.rol);
    const kayitSonucu = await mariaDbFcmTokenKaydet({
      koleksiyon: hedefTablo,
      hedef_tablo: hedefTablo,
      hedef_id: param.hedefId,
      fcm_token: token
    });

    return {
      basarili: kayitSonucu.basarili,
      token,
      sebep: kayitSonucu.mesaj
    };
  } catch (hata: any) {
    console.warn('FCM bildirim kaydı hatası:', hata);
    return {
      basarili: false,
      sebep: hata?.message || 'FCM token alma hatası.'
    };
  }
}

export function fcmOnPlanDinleyiciBaslat(rol?: FcmHedefRol): void {
  if (typeof window === 'undefined' || !fcmKendiAlanAdimizdaMi()) return;
  isSupported()
    .then((destekli) => {
      if (!destekli) return;
      const app = fcmUygulamasiniGetir();
      const messaging = getMessaging(app);
      onPlanVeArkaPlanMesajlariniDinle(messaging, rol);
    })
    .catch(() => {
      // İlk kurulum tamamlanmadıysa sessiz geç
    });
}
