import {
  collection,
  getDocs,
  getDoc,
  doc,
  limit,
  query,
  setDoc,
  addDoc,
  deleteDoc,
  onSnapshot
} from 'firebase/firestore';
import { firebaseVeritabani, canliFirebaseAktifMi } from './FirebaseIstemcisi';
import { firestoreHatasiniYonet, IslemTipi } from './FirebaseHataYoneticisi';
import { firestoreKoleksiyonuMu } from './HibritVeritabaniHaritasi';
import {
  mariaDbBelgeEkle,
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbBelgeSil,
  mariaDbKoleksiyonDinle,
  mariaDbKoleksiyonGetir
} from './MariaDbIstemcisi';
export { canliFirebaseAktifMi };

function yetkiHatasiMi(hata: unknown): boolean {
  if (!hata) return false;
  const mesaj = hata instanceof Error ? hata.message : String(hata);
  return (
    mesaj.includes('permission') ||
    mesaj.includes('insufficient') ||
    (hata as any)?.code === 'permission-denied'
  );
}

function tanimsizAlanlariTemizle(obj: any): any {
  if (obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) return obj.map(tanimsizAlanlariTemizle);
  const sonuc: any = {};
  for (const anahtar of Object.keys(obj)) {
    const deger = obj[anahtar];
    if (deger !== undefined) {
      sonuc[anahtar] = tanimsizAlanlariTemizle(deger);
    }
  }
  return sonuc;
}

function yetkiHatasiniGunlugle(
  hata: unknown,
  islemTipi: IslemTipi,
  yol: string | null
): void {
  if (!yetkiHatasiMi(hata)) return;
  try {
    firestoreHatasiniYonet(hata, islemTipi, yol);
  } catch {
    // Hata detayı firestoreHatasiniYonet içinde yapısal olarak loglandı; çökme önlenir
  }
}

export async function koleksiyonGetir<T>(koleksiyonAdi: string, maks: number = 100): Promise<T[]> {
  const guvenliMaks = Math.max(1, maks);
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, guvenliMaks);
  }
  if (!canliFirebaseAktifMi()) return [];
  try {
    const sorgu = query(collection(firebaseVeritabani, koleksiyonAdi), limit(guvenliMaks));
    const snap = await getDocs(sorgu);
    return snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
  } catch (hata) {
    yetkiHatasiniGunlugle(hata, IslemTipi.LIST, koleksiyonAdi);
    console.warn(`Firebase ${koleksiyonAdi} okuma hatası:`, hata);
    return [];
  }
}

export function koleksiyonuCanliDinle<T>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maks: number = 100
): () => void {
  const guvenliMaks = Math.max(1, maks);
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbKoleksiyonDinle<T>(koleksiyonAdi, geriCagirim, guvenliMaks);
  }
  if (!canliFirebaseAktifMi()) return () => {};
  try {
    const sorgu = query(collection(firebaseVeritabani, koleksiyonAdi), limit(guvenliMaks));
    return onSnapshot(
      sorgu,
      (snap) => {
        const veriler = snap.docs.map((d) => ({ id: d.id, ...d.data() } as T));
        geriCagirim(veriler);
      },
      (hata) => {
        yetkiHatasiniGunlugle(hata, IslemTipi.GET, koleksiyonAdi);
        console.warn(`Firebase ${koleksiyonAdi} canlı dinleme hatası:`, hata);
      }
    );
  } catch (hata) {
    console.warn(`Firebase ${koleksiyonAdi} başlatma hatası:`, hata);
    return () => {};
  }
}

export async function belgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: any,
  merge: boolean = true
): Promise<boolean> {
  const temizVeri = tanimsizAlanlariTemizle(veri);
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeKaydet(koleksiyonAdi, belgeId, temizVeri, merge);
  }
  if (!canliFirebaseAktifMi()) return false;
  try {
    const docRef = doc(firebaseVeritabani, koleksiyonAdi, belgeId);
    await setDoc(docRef, temizVeri, merge ? { merge: true } : {});
    return true;
  } catch (hata) {
    yetkiHatasiniGunlugle(hata, IslemTipi.WRITE, `${koleksiyonAdi}/${belgeId}`);
    console.error(`Firebase ${koleksiyonAdi} yazma hatası:`, hata);
    return false;
  }
}

export async function belgeGetir<T>(koleksiyonAdi: string, belgeId: string): Promise<T | null> {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId);
  }
  if (!canliFirebaseAktifMi()) return null;
  try {
    const docRef = doc(firebaseVeritabani, koleksiyonAdi, belgeId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      return { id: docSnap.id, ...docSnap.data() } as T;
    }
    return null;
  } catch (hata) {
    yetkiHatasiniGunlugle(hata, IslemTipi.GET, `${koleksiyonAdi}/${belgeId}`);
    console.warn(`Firebase ${koleksiyonAdi}/${belgeId} okuma hatası:`, hata);
    return null;
  }
}

export async function belgeSil(koleksiyonAdi: string, belgeId: string): Promise<boolean> {
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeSil(koleksiyonAdi, belgeId);
  }
  if (!canliFirebaseAktifMi()) return false;
  try {
    const docRef = doc(firebaseVeritabani, koleksiyonAdi, belgeId);
    await deleteDoc(docRef);
    return true;
  } catch (hata) {
    yetkiHatasiniGunlugle(hata, IslemTipi.DELETE, `${koleksiyonAdi}/${belgeId}`);
    console.error(`Firebase ${koleksiyonAdi} silme hatası:`, hata);
    return false;
  }
}

export async function belgeEkle(koleksiyonAdi: string, veri: any): Promise<string | null> {
  const temizVeri = tanimsizAlanlariTemizle(veri);
  if (!firestoreKoleksiyonuMu(koleksiyonAdi)) {
    return mariaDbBelgeEkle(koleksiyonAdi, temizVeri);
  }
  if (!canliFirebaseAktifMi()) return null;
  try {
    const kolRef = collection(firebaseVeritabani, koleksiyonAdi);
    const docRef = await addDoc(kolRef, temizVeri);
    return docRef.id;
  } catch (hata) {
    yetkiHatasiniGunlugle(hata, IslemTipi.CREATE, koleksiyonAdi);
    console.error(`Firebase ${koleksiyonAdi} ekleme hatası:`, hata);
    return null;
  }
}
