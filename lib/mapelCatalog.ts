// lib/mapelCatalog.ts
// Katalog resmi mata pelajaran SMK per kelompok & jurusan.
// Digunakan agar admin dan kurikulum tinggal memilih mata pelajaran (tidak input manual).

export const JURUSAN_SEKOLAH = [
  "MPLB",
  "PPLG",
  "TJKT",
  "PERHOTELAN",
  "BDR",
  "DKV",
] as const;

export type JurusanSekolah = (typeof JURUSAN_SEKOLAH)[number];

export interface KatalogMapelItem {
  nama: string;
  kode: string;
  kelompok: "Umum" | "Kejuruan";
  jurusan: string; // "" untuk Umum (semua jurusan)
  kkmDefault: number;
}

export const KATALOG_MAPEL_UMUM: KatalogMapelItem[] = [
  { nama: "Pendidikan Agama dan Budi Pekerti", kode: "PAB", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Pendidikan Pancasila", kode: "PP", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Bahasa Indonesia", kode: "BIND", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Matematika", kode: "MTK", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Bahasa Inggris", kode: "BING", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Sejarah", kode: "SEJ", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Pendidikan Jasmani, Olahraga, dan Kesehatan", kode: "PJOK", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Seni Budaya", kode: "SBD", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Informatika", kode: "INF", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Projek IPAS", kode: "IPAS", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Projek Kreatif dan Kewirausahaan", kode: "PKK", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Bahasa Sunda", kode: "BSUN", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
  { nama: "Bimbingan Konseling", kode: "BK", kelompok: "Umum", jurusan: "", kkmDefault: 75 },
];

export const KATALOG_MAPEL_KEJURUAN: Record<JurusanSekolah, KatalogMapelItem[]> = {
  MPLB: [
    { nama: "Dasar-dasar Manajemen Perkantoran dan Layanan Bisnis", kode: "DD-MPLB", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Teknologi Perkantoran", kode: "TPK", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Pengelolaan Kearsipan", kode: "ARS", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Korespondensi dan Komunikasi Bisnis", kode: "KKB", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Administrasi Humas dan Keprotokolan", kode: "AHK", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Pengelolaan Keuangan Sederhana", kode: "PKS", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Otomatisasi Tata Kelola Kepegawaian", kode: "OTK", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
    { nama: "Pengelolaan Sarana dan Prasarana", kode: "PSP", kelompok: "Kejuruan", jurusan: "MPLB", kkmDefault: 75 },
  ],
  PPLG: [
    { nama: "Dasar-dasar Pengembangan Perangkat Lunak dan Gim", kode: "DD-PPLG", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Pemrograman Dasar", kode: "PD", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Pemrograman Web", kode: "PW", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Pemrograman Berorientasi Objek", kode: "PBO", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Basis Data", kode: "BD", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Pemrograman Perangkat Bergerak", kode: "PPB", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Pengembangan Gim", kode: "PG", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
    { nama: "Produk Kreatif dan Kewirausahaan PPLG", kode: "PKK-PPLG", kelompok: "Kejuruan", jurusan: "PPLG", kkmDefault: 75 },
  ],
  TJKT: [
    { nama: "Dasar-dasar Teknik Jaringan Komputer dan Telekomunikasi", kode: "DD-TJKT", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Komputer dan Jaringan Dasar", kode: "KJD", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Administrasi Infrastruktur Jaringan", kode: "AIJ", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Administrasi Sistem Jaringan", kode: "ASJ", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Teknologi Layanan Jaringan", kode: "TLJ", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Keamanan Jaringan", kode: "KJ", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Teknologi Jaringan Kabel dan Nirkabel", kode: "TJKN", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
    { nama: "Fiber Optik dan Telekomunikasi", kode: "FO", kelompok: "Kejuruan", jurusan: "TJKT", kkmDefault: 75 },
  ],
  PERHOTELAN: [
    { nama: "Dasar-dasar Perhotelan", kode: "DD-PH", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Front Office", kode: "FOH", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Housekeeping", kode: "HSK", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Laundry", kode: "LND", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Food and Beverage Service", kode: "FBS", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Industri Perhotelan dan Pariwisata", kode: "IPP", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
    { nama: "Komunikasi dan Bahasa Asing Perhotelan", kode: "KBP", kelompok: "Kejuruan", jurusan: "PERHOTELAN", kkmDefault: 75 },
  ],
  BDR: [
    { nama: "Dasar-dasar Pemasaran dan Bisnis Retail", kode: "DD-BDR", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Marketing dan Riset Pasar", kode: "MKT", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Bisnis Online dan E-Commerce", kode: "BOE", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Pengelolaan Bisnis Retail", kode: "PBR", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Penataan Produk (Visual Merchandising)", kode: "PPD", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Digital Marketing dan Konten Promosi", kode: "DMK", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
    { nama: "Komunikasi Bisnis dan Pelayanan Pelanggan", kode: "KBPP", kelompok: "Kejuruan", jurusan: "BDR", kkmDefault: 75 },
  ],
  DKV: [
    { nama: "Dasar-dasar Desain Komunikasi Visual", kode: "DD-DKV", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Desain Grafis dan Tipografi", kode: "DGT", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Fotografi dan Videografi", kode: "FV", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Ilustrasi dan Menggambar Digital", kode: "IMD", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Desain Publikasi dan Periklanan", kode: "DPP", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Pengolahan Audio dan Video", kode: "PAV", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Animasi dan Motion Graphic", kode: "AMG", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
    { nama: "Desain UI/UX dan Media Interaktif", kode: "UIX", kelompok: "Kejuruan", jurusan: "DKV", kkmDefault: 75 },
  ],
};

export const SEMUA_KATALOG_MAPEL: KatalogMapelItem[] = [
  ...KATALOG_MAPEL_UMUM,
  ...JURUSAN_SEKOLAH.flatMap((j) => KATALOG_MAPEL_KEJURUAN[j]),
];
