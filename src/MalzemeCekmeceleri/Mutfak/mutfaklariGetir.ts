import { useState, useEffect } from 'react';
import { Mutfak } from '@/src/veritabani/VeriTipleri';
import {
  CANLI_POLLING_MS,
  mariaDbKoleksiyonDinle,
  mariaDbKoleksiyonGetir
} from '@/src/veritabani/MariaDbIstemcisi';

export function mutfakOnayliMi(m: any): boolean {
  if (!m) return false;
  if (m.askida_mi === true) return false;
  if (m.onay_durumu === 'reddedildi') return false;
  if (m.onayli_mi === false) return false;
  return true;
}

export function mutfaklariGetir() {
  const [mutfaklar, setMutfaklar] = useState<Mutfak[]>([]);
  const [yukleniyor, setYukleniyor] = useState<boolean>(true);
  const [hata, setHata] = useState<string | null>(null);

  useEffect(() => {
    let iptal = false;
    let dinlemeDurdur = () => {};

    async function getir() {
      setYukleniyor(true);
      try {
        const gelenMutfaklar = await mariaDbKoleksiyonGetir<Mutfak>('mutfaklar', 200, {
          yetkiliMi: false
        });
        if (!iptal) {
          setMutfaklar(gelenMutfaklar.filter(mutfakOnayliMi));
          setYukleniyor(false);
        }

        dinlemeDurdur = mariaDbKoleksiyonDinle<Mutfak>(
          'mutfaklar',
          (guncelMutfaklar) => {
            if (!iptal && guncelMutfaklar) {
              setMutfaklar(guncelMutfaklar.filter(mutfakOnayliMi));
            }
          },
          200,
          CANLI_POLLING_MS,
          undefined,
          { yetkiliMi: false }
        );
      } catch (err: any) {
        if (!iptal) {
          console.error('MariaDB mutfak çekme hatası:', err);
          setHata('Mutfaklar getirilirken hata oluştu');
          setYukleniyor(false);
        }
      }
    }

    getir();
    return () => {
      iptal = true;
      dinlemeDurdur();
    };
  }, []);

  return { mutfaklar, yukleniyor, hata };
}
