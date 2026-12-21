import {
  guncellemeGerekliMi,
  guvenliHttpsAdresiMi,
  surumDahaYeniMi
} from './SurumKarsilastirici';
import type { ApkKaynakAyarlari } from './ApkKaynakAyarServisi';

export interface ApkMetaBilgisi {
  version: string;
  versionCode: number;
  builtAt: string;
  builtTimestamp: number;
  apkFileName?: string;
}

export interface YeniApkSurumBilgisi {
  surumAdi: string;
  surumKodu: number;
  derlemeZamani: number;
  yayinTarihiMetni: string;
  indirmeAdresi: string;
  aciklama?: string;
}

interface YerelSurumBaglami {
  yerelKod: number;
  yerelSurum: string;
  yerelZaman: number;
}

function surumBilgisiOlustur(
  surumAdi: string,
  surumKodu: number,
  derlemeZamani: number,
  indirmeAdresi: string,
  aciklama: string
): YeniApkSurumBilgisi {
  const gecerliZaman = derlemeZamani > 0 ? derlemeZamani : Date.now();
  return {
    surumAdi: surumAdi || '1.0.0',
    surumKodu,
    derlemeZamani: gecerliZaman,
    yayinTarihiMetni: derlemeZamani > 0 ? new Date(gecerliZaman).toLocaleString('tr-TR') : '',
    indirmeAdresi,
    aciklama
  };
}

function adayDahaYeniMi(aday: YeniApkSurumBilgisi, mevcut: YeniApkSurumBilgisi): boolean {
  if (aday.surumAdi && mevcut.surumAdi) {
    if (surumDahaYeniMi(aday.surumAdi, mevcut.surumAdi)) return true;
    if (surumDahaYeniMi(mevcut.surumAdi, aday.surumAdi)) return false;
  }
  if (aday.surumKodu > 0 && mevcut.surumKodu > 0 && aday.surumKodu !== mevcut.surumKodu) {
    return aday.surumKodu > mevcut.surumKodu;
  }
  return aday.derlemeZamani > mevcut.derlemeZamani;
}

async function githubReleaseKontrolEt(
  repo: string,
  yerel: YerelSurumBaglami
): Promise<YeniApkSurumBilgisi | null> {
  try {
    const yanit = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if (!yanit.ok) return null;

    const release = await yanit.json();
    const varliklar: any[] = Array.isArray(release.assets) ? release.assets : [];
    const apkVarligi = varliklar.find((v) => String(v.name || '').toLowerCase().endsWith('.apk'));
    const metaVarligi = varliklar.find((v) => String(v.name || '') === 'apk-meta.json');
    const indirmeAdresi = String(apkVarligi?.browser_download_url || '');
    if (!guvenliHttpsAdresiMi(indirmeAdresi)) return null;

    let uzakZaman = release.published_at ? Date.parse(release.published_at) : 0;
    let uzakKod = 0;
    let uzakSurum = String(release.tag_name || '').replace(/^v/i, '').trim();

    // GitHub API varlık yanıtı veya browser_download_url WebView CORS engeline takılabilir; sessiz dene
    if (metaVarligi?.browser_download_url && guvenliHttpsAdresiMi(metaVarligi.browser_download_url)) {
      try {
        const metaYanit = await fetch(metaVarligi.browser_download_url, { cache: 'no-store' });
        if (metaYanit.ok) {
          const meta: ApkMetaBilgisi = await metaYanit.json();
          uzakZaman = Number(meta.builtTimestamp || uzakZaman);
          uzakKod = Number(meta.versionCode || 0);
          uzakSurum = String(meta.version || uzakSurum).trim();
        }
      } catch {
        // CORS veya ağ hatasında release tag_name üzerinden sürüm karşılaştırması yapılır
      }
    }

    if (
      guncellemeGerekliMi({
        ...yerel,
        uzakKod,
        uzakSurum,
        uzakZaman
      })
    ) {
      return surumBilgisiOlustur(
        uzakSurum || yerel.yerelSurum,
        uzakKod || yerel.yerelKod + 1,
        uzakZaman,
        indirmeAdresi,
        String(release.name || 'Yeni Afyon Kurye APK sürümü GitHub Releases üzerinde yayında.')
      );
    }
  } catch {
    // GitHub API erişilemezse diğer kaynaklara devam et
  }
  return null;
}

