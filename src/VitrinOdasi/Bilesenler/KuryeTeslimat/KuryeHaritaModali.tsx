import React, { useEffect, useRef } from 'react';
import { X, Navigation, MapPin, ExternalLink, Clock, AlertTriangle, Store } from 'lucide-react';
import L from 'leaflet';
import { haritaIkonlariOlustur } from '@/src/MalzemeCekmeceleri/CanliTakip/HaritaIkonlari';
import {
  gercekMesafeMetreHesapla,
  tahminiSureDakikaHesapla
} from '@/src/MalzemeCekmeceleri/CanliTakip/mesafeVeSureHesaplayici';
import { noktaKonumCozumle } from '@/src/MalzemeCekmeceleri/KuryeTeslimat/PaketBilgiYardimcisi';

export interface KuryeHaritaModaliProps {
  paket: any;
  kuryeKonum?: { enlem: number; boylam: number; mahalle?: string } | null;
  onKapat: () => void;
}

const AFYON_MERKEZ = { enlem: 38.7569, boylam: 30.5387 };

export const KuryeHaritaModali: React.FC<KuryeHaritaModaliProps> = ({
  paket,
  kuryeKonum,
  onKapat
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const { baslangicNoktasi, musteriNoktasi } = noktaKonumCozumle(paket);

  const durum = String(paket?.durum || '').toLowerCase().trim();
  const asama = String(paket?.asama || '').toLowerCase().trim();
  const teslimAlindiMi =
    durum === 'yolda' ||
    durum === 'kuryede' ||
    asama === 'kuryede' ||
    asama === 'kurye_geliyor_musteriye' ||
    paket?.kurye_teslim_aldi_mi === true;

  const kuryeEnlem = Number(kuryeKonum?.enlem) || AFYON_MERKEZ.enlem;
  const kuryeBoylam = Number(kuryeKonum?.boylam) || AFYON_MERKEZ.boylam;

  const oncelikliHedef = !teslimAlindiMi && baslangicNoktasi ? baslangicNoktasi : musteriNoktasi;
  const hedefMutfakMi = !teslimAlindiMi && Boolean(baslangicNoktasi);

  const mesafeMetre = gercekMesafeMetreHesapla(
    kuryeEnlem,
    kuryeBoylam,
    oncelikliHedef.enlem,
    oncelikliHedef.boylam
  );
  const tahminiSureDk = tahminiSureDakikaHesapla(mesafeMetre);

  useEffect(() => {
    if (!mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current).setView([kuryeEnlem, kuryeBoylam], 14);
    mapInstanceRef.current = map;

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap'
    }).addTo(map);

    const { mutfakIkonu, kuryeIkonu, musteriIkonu } = haritaIkonlariOlustur();
    const sinirNoktalari: [number, number][] = [[kuryeEnlem, kuryeBoylam]];

    L.marker([kuryeEnlem, kuryeBoylam], { icon: kuryeIkonu })
      .addTo(map)
      .bindPopup('<b>🛵 Kurye Konumu</b>');

    if (baslangicNoktasi) {
      L.marker([baslangicNoktasi.enlem, baslangicNoktasi.boylam], { icon: mutfakIkonu })
        .addTo(map)
        .bindPopup(
          `<b>🏪 ${baslangicNoktasi.ad}</b>${
            baslangicNoktasi.adres ? `<br/><span style="font-size:11px;">${baslangicNoktasi.adres}</span>` : ''
          }`
        );
      sinirNoktalari.push([baslangicNoktasi.enlem, baslangicNoktasi.boylam]);
    }

    const musteriEtiketi = musteriNoktasi.gercekKoordinatMi
      ? `<b>🏠 Müşteri: ${musteriNoktasi.ad}</b>`
      : `<b>⚠️ Yaklaşık Bölge: ${musteriNoktasi.ad}</b><br/><span style="font-size:11px;">Müşteri GPS konumu yok</span>`;

    L.marker([musteriNoktasi.enlem, musteriNoktasi.boylam], { icon: musteriIkonu })
      .addTo(map)
      .bindPopup(musteriEtiketi);
    sinirNoktalari.push([musteriNoktasi.enlem, musteriNoktasi.boylam]);

    if (!teslimAlindiMi && baslangicNoktasi) {
      L.polyline(
        [
          [kuryeEnlem, kuryeBoylam],
          [baslangicNoktasi.enlem, baslangicNoktasi.boylam]
        ],
        { color: '#f59e0b', weight: 4, dashArray: '6, 8', opacity: 0.95 }
      ).addTo(map);

      L.polyline(
        [
          [baslangicNoktasi.enlem, baslangicNoktasi.boylam],
          [musteriNoktasi.enlem, musteriNoktasi.boylam]
        ],
        { color: '#10b981', weight: 3, dashArray: '4, 8', opacity: 0.7 }
      ).addTo(map);
    } else {
      L.polyline(
        [
          [kuryeEnlem, kuryeBoylam],
          [musteriNoktasi.enlem, musteriNoktasi.boylam]
        ],
        { color: '#10b981', weight: 4, dashArray: '6, 8', opacity: 0.9 }
      ).addTo(map);
    }

    const bounds = L.latLngBounds(sinirNoktalari);
    map.fitBounds(bounds, { padding: [48, 48] });

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [kuryeEnlem, kuryeBoylam, baslangicNoktasi, musteriNoktasi, teslimAlindiMi]);

  const birincilNavLink = `https://www.google.com/maps/dir/?api=1&destination=${oncelikliHedef.enlem},${oncelikliHedef.boylam}`;
  const musteriNavLink = `https://www.google.com/maps/dir/?api=1&destination=${musteriNoktasi.enlem},${musteriNoktasi.boylam}`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200 font-sans">
      <div className="w-full max-w-3xl bg-[#140618] border border-purple-800 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[90dvh]">
        {/* Başlık Barı */}
        <div className="px-5 py-4 bg-[#230B2A] border-b border-purple-800/60 flex items-center justify-between text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-amber-500 text-[#180A1F] flex items-center justify-center font-bold shrink-0">
              <Navigation className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="font-sans font-bold text-sm text-amber-300 truncate">
                {hedefMutfakMi ? 'Alış & Teslimat Rotası' : 'Canlı Teslimat Rotası'} — #{paket?.siparis_kodu || paket?.siparisKodu || paket?.id}
              </h3>
              <p className="text-[11px] text-purple-200/75 truncate">
                {hedefMutfakMi && baslangicNoktasi
                  ? `${baslangicNoktasi.ad} → ${musteriNoktasi.adres}`
                  : musteriNoktasi.adres}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onKapat}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-purple-200 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Eksik Müşteri Koordinatı Uyarısı */}
        {!musteriNoktasi.gercekKoordinatMi && (
          <div className="px-4 py-2.5 bg-amber-950/90 border-b border-amber-500/40 text-amber-200 text-[11px] flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              Müşterinin GPS koordinatı kayıtlı değil — haritada Afyon merkez yaklaşık konumu gösteriliyor. Teslimatta adres metnini baz alın.
            </span>
          </div>
        )}

        {/* Harita Alanı */}
        <div className="relative h-[45dvh] min-h-[240px] sm:min-h-[340px] bg-[#100313]">
          <div ref={mapContainerRef} className="w-full h-full" />

          {/* Bilgi Kartı */}
          <div className="absolute top-3 left-3 z-[1000] bg-[#180A1F]/92 backdrop-blur-md border border-purple-700/80 rounded-2xl px-3.5 py-2.5 shadow-xl text-white flex items-center gap-3 text-xs">
            <div className="flex items-center gap-1.5 text-amber-300 font-bold">
              {hedefMutfakMi ? <Store className="w-3.5 h-3.5" /> : <Navigation className="w-3.5 h-3.5" />}
              <span>
                {hedefMutfakMi ? 'Alışa: ' : ''}
                {mesafeMetre > 1000 ? `${(mesafeMetre / 1000).toFixed(1)} km` : `${mesafeMetre} m`}
              </span>
            </div>
            <div className="h-4 w-px bg-purple-700/60" />
            <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
              <Clock className="w-3.5 h-3.5" />
              <span>~{tahminiSureDk} dk</span>
            </div>
          </div>
        </div>

        {/* Alt Aksiyon Barı */}
        <div className="p-4 bg-[#1C0922] border-t border-purple-800/60 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-purple-100 min-w-0">
            <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="font-semibold text-white truncate">
              {hedefMutfakMi && baslangicNoktasi ? baslangicNoktasi.ad : musteriNoktasi.ad}
            </span>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <a
              href={birincilNavLink}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-[#180A1F] font-black text-xs flex items-center gap-2 shadow-sm transition-all cursor-pointer"
            >
              <span>{hedefMutfakMi ? 'Alış Noktasına Git' : 'Google Haritalarda Aç'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>

            {hedefMutfakMi && musteriNoktasi.gercekKoordinatMi && (
              <a
                href={musteriNavLink}
                target="_blank"
                rel="noopener noreferrer"
                className="py-2.5 px-3.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center gap-1.5 transition-colors"
              >
                <span>Müşteri</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}

            <button
              type="button"
              onClick={onKapat}
              className="py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/20 text-purple-100 font-semibold text-xs transition-colors cursor-pointer"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
