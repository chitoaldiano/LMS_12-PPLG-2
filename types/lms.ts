export type UserRole = "admin" | "guru" | "siswa" | "kepsek" | "kurikulum";

export interface UserItem {
  _id: string;
  nama: string;
  username?: string;
  email?: string;
  password?: string;
  role: UserRole;
  noTelepon?: string;
  jenisKelamin?: "Laki-laki" | "Perempuan" | "";
  alamat?: string;
  status?: string;
  foto?: string;
  nis?: string;
  nisn?: string;
  kelas?: string;
  jurusan?: string;
  nip?: string;
  mataPelajaran?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface WaliKelasPopulated {
  _id: string;
  nama: string;
}

export interface KelasItem {
  _id: string;
  namaKelas: string;
  tingkat: "X" | "XI" | "XII" | string;
  jurusan: string;
  tahunAjaran?: string;
  kapasitas?: number | null;
  waliKelas?: WaliKelasPopulated | string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface PengajarMapelItem {
  guru: {
    _id: string;
    nama: string;
    email?: string;
  } | string;
  kelas: string[];
}

export interface MataPelajaranItem {
  _id: string;
  nama: string;
  kode?: string;
  kelompok: "Umum" | "Kejuruan" | string;
  jurusan?: string;
  kkm?: number;
  pengajar?: PengajarMapelItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PengumumanItem {
  _id: string;
  judul: string;
  isi: string;
  target: "semua" | "guru" | "siswa";
  prioritas: "biasa" | "penting";
  pembuat?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface GuruPopulated {
  _id: string;
  nama: string;
}

export interface SiswaPopulated {
  _id: string;
  nama: string;
  nis?: string;
  nisn?: string;
  kelas?: string;
}

export interface MateriItem {
  _id: string;
  judul: string;
  mataPelajaran: string;
  kelas: string;
  tipe: "pdf" | "link";
  fileUrl: string;
  namaFile?: string;
  guru?: GuruPopulated | string;
  createdAt?: string;
  updatedAt?: string;
}

export interface TugasSubmission {
  _id?: string;
  siswa: SiswaPopulated | string;
  fileUrl: string;
  namaFile?: string | null;
  tipe: "link" | "pdf" | "foto";
  waktuKumpul: string | Date;
  terlambat?: boolean;
  nilai?: number | null;
  catatan?: string | null;
}

export interface TugasItem {
  _id: string;
  judul: string;
  deskripsi?: string;
  fileUrl?: string | null;
  namaFile?: string | null;
  mataPelajaran: string;
  kelas: string;
  guru: GuruPopulated | string;
  deadline: string;
  submissions?: TugasSubmission[];
  pengumpulan?: TugasSubmission | null;
  jumlahKumpul?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface SoalItem {
  pertanyaan: string;
  pilihan: string[];
  jawabanBenar?: number;
  poinBenar?: number;
  poinSalah?: number;
  jawabanSaya?: number | null;
}

export interface AttemptItem {
  siswa: SiswaPopulated | string;
  jawaban: number[];
  skor: number;
  poin?: number;
  poinMaks?: number;
  benar?: number;
  salah?: number;
  kosong?: number;
  pelanggaran?: number;
  waktuSelesai: string | Date;
}

export interface KuisItem {
  _id: string;
  judul: string;
  deskripsi?: string;
  mataPelajaran: string;
  kelas: string;
  guru: GuruPopulated | string;
  durasiMenit: number;
  deadline?: string | Date | null;
  acak?: boolean;
  tampilkanNilai?: boolean;
  soal: SoalItem[];
  attempts?: AttemptItem[];
  attemptSaya?: AttemptItem | null;
  sudahDikerjakan?: boolean;
  sedangBerjalan?: boolean;
  jumlahSoal?: number;
  status?: "aktif" | "nonaktif";
  createdAt?: string;
  updatedAt?: string;
}

export interface NilaiItem {
  _id: string;
  siswa: SiswaPopulated | string;
  guru: GuruPopulated | string;
  mataPelajaran: string;
  kelas: string;
  jurusan?: string;
  jenis: "kuis" | "ujian_online" | "tugas" | "penilaian_manual";
  nilai: number;
  createdAt?: string;
  updatedAt?: string;
}

export type SumberNilaiSiswa = "tugas" | "kuis" | "ujian_online" | "penilaian_manual";

export interface NilaiSiswaItem {
  id: string;
  sumber: "tugas" | "kuis" | "nilai_manual";
  jenis: SumberNilaiSiswa;
  jenisLabel: string;
  judul: string;
  mataPelajaran: string;
  guruNama: string;
  nilai: number | null;
  nilaiDisembunyikan?: boolean;
  catatan?: string | null;
  tanggal: string | null;
  kkm: number;
  isRemed: boolean;
}

export interface RingkasanMapelSiswa {
  mataPelajaran: string;
  kkm: number;
  jumlahNilai: number;
  rataRata: number | null;
  tuntas: number;
  remed: number;
}

export interface RingkasanNilaiSiswa {
  totalItem: number;
  rataRata: number | null;
  tertinggi: number | null;
  terendah: number | null;
  tuntas: number;
  remed: number;
}

export interface AktivitasItem {
  label?: string;
  judul?: string;
  waktu: string | undefined;
}

export interface PasswordResetRequestItem {
  _id: string;
  user: {
    _id: string;
    nama: string;
    role: UserRole;
    username?: string;
    email?: string;
    nisn?: string;
    nip?: string;
    kelas?: string;
  } | null;
  identifier: string;
  catatan?: string;
  status: "pending" | "approved" | "rejected";
  diprosesOleh?: { _id: string; nama: string } | null;
  waktuDiproses?: string | null;
  createdAt?: string;
  updatedAt?: string;
}
