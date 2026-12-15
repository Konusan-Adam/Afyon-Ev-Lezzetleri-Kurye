/**
 * %100 MariaDB (PHP API) Mimarisi:
 * Hibrit mod kapatılmıştır; siparişler, şube siparişleri, kurye konumları,
 * sepetler, bildirimler ve canlı trafik dahil TÜM koleksiyonlar MariaDB üzerinden çalışır.
 */
export const HIBRIT_MOD_AKTIF = false;

export const FIRESTORE_CANLI_KOLEKSIYONLAR: ReadonlySet<string> = new Set<string>();

export function firestoreKoleksiyonuMu(_koleksiyonAdi: string): boolean {
  return false;
}

