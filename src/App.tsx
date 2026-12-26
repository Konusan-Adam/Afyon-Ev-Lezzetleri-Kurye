import React from 'react';
import { TemaSaglayici } from './OrtakHavuz/TemaHafizasi';
import { KullaniciSaglayici, kullaniciHafizasiKullan } from './OrtakHavuz/KullaniciHafizasi';
import { KuryePaneli } from './VitrinOdasi/KuryePaneli/KuryePaneli';
import { KuryeGirisEkrani } from './VitrinOdasi/KuryePaneli/KuryeGirisEkrani';
import { HataSiniri } from './VitrinOdasi/Bilesenler/HataSiniri';
import { SistemDurumuKapisi } from './VitrinOdasi/Bilesenler/SistemDurumuKapisi';
import { kuryePaneleGirebilirMi } from './MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';

const KuryeUygulamaIcerigi: React.FC = () => {
  const { aktifKullanici } = kullaniciHafizasiKullan();

  if (!kuryePaneleGirebilirMi(aktifKullanici)) {
    return <KuryeGirisEkrani />;
  }

  return <KuryePaneli />;
};

export default function App() {
  return (
    <HataSiniri>
      <SistemDurumuKapisi>
        <TemaSaglayici>
          <KullaniciSaglayici>
            <main className="min-h-dvh bg-[#0C020E]">
              <KuryeUygulamaIcerigi />
            </main>
          </KullaniciSaglayici>
        </TemaSaglayici>
      </SistemDurumuKapisi>
    </HataSiniri>
  );
}

