import { useState, useEffect } from 'react';
import { GelAlSubesi } from '@/src/veritabani/VeriTipleri';
import { koleksiyonuCanliDinle, belgeKaydet, belgeSil } from '@/src/veritabani/FirebaseKoleksiyonServisi';

export const BASLANGIC_GEL_AL_SUBELERI: GelAlSubesi[] = [
  {
    id: 'sube-1',
    kimlik: 'sube-1',
    ad: 'Zafer Meydanı Gel-Al Noktası',
    adres: 'Zafer Meydanı No:3 Afyon Merkez',
    ilce: 'Merkez',
    mahalle: 'Cumhuriyet Mah.',
    calisma_saatleri: '09:00 - 22:00',
    hazirlanma_suresi: '15-20 dk',
    telefon: '0272 213 00 01',
    acik_mi: true
  },
  {
    id: 'sube-2',
    kimlik: 'sube-2',
    ad: 'Park Afyon AVM Gel-Al Teslimat Masası',
    adres: 'Güvenevler Mah. İnönü Cad. No:2 Park Afyon Zemin Kat',
    ilce: 'Merkez',
    mahalle: 'Güvenevler Mah.',
    calisma_saatleri: '10:00 - 22:00',
    hazirlanma_suresi: '20-25 dk',
    telefon: '0272 214 00 02',
    acik_mi: true
  }
];

export function gelAlSubeleriGetir(): {
  subeler: GelAlSubesi[];
  yukleniyor: boolean;
  subeEkle: (yeniSube: Omit<GelAlSubesi, 'id' | 'kimlik'>) => Promise<boolean>;
  subeGuncelle: (subeId: string, guncelVeri: Partial<GelAlSubesi>) => Promise<boolean>;
  subeSil: (subeId: string) => Promise<boolean>;
} {
  const [subeler, setSubeler] = useState<GelAlSubesi[]>(BASLANGIC_GEL_AL_SUBELERI);
  const [yukleniyor, setYukleniyor] = useState<boolean>(true);

  useEffect(() => {
    let iptal = false;
    let tohumDenedi = false;

    const dinlemeDurdur = koleksiyonuCanliDinle<GelAlSubesi>('gel_al_subeleri', async (guncelSubeler) => {
      if (iptal) return;
      if (guncelSubeler && guncelSubeler.length > 0) {
        setSubeler(guncelSubeler);
      } else if (!tohumDenedi) {
        tohumDenedi = true;
        for (const s of BASLANGIC_GEL_AL_SUBELERI) {
          if (s.id) {
            await belgeKaydet('gel_al_subeleri', s.id, s);
          }
        }
        if (!iptal) setSubeler(BASLANGIC_GEL_AL_SUBELERI);
      }
      if (!iptal) setYukleniyor(false);
    });

    return () => {
      iptal = true;
      dinlemeDurdur();
    };
  }, []);

  const subeEkle = async (yeniSube: Omit<GelAlSubesi, 'id' | 'kimlik'>): Promise<boolean> => {
    const id = `sube-${Date.now()}`;
    const veri: GelAlSubesi = {
      ...yeniSube,
      id,
      kimlik: id,
      acik_mi: yeniSube.acik_mi !== false
    };

    const basarili = await belgeKaydet('gel_al_subeleri', id, veri);
    if (basarili) {
      setSubeler(eski => [...eski, veri]);
      return true;
    }
    return false;
  };

  const subeGuncelle = async (subeId: string, guncelVeri: Partial<GelAlSubesi>): Promise<boolean> => {
    const basarili = await belgeKaydet('gel_al_subeleri', subeId, guncelVeri);
    if (basarili) {
      setSubeler(eski => eski.map(s => (s.id === subeId || s.kimlik === subeId) ? { ...s, ...guncelVeri } : s));
      return true;
    }
    return false;
  };

  const subeSil = async (subeId: string): Promise<boolean> => {
    const basarili = await belgeSil('gel_al_subeleri', subeId);
    if (basarili) {
      setSubeler(eski => eski.filter(s => s.id !== subeId && s.kimlik !== subeId));
      return true;
    }
    return false;
  };

  return { subeler, yukleniyor, subeEkle, subeGuncelle, subeSil };
}
