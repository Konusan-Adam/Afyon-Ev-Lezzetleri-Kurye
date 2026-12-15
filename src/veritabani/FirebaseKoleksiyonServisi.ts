import { CANLI_POLLING_MS,
  mariaDbBelgeEkle,
  mariaDbBelgeGetir,
  mariaDbBelgeKaydet,
  mariaDbBelgeSil,
  mariaDbKoleksiyonDinle,
  mariaDbKoleksiyonGetir
} from './MariaDbIstemcisi';
import { canliFirebaseAktifMi } from './FirebaseIstemcisi';
export { canliFirebaseAktifMi };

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

export async function koleksiyonGetir<T>(koleksiyonAdi: string, maks: number = 100): Promise<T[]> {
  const guvenliMaks = Math.max(1, maks);
  return mariaDbKoleksiyonGetir<T>(koleksiyonAdi, guvenliMaks);
}

export function koleksiyonuCanliDinle<T>(
  koleksiyonAdi: string,
  geriCagirim: (veriler: T[]) => void,
  maks: number = 100,
  aralikMs: number = CANLI_POLLING_MS
): () => void {
  const guvenliMaks = Math.max(1, maks);
  return mariaDbKoleksiyonDinle<T>(koleksiyonAdi, geriCagirim, guvenliMaks, aralikMs);
}

export async function belgeKaydet(
  koleksiyonAdi: string,
  belgeId: string,
  veri: any,
  merge: boolean = true
): Promise<boolean> {
  const temizVeri = tanimsizAlanlariTemizle(veri);
  return mariaDbBelgeKaydet(koleksiyonAdi, belgeId, temizVeri, merge);
}

export async function belgeGetir<T>(koleksiyonAdi: string, belgeId: string): Promise<T | null> {
  return mariaDbBelgeGetir<T>(koleksiyonAdi, belgeId);
}

export async function belgeSil(koleksiyonAdi: string, belgeId: string): Promise<boolean> {
  return mariaDbBelgeSil(koleksiyonAdi, belgeId);
}

export async function belgeEkle(koleksiyonAdi: string, veri: any): Promise<string | null> {
  const temizVeri = tanimsizAlanlariTemizle(veri);
  return mariaDbBelgeEkle(koleksiyonAdi, temizVeri);
}
