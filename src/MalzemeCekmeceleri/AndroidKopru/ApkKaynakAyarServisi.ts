import { doc, getDoc } from 'firebase/firestore';
import { canliFirebaseAktifMi, firebaseVeritabani } from '@/src/veritabani/FirebaseIstemcisi';
import { guvenliHttpsAdresiMi } from './SurumKarsilastirici';

export interface ApkKaynakAyarlari {
  githubDeposu: string;
  canliSunucuAdresi: string;
  dogrudanApkAdresi: string;
}

const ORTAM_GITHUB_DEPOSU = (import.meta.env.VITE_GITHUB_RELEASES_REPO || '').trim();
const ORTAM_CANLI_SUNUCU = (import.meta.env.VITE_CANLI_APK_SUNUCU_URL || '').trim();
const DEPO_ANAHTAR = 'afyon_github_apk_depo';
const SUNUCU_ANAHTAR = 'afyon_canli_apk_url';

function gecerliGithubDeposuMu(deger: string): boolean {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(deger.trim());
}

export async function apkKaynakAyarlariniGetir(): Promise<ApkKaynakAyarlari> {
  let githubDeposu = gecerliGithubDeposuMu(ORTAM_GITHUB_DEPOSU) ? ORTAM_GITHUB_DEPOSU : '';
  let canliSunucuAdresi = guvenliHttpsAdresiMi(ORTAM_CANLI_SUNUCU) ? ORTAM_CANLI_SUNUCU : '';
  let dogrudanApkAdresi = '';

  if (typeof window !== 'undefined') {
    try {
      const yerelDepo = (localStorage.getItem(DEPO_ANAHTAR) || '').trim();
      const yerelSunucu = (localStorage.getItem(SUNUCU_ANAHTAR) || '').trim();
      if (!githubDeposu && gecerliGithubDeposuMu(yerelDepo)) githubDeposu = yerelDepo;
      if (!canliSunucuAdresi && guvenliHttpsAdresiMi(yerelSunucu)) canliSunucuAdresi = yerelSunucu;
    } catch {
      // Depolama erişilemezse yoksay
    }
  }

  if ((!githubDeposu || !canliSunucuAdresi) && canliFirebaseAktifMi()) {
    try {
      const belge = await getDoc(doc(firebaseVeritabani, 'genel_ayarlar', 'apk_guncelleme'));
      if (belge.exists()) {
        const veri = belge.data() as Record<string, unknown>;
        const fbDepo = String(veri.github_repo || veri.githubDeposu || '').trim();
        const fbSunucu = String(veri.canli_sunucu_url || veri.canliSunucuAdresi || '').trim();
        const fbApk = String(veri.apk_url || veri.dogrudanApkAdresi || '').trim();

        if (!githubDeposu && gecerliGithubDeposuMu(fbDepo)) githubDeposu = fbDepo;
        if (!canliSunucuAdresi && guvenliHttpsAdresiMi(fbSunucu)) canliSunucuAdresi = fbSunucu;
        if (guvenliHttpsAdresiMi(fbApk)) dogrudanApkAdresi = fbApk;
      }
    } catch {
      // İzin yoksa veya çevrimdışıysa sessizce devam et
    }
  }

  if (
    !canliSunucuAdresi &&
    typeof window !== 'undefined' &&
    window.location?.protocol === 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1' &&
    guvenliHttpsAdresiMi(window.location.origin)
  ) {
    canliSunucuAdresi = window.location.origin;
  }

  return { githubDeposu, canliSunucuAdresi, dogrudanApkAdresi };
}
