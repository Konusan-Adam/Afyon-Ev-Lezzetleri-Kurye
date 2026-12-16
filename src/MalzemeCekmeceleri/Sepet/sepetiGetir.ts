import { SepetElemani } from '@/src/veritabani/VeriTipleri';
import { mariaDbKoleksiyonGetir } from '@/src/veritabani/MariaDbIstemcisi';

export async function veritabanindanSepetiGetir(musteriId: string): Promise<SepetElemani[]> {
  const tumSepetElemanlari = await mariaDbKoleksiyonGetir<SepetElemani>('sepet_elemanlari', 200, {
    yetkiliMi: false
  });
  return tumSepetElemanlari.filter(e => e.musteri_id === musteriId);
}
