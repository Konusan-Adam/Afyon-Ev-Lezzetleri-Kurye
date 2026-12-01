import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc
} from 'firebase/firestore';
import {
  canliFirebaseAktifMi,
  firebaseVeritabani
} from '@/src/veritabani/FirebaseIstemcisi';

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

export async function guvenliKoleksiyonGetir<T>(koleksiyonAdi: string): Promise<T[]> {
  if (!canliFirebaseAktifMi()) return [];
  try {
    const snap = await getDocs(collection(firebaseVeritabani, koleksiyonAdi));
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as T);
  } catch (hata) {
    console.warn(`Güvenli Firestore okuma uyarısı (${koleksiyonAdi}):`, hata);
    return [];
  }
}

export async function guvenliBelgeGetir<T>(
  koleksiyonAdi: string,
  belgeId: string
): Promise<T | null> {
  if (!canliFirebaseAktifMi() || !belgeId) return null;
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
  veri: Record<string, any>
): Promise<boolean> {
  if (!canliFirebaseAktifMi() || !belgeId) return false;
  try {
    await setDoc(
      doc(firebaseVeritabani, koleksiyonAdi, belgeId),
      tanimsizAlanlariTemizle(veri),
      { merge: true }
    );
    return true;
  } catch (hata) {
    console.warn(`Güvenli Firestore yazma uyarısı (${koleksiyonAdi}/${belgeId}):`, hata);
    return false;
  }
}

export function guvenliKoleksiyonDinle<T>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void
): () => void {
  if (!canliFirebaseAktifMi()) return () => {};
  try {
    return onSnapshot(
      collection(firebaseVeritabani, koleksiyonAdi),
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

export function guvenliBelgeDinle<T>(
  koleksiyonAdi: string,
  belgeId: string,
  geriCagirim: (veri: T | null) => void
): () => void {
  if (!canliFirebaseAktifMi() || !belgeId) return () => {};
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
