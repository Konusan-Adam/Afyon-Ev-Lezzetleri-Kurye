import { SepetElemani } from '@/src/veritabani/VeriTipleri';
import { mariaDbBelgeEkle } from '@/src/veritabani/MariaDbIstemcisi';

export async function veritabaninaSepeteEkle(
  musteriId: string,
  mutfakId: string,
  yemekId: string,
  adet: number,
  birimFiyat: number
): Promise<SepetElemani | null> {
  const yeniSepetElemani: Omit<SepetElemani, 'id'> = {
    musteri_id: musteriId,
    mutfak_id: mutfakId,
    yemek_id: yemekId,
    adet: adet,
    birim_fiyat: birimFiyat,
    eklenme_tarihi: new Date().toISOString()
  };

  const id = await mariaDbBelgeEkle('sepet_elemanlari', yeniSepetElemani, {
    yetkiliMi: false
  });
  return id ? { id, ...yeniSepetElemani } : null;
}
