/**
 * Hibrit Mimari Koleksiyon Dağılımı:
 * Yalnızca aşağıdaki anlık/canlı koleksiyonlar Firebase Firestore'da kalır.
 * Bunların dışındaki TÜM koleksiyonlar MariaDB (PHP API) üzerinden okunup yazılır.
 */
export const FIRESTORE_CANLI_KOLEKSIYONLAR: ReadonlySet<string> = new Set<string>([
  'siparisler',
  'sube_siparisleri',
  'kacirilan_siparisler',
  'kurye_konumlari',
  'ortak_sepetler',
  'ortak_sepet_elemanlari',
  'ortak_sepet_katilimcilari',
  'sepet_elemanlari',
  'patron_bildirimleri',
  'canli_trafik'
]);

export function firestoreKoleksiyonuMu(koleksiyonAdi: string): boolean {
  return FIRESTORE_CANLI_KOLEKSIYONLAR.has(String(koleksiyonAdi || '').trim());
}