async function githubDalKontrolEt(
  repo: string,
  yerel: YerelSurumBaglami
): Promise<YeniApkSurumBilgisi | null> {
  const dallar = ['main', 'master'];
  const kokYollar = ['public', 'android/cikti', ''];

  for (const dal of dallar) {
    for (const altYol of kokYollar) {
      const yolOneki = altYol ? `${altYol}/` : '';
      const metaUrl = `https://raw.githubusercontent.com/${repo}/${dal}/${yolOneki}apk-meta.json`;
      try {
        const metaYanit = await fetch(metaUrl, { cache: 'no-store' });
        if (!metaYanit.ok) continue;
        const meta: ApkMetaBilgisi = await metaYanit.json();
        const apkAdi = meta.apkFileName || 'afyon-kurye.apk';
        const indirmeAdresi = `https://raw.githubusercontent.com/${repo}/${dal}/${yolOneki}${apkAdi}`;

        const uzakKod = Number(meta.versionCode || 0);
        const uzakSurum = String(meta.version || '').trim();
        const uzakZaman = Number(meta.builtTimestamp || 0);

        if (
          guvenliHttpsAdresiMi(indirmeAdresi) &&
          guncellemeGerekliMi({ ...yerel, uzakKod, uzakSurum, uzakZaman })
        ) {
          return surumBilgisiOlustur(
            uzakSurum,
            uzakKod || yerel.yerelKod + 1,
            uzakZaman,
            indirmeAdresi,
            'GitHub deposundaki güncel Afyon Kurye APK paketi hazır.'
          );
        }
      } catch {
        // Sıradaki yolu dene
      }
    }
  }
  return null;
}

async function canliSunucuKontrolEt(
  sunucuAdresi: string,
  yerel: YerelSurumBaglami,
  dogrudanApkAdresi: string = ''
): Promise<YeniApkSurumBilgisi | null> {
  if (!guvenliHttpsAdresiMi(sunucuAdresi)) return null;
  const temizKok = sunucuAdresi.replace(/\/+$/, '');
  try {
    const metaYanit = await fetch(`${temizKok}/apk-meta.json`, { cache: 'no-store' });
    if (!metaYanit.ok) return null;
    const meta: ApkMetaBilgisi = await metaYanit.json();
    const uzakKod = Number(meta.versionCode || 0);
    const uzakSurum = String(meta.version || '').trim();
    const uzakZaman = Number(meta.builtTimestamp || 0);

    if (guncellemeGerekliMi({ ...yerel, uzakKod, uzakSurum, uzakZaman })) {
      const apkAdi = meta.apkFileName || 'afyon-kurye.apk';
      const indirmeAdresi = guvenliHttpsAdresiMi(dogrudanApkAdresi)
        ? dogrudanApkAdresi
        : `${temizKok}/${apkAdi}`;
      return surumBilgisiOlustur(
        uzakSurum,
        uzakKod || yerel.yerelKod + 1,
        uzakZaman,
        indirmeAdresi,
        'Güncel Afyon Kurye APK paketi indirilmeye hazır.'
      );
    }
  } catch {
    // Sunucu erişilemezse null dön
  }
  return null;
}

export async function uzakApkSurumuAra(
  ayarlar: ApkKaynakAyarlari,
  yerel: YerelSurumBaglami
): Promise<YeniApkSurumBilgisi | null> {
  const kontroller: Promise<YeniApkSurumBilgisi | null>[] = [];

  if (ayarlar.githubDeposu) {
    kontroller.push(githubReleaseKontrolEt(ayarlar.githubDeposu, yerel));
    kontroller.push(githubDalKontrolEt(ayarlar.githubDeposu, yerel));
  }

  if (ayarlar.canliSunucuAdresi) {
    kontroller.push(
      canliSunucuKontrolEt(ayarlar.canliSunucuAdresi, yerel, ayarlar.dogrudanApkAdresi)
    );
  }

  const sonuclar = await Promise.all(kontroller);
  let enIyi: YeniApkSurumBilgisi | null = null;

  for (const aday of sonuclar) {
    if (!aday) continue;
    if (!enIyi || adayDahaYeniMi(aday, enIyi)) {
      enIyi = aday;
    }
  }

  return enIyi;
}
