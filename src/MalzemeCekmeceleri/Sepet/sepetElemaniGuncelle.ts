import {
  mariaDbBelgeSil,
  mariaDbBelgeKaydet,
  mariaDbKoleksiyonGetir,
} from '@/src/veritabani/MariaDbIstemcisi';
import { SepetElemani } from '@/src/veritabani/VeriTipleri';

export async function veritabanindaSepetAdetiGuncelle(
  sepetId: string,
  yeniAdet: number
): Promise<boolean> {
  await mariaDbBelgeKaydet('sepet_elemanlari', sepetId, { adet: yeniAdet }, true, {
    yetkiliMi: false
  });
  return true;
}

export async function veritabanindanSepetElemaniniSil(sepetId: string): Promise<boolean> {
  await mariaDbBelgeSil('sepet_elemanlari', sepetId, { yetkiliMi: false });
  return true;
}

export async function veritabanindanMutfakSepetiniTemizle(
  musteriId: string,
  mutfakId: string
): Promise<boolean> {
  const tumElemanlar = await mariaDbKoleksiyonGetir<SepetElemani & { id: string }>(
    'sepet_elemanlari',
    200,
    { yetkiliMi: false }
  );
  const silinecekler = tumElemanlar.filter(
    (e) => e.musteri_id === musteriId && e.mutfak_id === mutfakId
  );

  for (const eleman of silinecekler) {
    if (eleman.id) {
      await mariaDbBelgeSil('sepet_elemanlari', eleman.id, { yetkiliMi: false });
    }
  }

  return true;
}
