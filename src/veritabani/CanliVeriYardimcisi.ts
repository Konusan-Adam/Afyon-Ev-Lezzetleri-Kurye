export * from './GercekVeriYardimcisi';
import { 
  TestSiparis, 
  TestKurye, 
  HakedisCekimTalebi, 
  TestMusteri, 
  TestVaryasyonSablonu, 
  TestIptalGerekcesi, 
  ReklamAyarlari,
  AnaAfisOgesi,
  TepeBantOgesi,
  KareReklamOgesi,
  AnaAfisAyari
} from './GercekVeriYardimcisi';
import { MusteriAdresi, GelAlSubesi, KategoriTipi, KampanyaTipi, MutfakTipi, YemekTipi } from './VeriTipleri';

export const TEST_KATEGORILERI: KategoriTipi[] = [];
export const TEST_KAMPANYALARI: KampanyaTipi[] = [];
export const TEST_MUTFAKLARI: MutfakTipi[] = [];
export const TEST_YEMEKLERI: YemekTipi[] = [];
export const TEST_SIPARISLERI: TestSiparis[] = [];
export const TEST_KURYELERI: TestKurye[] = [];
export const TEST_HAKEDIS_TALEPLERI: HakedisCekimTalebi[] = [];
export const TEST_MUSTERILERI: TestMusteri[] = [];
export const TEST_VARYASYON_SABLONLARI: TestVaryasyonSablonu[] = [];
export const TEST_IPTAL_GEREKCELERI: TestIptalGerekcesi[] = [];
export const TEST_KURYE_TESLIMATLARI: any[] = [];
export const TEST_DEGERLENDIRMELERI: any[] = [];

export const VARSAYILAN_KATEGORILERI = TEST_KATEGORILERI;
export const VARSAYILAN_KAMPANYALARI = TEST_KAMPANYALARI;
export const VARSAYILAN_MUTFAKLARI = TEST_MUTFAKLARI;
export const VARSAYILAN_YEMEKLERI = TEST_YEMEKLERI;
export const VARSAYILAN_SIPARISLERI = TEST_SIPARISLERI;
export const VARSAYILAN_KURYELERI = TEST_KURYELERI;
export const VARSAYILAN_HAKEDIS_TALEPLERI = TEST_HAKEDIS_TALEPLERI;
export const VARSAYILAN_MUSTERILERI = TEST_MUSTERILERI;
export const VARSAYILAN_VARYASYON_SABLONLARI = TEST_VARYASYON_SABLONLARI;
export const VARSAYILAN_IPTAL_GEREKCELERI = TEST_IPTAL_GEREKCELERI;

export const testSiparisDurumGuncelle = async (id: string, durum: string, aciklama?: string) => {};
export const testSepeteEkle = async (yemek: any) => {};
export const testSepetiGetir = async () => [];
export const testKuryeKonumuGetir = async (id: string) => ({enlem: 0, boylam: 0});
export const testGelAlSubeleriGetir = async () => [];
export const testYemekGuncelle = async (id: string, veri: any) => {};
export const testYemekSil = async (id: string) => {};
export const testYeniYemekEkle = async (yemek: any) => {};
export const testHakedisDurumGuncelle = async (id: string, durum: string, aciklama?: string) => {};
export const testKuryeEkle = async (kurye: any) => {};
export const testKuryeGuncelle = async (id: string, veri: any) => {};
export const testKuryeSil = async (id: string) => {};
export const testMusteriEkle = async (musteri: any) => {};
export const testMusteriGuncelle = async (id: string, veri: any) => {};
export const testMusteriSil = async (id: string) => {};
export const testMutfakEkle = async (mutfak: any) => {};
export const testMutfakGuncelle = async (id: string, veri: any) => {};
export const testMutfakSil = async (id: string) => {};
export const testVaryasyonSablonuEkle = async (sablon: any) => {};
export const testVaryasyonSablonuGuncelle = async (id: string, veri: any) => {};
export const testVaryasyonSablonuSil = async (id: string) => {};
export const testKategoriEkle = async (kategori: any) => {};
export const testKategoriGuncelle = async (id: string, veri: any) => {};
export const testKategoriSil = async (id: string) => {};
export const testAltKategoriEkle = async (alt: any) => {};
export const testAltKategoriSil = async (id: string) => {};
export const testSepetElemaniSil = async (id: string) => {};

export const TEST_GEL_AL_SUBELERI: GelAlSubesi[] = [];
export const reklamAyarlariniGetir = (): ReklamAyarlari => {
  try {
    const kayitli = localStorage.getItem('afyon_reklam_ayarlari');
    if (kayitli) {
      return JSON.parse(kayitli);
    }
  } catch {}
  return {
    tepeBantAktif: false,
    tepeMetin: '',
    afisAktif: false,
    afisBaslik: '',
    afisAciklama: '',
    afisGorselUrl: '',
    kareReklamAktif: false,
    kareBaslik: '',
    kareAciklama: '',
    kareGorselUrl: '',
    tepeBantListesi: [],
    anaAfisListesi: [],
    kareReklamListesi: []
  };
};

export const reklamAyarlariniKaydet = (ayarlar: ReklamAyarlari) => {
  try {
    localStorage.setItem('afyon_reklam_ayarlari', JSON.stringify(ayarlar));
  } catch {}
};
