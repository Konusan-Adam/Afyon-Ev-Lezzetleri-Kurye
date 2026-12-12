import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  type QueryConstraint
} from 'firebase/firestore';
import {
  canliFirebaseAktifMi,
  firebaseVeritabani
} from '@/src/veritabani/FirebaseIstemcisi';
import { firestoreKoleksiyonuMu } from '@/src/veritabani/HibritVeritabaniHaritasi';
import {
  mariaDbBelgeDinle,
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonDinle,
  mariaDbKoleksiyonGetir,
  mariaDbSorguDinle,
  mariaDbSorgula,
  type MariaDbSorguSecenekleri
} from '@/src/veritabani/MariaDbIstemcisi';

function tanimsizAlanlariTemizle(deger: any): any {
  if (deger === null || typeof deger !== 'object') return deger;
  if (Array.isArray(deger)) return deger.map(tanimsizAlanlariTemizle);
  const sonuc: Record<string, any> = {};
  for (const anahtar of Object.keys(deger)) {
    if (deger[anahtar] !== undefined) {
      sonuc[anahtar] = tanimsizAlanlariTemizle(deger[anahtar]);
    }
  }
  return sonuc;
}

function kisitlamalardanMariaDbSecenegiCikar(
  kisitlamalar: QueryConstraint[]
): MariaDbSorguSecenekleri {
  const secenekler: MariaDbSorguSecenekleri = { maks: 100 };
  for (const k of kisitlamalar || []) {
    const ham = k as any;
    if (ham?.type === 'limit' && typeof ham?._limit === 'number') {
      secenekler.maks = ham._limit;
    } else if (ham?.type === 'where') {
      const alan = Array.isArray(ham?._field?.segments)
        ? ham._field.segments.join('.')
        : String(ham?._fieldPath?.canonicalString?.() || '').trim();
      const op = String(ham?._op || '').trim();
      if (alan) {
        if ((op === 'in' || op === 'array-contains-any') && Array.isArray(ham?._value)) {
          secenekler.alan = alan;
          secenekler.degerler = ham._value;
        } else if (op === '==' && ham?._value !== undefined) {
          secenekler.alan = alan;
          secenekler.deger = ham._value;
        }
      }
    }
  }
  return secenekler;
}

export async function guvenliKoleksiyonGetir<T>(
  koleksiyonAdi: string,
  maksimumBelge: number = 100
): Promise<T[]> {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, maksimumBelge);
  }
  if (!canliFirebaseAktifMi()) return [];
  try {
    const sorgu = query(
      collection(firebaseVeritabani, koleksiyonAdi),
      limit(Math.max(1, maksimumBelge))
    );
    const snap = await getDocs(sorgu);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (hata) {
    console.warn(`Güvenli Firestore okuma uyarısı (${koleksiyonAdi}):`, hata);
    return [];
  }
}

export async function guvenliSorguGetir<T>(
  koleksiyonAdi: string,
  kisitlamalar: QueryConstraint[]
): Promise<T[]> {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    const secenekler = kisitlamalardanMariaDbSecenegiCikar(kisitlamalar);
    return mariaDbSorgula<T>(koleksiyonAdi, secenekler);
  }
  if (!canliFirebaseAktifMi()) return [];
  try {
    const sorgu = query(collection(firebaseVeritabani, koleksiyonAdi), ...kisitlamalar);
    const snap = await getDocs(sorgu);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (hata) {
    console.warn(`Güvenli Firestore sorgu okuma uyarısı (${koleksiyonAdi}):`, hata);
    return [];
  }
}

export async function guvenliBelgeGetir<T>(
  koleksiyonAdi: string,
  belgeId: string
): Promise<T | null> {
  if (!belgeId) return null;
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId);
  }
  if (!canliFirebaseAktifMi()) return null;
  try {
    const snap = await getDoc(doc(firebaseVeritabani, koleksiyonAdi, belgeId));
    return snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null;
  } catch (hata) {
    console.warn(`Güvenli Firestore belge okuma uyarısı (${koleksiyonAdi}/${belgeId}):`, hata);
    return null;
  }
}

export async function guvenliBelgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: Record<string, any>,
  merge: boolean = true
): Promise<boolean> {
  if (!belgeId) return false;
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeKaydet(koleksiyonAdi, belgeId, veri, merge);
  }
  if (!canliFirebaseAktifMi()) return false;
  try {
    await setDoc(
      doc(firebaseVeritabani, koleksiyonAdi, belgeId),
      tanimsizAlanlariTemizle(veri),
      merge ? { merge: true } : {}
    );
    return true;
  } catch (hata) {
    console.warn(`Güvenli Firestore yazma uyarısı (${koleksiyonAdi}/${belgeId}):`, hata);
    return false;
  }
}

export function guvenliKoleksiyonDinle<T>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maksimumBelge: number = 100
): () => void {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbKoleksiyonDinle<T>(koleksiyonAdi, geriCagirim, maksimumBelge);
  }
  if (!canliFirebaseAktifMi()) return () => {};
  try {
    const sorgu = query(
      collection(firebaseVeritabani, koleksiyonAdi),
      limit(Math.max(1, maksimumBelge))
    );
    return onSnapshot(
      sorgu,
      (snap) => {
        geriCagirim(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
      },
      (hata) => {
        console.warn(`Güvenli Firestore dinleme uyarısı (${koleksiyonAdi}):`, hata);
      }
    );
  } catch {
    return () => {};
  }
}

export function guvenliSorguDinle<T>(
  koleksiyonAdi: string,
  kisitlamalar: QueryConstraint[],
  geriCagirim: (veriler: T[]) => void
): () => void {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    const secenekler = kisitlamalardanMariaDbSecenegiCikar(kisitlamalar);
    return mariaDbSorguDinle<T>(koleksiyonAdi, secenekler, geriCagirim);
  }
  if (!canliFirebaseAktifMi()) return () => {};
  try {
    const sorgu = query(collection(firebaseVeritabani, koleksiyonAdi), ...kisitlamalar);
    return onSnapshot(
      sorgu,
      (snap) => {
        geriCagirim(snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T));
      },
      (hata) => {
        console.warn(`Güvenli Firestore sorgu dinleme uyarısı (${koleksiyonAdi}):`, hata);
      }
    );
  } catch {
    return () => {};
  }
}

export function guvenliBelgeDinle<T>(
  koleksiyonAdi: string,
  belgeId: string,
  geriCagirim: (veri: T | null) => void
): () => void {
  if (!belgeId) return () => {};
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeDinle<T>(koleksiyonAdi, belgeId, geriCagirim);
  }
  if (!canliFirebaseAktifMi()) return () => {};
  try {
    return onSnapshot(
      doc(firebaseVeritabani, koleksiyonAdi, belgeId),
      (snap) => {
        geriCagirim(snap.exists() ? ({ id: snap.id, ...snap.data() } as T) : null);
      },
      (hata) => {
        console.warn(`Güvenli Firestore belge dinleme uyarısı (${koleksiyonAdi}/${belgeId}):`, hata);
      }
    );
  } catch {
    return () => {};
  }
}
