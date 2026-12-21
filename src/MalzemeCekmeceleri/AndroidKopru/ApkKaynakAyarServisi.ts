import { mariaDbBelgeGetir } from '@/src/veritabani/MariaDbIstemcisi';
import { guvenliHttpsAdresiMi } from './SurumKarsilastirici';

export interface ApkKaynakAyarlari {
  githubDeposu: string;
  canliSunucuAdresi: string;
  dogrudanApkAdresi: string;
}

export const VARSAYILAN_GITHUB_DEPOSU = 'Konusan-Adam/Afyon-Ev-Lezzetleri-Kurye';
export const VARSAYILAN_CANLI_SUNUCU = 'https://kurye-brown.vercel.app';

const ORTAM_GITHUB_DEPOSU = (import.meta.env.VITE_GITHUB_RELEASES_REPO || '').trim();
const ORTAM_CANLI_SUNUCU = (import.meta.env.VITE_CANLI_APK_SUNUCU_URL || '').trim();
const DEPO_ANAHTAR = 'afyon_github_apk_depo';
const SUNUCU_ANAHTAR = 'afyon_canli_apk_url';

function gecerliGithubDeposuMu(deger: string): boolean {
  return /^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(deger.trim());
}

function gecerliUzakSunucuMu(adres: string): boolean {
  if (!guvenliHttpsAdresiMi(adres)) return false;
  try {
    const host = new URL(adres).hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === 'appassets.androidplatform.net'
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export async function apkKaynakAyarlariniGetir(): Promise<ApkKaynakAyarlari> {
  let githubDeposu = gecerliGithubDeposuMu(ORTAM_GITHUB_DEPOSU) ? ORTAM_GITHUB_DEPOSU : '';
  let canliSunucuAdresi = gecerliUzakSunucuMu(ORTAM_CANLI_SUNUCU) ? ORTAM_CANLI_SUNUCU : '';
  let dogrudanApkAdresi = '';

  if (typeof window !== 'undefined') {
    try {
      const yerelDepo = (localStorage.getItem(DEPO_ANAHTAR) || '').trim();
      const yerelSunucu = (localStorage.getItem(SUNUCU_ANAHTAR) || '').trim();
      if (!githubDeposu && gecerliGithubDeposuMu(yerelDepo)) githubDeposu = yerelDepo;
      if (!canliSunucuAdresi && gecerliUzakSunucuMu(yerelSunucu)) canliSunucuAdresi = yerelSunucu;
    } catch {
      // Depolama erişilemezse yoksay
    }
  }

  if (!githubDeposu || !canliSunucuAdresi || !dogrudanApkAdresi) {
    try {
      const veri = await mariaDbBelgeGetir<Record<string, unknown>>('genel_ayarlar', 'apk_guncelleme');
      if (veri) {
        const fbDepo = String(veri.github_repo || veri.githubDeposu || '').trim();
        const fbSunucu = String(veri.canli_sunucu_url || veri.canliSunucuAdresi || '').trim();
        const fbApk = String(veri.apk_url || veri.dogrudanApkAdresi || '').trim();

        if (!githubDeposu && gecerliGithubDeposuMu(fbDepo)) githubDeposu = fbDepo;
        if (!canliSunucuAdresi && gecerliUzakSunucuMu(fbSunucu)) canliSunucuAdresi = fbSunucu;
        if (guvenliHttpsAdresiMi(fbApk)) dogrudanApkAdresi = fbApk;
      }
    } catch {
      // İzin yoksa veya çevrimdışıysa sessizce devam et
    }
  }

  if (!githubDeposu) {
    githubDeposu = VARSAYILAN_GITHUB_DEPOSU;
  }

  if (!canliSunucuAdresi) {
    if (typeof window !== 'undefined' && gecerliUzakSunucuMu(window.location?.origin || '')) {
      canliSunucuAdresi = window.location.origin;
    } else {
      canliSunucuAdresi = VARSAYILAN_CANLI_SUNUCU;
    }
  }

  return { githubDeposu, canliSunucuAdresi, dogrudanApkAdresi };
}
