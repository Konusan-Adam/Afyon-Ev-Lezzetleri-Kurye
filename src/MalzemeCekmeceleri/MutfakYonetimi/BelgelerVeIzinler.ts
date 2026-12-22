/**
 * 🦁 Afyon Ev Lezzetleri — Mutfak / Üretici Yasal Belgeler ve İzinler Modülü
 *
 * Yasal Dayanaklar:
 * 1. 1593 Sayılı Umumi Hıfzıssıhha Kanunu & Hijyen Eğitimi Yönetmeliği (MEB / Halk Eğitim)
 * 2. Vergi Levhası (Ticari İşletme / Belgeli Mutfak) veya 193 Sayılı GVK Madde 9 Kapsamında GVK Onaylı Esnaf Muafiyeti
 */

import {
  SATICI_TURU_ETIKETLERI,
  VERGI_BELGE_TURU_ETIKETLERI,
  type SaticiTuru,
  type VergiBelgeTuru
} from '@/src/veritabani/VeriTipleri';

export type BelgeOnayDurumu = 'onay_bekliyor' | 'onaylandi' | 'reddedildi' | 'yuklenmedi';

export interface AsciYasalBelgeleri {
  // Satıcı ve Belge Türü
  saticiTuru?: SaticiTuru;
  vergiBelgeTuru?: VergiBelgeTuru;

  // 1. Hijyen Belgesi
  hijyenBelgesiVarMi: boolean;
  hijyenBarkodNo?: string;
  hijyenBelgeGorseliUrl?: string;
  hijyenVerilisTarihi?: string;
  hijyenKurum?: string; // Örn: Afyonkarahisar Halk Eğitimi Merkezi
  hijyenOnayDurumu: BelgeOnayDurumu;
  hijyenRedSebebi?: string;

  // 2. Vergi / Muafiyet Belgesi (Vergi Levhalı veya GVK Onaylı)
  esnafMuafiyetVarMi: boolean;
  vergiMuafiyetNo?: string;
  vergiDairesi?: string; // Örn: Afyonkarahisar Kocatepe Vergi Dairesi
  muafiyetBelgeGorseliUrl?: string;
  muafiyetVerilisTarihi?: string;
  muafiyetOnayDurumu: BelgeOnayDurumu;
  muafiyetRedSebebi?: string;

  vergiLevhaliMi?: boolean;
  vergiLevhaNo?: string;
  vergiLevhaGorseliUrl?: string;
  vergiLevhaOnayDurumu?: BelgeOnayDurumu;
  gvkOnayliMi?: boolean;

  // 3. Genel Uyumluluk
  sonGuncellemeTarihi: string;
}

export const RESMI_BELGE_REHBERI = {
  hijyen: {
    baslik: 'MEB Onaylı Hijyen Eğitimi Belgesi',
    kanun: '1593 Sayılı Umumi Hıfzıssıhha Kanunu & Hijyen Eğitimi Yönetmeliği',
    nasilAlinir: 'Afyonkarahisar Merkez ve İlçe Halk Eğitimi Merkezlerinden veya e-Yaygın sistemi üzerinden 8 saatlik eğitimi tamamlayarak e-Devlet onaylı barkodlu belgenizi hemen alabilirsiniz.',
    eDevletLink: 'https://www.turkiye.gov.tr/meb-sertifika-bilgileri-sorgulama',
    zorunluMu: true,
  },
  esnafMuafiyeti: {
    baslik: 'Vergi / Muafiyet Belgesi (Vergi Levhalı / GVK Onaylı)',
    kanun: 'Vergi Usul Kanunu (Vergi Levhası) veya 193 Sayılı Gelir Vergisi Kanunu 9. Madde (GVK Onaylı Esnaf Muafiyeti)',
    nasilAlinir: 'Ticari işletmeler Vergi Levhası ile, esnaf muafiyeti kapsamındaki üreticiler ise İnteraktif Vergi Dairesi (ivd.gib.gov.tr) veya e-Devlet üzerinden GVK Onaylı Esnaf Muafiyeti Belgesi alarak başvurusunu tamamlayabilir.',
    eDevletLink: 'https://dijital.gib.gov.tr',
    zorunluMu: true,
  },
  vergiLevhasi: {
    baslik: 'Vergi Levhalı Ticari İşletme Belgesi',
    kanun: 'Vergi Usul Kanunu Kapsamında Güncel Vergi Levhası',
    nasilAlinir: 'Dijital Vergi Dairesi (dijital.gib.gov.tr) üzerinden güncel barkodlu Vergi Levhanızı indirip yükleyebilirsiniz.',
    eDevletLink: 'https://dijital.gib.gov.tr',
    zorunluMu: false,
  },
  secenekler: {
    vergiBelgeTurleri: VERGI_BELGE_TURU_ETIKETLERI,
    saticiTurleri: SATICI_TURU_ETIKETLERI
  }
};
