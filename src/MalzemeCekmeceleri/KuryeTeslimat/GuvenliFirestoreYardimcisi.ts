import type { QueryConstraint } from 'firebase/firestore';
import {
  CANLI_POLLING_MS,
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
  return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, maksimumBelge);
}

export async function guvenliSorguGetir<T>(
  koleksiyonAdi: string,
  kisitlamalar: QueryConstraint[]
): Promise<T[]> {
  const secenekler = kisitlamalardanMariaDbSecenegiCikar(kisitlamalar);
  return mariaDbSorgula<T>(koleksiyonAdi, secenekler);
}

export async function guvenliBelgeGetir<T>(
  koleksiyonAdi: string,
  belgeId: string
): Promise<T | null> {
  if (!belgeId) return null;
  return mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId);
}

export async function guvenliBelgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: Record<string, any>,
  merge: boolean = true
): Promise<boolean> {
  if (!belgeId) return false;
  return mariaDbBelgeKaydet(koleksiyonAdi, belgeId, tanimsizAlanlariTemizle(veri), merge);
}

export function guvenliKoleksiyonDinle<T>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maksimumBelge: number = 100,
  aralikMs: number = CANLI_POLLING_MS
): () => void {
  return mariaDbKoleksiyonDinle<T>(koleksiyonAdi, geriCagirim, maksimumBelge, aralikMs);
}

export function guvenliSorguDinle<T>(
  koleksiyonAdi: string,
  kisitlamalar: QueryConstraint[],
  geriCagirim: (veriler: T[]) => void,
  aralikMs: number = CANLI_POLLING_MS
): () => void {
  const secenekler = kisitlamalardanMariaDbSecenegiCikar(kisitlamalar);
  return mariaDbSorguDinle<T>(koleksiyonAdi, secenekler, geriCagirim, aralikMs);
}

export function guvenliBelgeDinle<T>(
  koleksiyonAdi: string,
  belgeId: string,
  geriCagirim: (veri: T | null) => void,
  aralikMs: number = CANLI_POLLING_MS
): () => void {
  if (!belgeId) return () => {};
  return mariaDbBelgeDinle<T>(koleksiyonAdi, belgeId, geriCagirim, aralikMs);
}
