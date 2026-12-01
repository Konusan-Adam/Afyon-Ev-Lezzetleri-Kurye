const YEREL_TAMAMLANAN_SIPARISLER_KEY = 'afyon_tamamlanan_siparisler_v1';
const YEREL_HAKEDIS_HAREKETLERI_KEY = 'afyon_hakedis_hareketleri_v1';
const OTURUM_ANAHTARI = 'afyon_oturum_kullanici';

export function yerelTamamlananSiparisleriGetir(): any[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const ham = localStorage.getItem(YEREL_TAMAMLANAN_SIPARISLER_KEY);
    const parsed = ham ? JSON.parse(ham) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function yerelTamamlananSiparisKaydet(belge: any): void {
  if (typeof localStorage === 'undefined' || !belge) return;
  try {
    const mevcut = yerelTamamlananSiparisleriGetir();
    const kod = belge.siparis_kodu || belge.siparisKodu || belge.id;
    const indeks = mevcut.findIndex(
      (s) => s.id === belge.id || (kod && (s.siparis_kodu === kod || s.siparisKodu === kod))
    );
    if (indeks >= 0) {
      mevcut[indeks] = { ...mevcut[indeks], ...belge };
    } else {
      mevcut.unshift(belge);
    }
    localStorage.setItem(YEREL_TAMAMLANAN_SIPARISLER_KEY, JSON.stringify(mevcut.slice(0, 300)));
  } catch {
    // Depolama hatası yoksayılır
  }
}

export function yerelHakedisHareketleriniGetir(): any[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const ham = localStorage.getItem(YEREL_HAKEDIS_HAREKETLERI_KEY);
    const parsed = ham ? JSON.parse(ham) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function yerelHakedisHareketiKaydet(hareket: any): void {
  if (typeof localStorage === 'undefined' || !hareket?.id) return;
  try {
    const mevcut = yerelHakedisHareketleriniGetir();
    const indeks = mevcut.findIndex((h) => h.id === hareket.id);
    if (indeks >= 0) {
      mevcut[indeks] = { ...mevcut[indeks], ...hareket };
    } else {
      mevcut.unshift(hareket);
    }
    localStorage.setItem(YEREL_HAKEDIS_HAREKETLERI_KEY, JSON.stringify(mevcut.slice(0, 500)));
  } catch {
    // Depolama hatası yoksayılır
  }
}

export function oturumKuryeBakiyesiniSenkronizeEt(
  kuryeId: string,
  yeniBakiye: number,
  yeniToplamTeslimat: number
): void {
  if (typeof localStorage === 'undefined' || !kuryeId) return;
  try {
    const ham = localStorage.getItem(OTURUM_ANAHTARI);
    if (!ham) return;
    const oturum = JSON.parse(ham);
    if (oturum && (oturum.kimlik === kuryeId || oturum.id === kuryeId)) {
      oturum.bakiye = yeniBakiye;
      oturum.toplam_teslimat = yeniToplamTeslimat;
      oturum.tamamlanan_siparis = yeniToplamTeslimat;
      localStorage.setItem(OTURUM_ANAHTARI, JSON.stringify(oturum));
    }
  } catch {
    // Yoksay
  }
}
