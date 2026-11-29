import React from 'react';
import { TemaSaglayici } from './OrtakHavuz/TemaHafizasi';
import { AramaVeFiltreSaglayici } from './OrtakHavuz/AramaVeFiltreHafizasi';
import { KullaniciSaglayici, kullaniciHafizasiKullan } from './OrtakHavuz/KullaniciHafizasi';
import { KuryePaneli } from './VitrinOdasi/KuryePaneli/KuryePaneli';
import { KuryeGirisEkrani } from './VitrinOdasi/KuryePaneli/KuryeGirisEkrani';
import { kuryeHesabiAktifMi } from './MalzemeCekmeceleri/KuryeTeslimat/kuryeKimlikServisi';

const KuryeUygulamaIcerigi: React.FC = () => {
  const { aktifKullanici } = kullaniciHafizasiKullan();

  if (!kuryeHesabiAktifMi(aktifKullanici)) {
    return <KuryeGirisEkrani />;
  }

  return <KuryePaneli />;
};

export default function App() {
  return (
    <TemaSaglayici>
      <AramaVeFiltreSaglayici>
        <KullaniciSaglayici>
          <main className="min-h-screen bg-[#0C020E]">
            <KuryeUygulamaIcerigi />
          </main>
        </KullaniciSaglayici>
      </AramaVeFiltreSaglayici>
    </TemaSaglayici>
  );
}
