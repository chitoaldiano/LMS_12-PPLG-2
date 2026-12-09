"use client";

import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import { UbahPasswordForm } from "@/components/ProfilPanel";
import { verifyClientSession, logoutClient } from "@/lib/clientSession";
import { unduhFileDariApi } from "@/lib/downloadFile";
import {
  MAX_TUGAS_GURU_PDF_BYTES,
  bacaPdfKeDataUrl,
  bukaLampiranDataUrl,
} from "@/lib/fileUpload";
import type {
  UserItem,
  MateriItem,
  TugasItem,
  TugasSubmission,
  KuisItem,
  AttemptItem,
  NilaiItem,
  KelasItem,
  MataPelajaranItem,
  SiswaPopulated,
} from "@/types/lms";

const PATHS: Record<string, string> = {
  beranda: "M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5Z",
  materi: "M5 4h11a2 2 0 0 1 2 2v14l-7-3-7 3V6a2 2 0 0 1 1-1Z",
  tugas: "M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
  kuis: "M9 11l3 3 8-8M4 4h9M4 9h5M4 14h9M4 19h5",
  nilai: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  profil: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c0-4 3.6-6 8-6s8 2 8 6",
  logout: "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9",
};

const NAV = [
  ["beranda", "Beranda"],
  ["materi", "Materi"],
  ["tugas", "Tugas"],
  ["kuis", "Kuis"],
  ["nilai", "Nilai"],
  ["profil", "Profil"],
];

const fmt = (d: string | Date | undefined | null) =>
  d ? new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-";
const fmtJam = (d: string | Date | undefined | null) =>
  d ? new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "-";

function waktuRelatif(tanggal: string | Date | undefined | null): string {
  if (!tanggal) return "";
  const detik = Math.floor((Date.now() - new Date(tanggal).getTime()) / 1000);
  if (detik < 60) return "Baru saja";
  const menit = Math.floor(detik / 60);
  if (menit < 60) return `${menit} menit lalu`;
  const jam = Math.floor(menit / 60);
  if (jam < 24) return `${jam} jam lalu`;
  const hari = Math.floor(jam / 24);
  return `${hari} hari lalu`;
}

function Ico({ k, className = "w-[18px] h-[18px]" }: { k: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className}>
      <path d={PATHS[k] || PATHS.beranda} />
    </svg>
  );
}

function Box({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-[#F0DCE8] shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-[#F0DCE8] flex items-center justify-between gap-3 flex-wrap">
        <h2 className="font-bold text-[#59234F] text-base">{title}</h2>
        {action}
      </div>
      {children}
    </div>
  );
}

const Kosong = ({ text }: { text: string }) => <p className="px-6 py-10 text-sm text-[#B596AA] text-center">{text}</p>;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <label className="block text-xs font-semibold text-[#81506F] mb-1.5">{label}</label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-2 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] transition";
const btnPrimary = "px-4 py-2 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-50";
const btnGhost = "px-3.5 py-1.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition";

interface GuruTugasItem extends TugasItem {
  jumlahKumpul?: number;
}

interface GuruKuisItem extends KuisItem {
  jumlahMengerjakan?: number;
  rataRata?: number | null;
}

interface HasilKuisDetail extends KuisItem {
  attempts: AttemptItem[];
  jumlahSoal: number;
  totalPoinMaks?: number;
  hasDetailJawaban?: boolean;
}

interface GuruRekapColumn {
  key: string;
  label: string;
  align: "left" | "center" | "right";
  isNumeric?: boolean;
  isScore?: boolean;
}

interface GuruRekapRow {
  no: number;
  siswaId: string;
  nis: string;
  nama: string;
  kelas: string;
  values: Record<string, string | number | null>;
  nilaiAkhir: number;
  isRemed: boolean;
  keterangan: "Remed" | "Tuntas";
}

interface GuruRekapData {
  columns: GuruRekapColumn[];
  rows: GuruRekapRow[];
  allRowsCount: number;
  ringkasan: {
    jumlahSiswa: number;
    tuntas: number;
    remed: number;
    rataRata: number;
    tertinggi: number;
    terendah: number;
  };
}

interface ImportPreviewData {
  soal: {
    pertanyaan: string;
    pilihan: string[];
    jawabanBenar: number;
    poinBenar: number;
    poinSalah: number;
  }[];
  error: string[];
  peringatan: string[];
  totalPoin: number;
}

export default function GuruDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<UserItem | null>(null);
  const [nav, setNav] = useState("beranda");
  const [loading, setLoading] = useState(true);

  const [materi, setMateri] = useState<MateriItem[]>([]);
  const [tugas, setTugas] = useState<GuruTugasItem[]>([]);
  const [kuisList, setKuisList] = useState<GuruKuisItem[]>([]);
  const [nilaiList, setNilaiList] = useState<NilaiItem[]>([]);
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaranItem[]>([]);

  // Notifikasi bell & mobile navigation
  const [bellOpen, setBellOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cariTeksGuru, setCariTeksGuru] = useState("");
  const [searchOpenGuru, setSearchOpenGuru] = useState(false);

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace("#", "").toLowerCase();
      if (["beranda", "materi", "tugas", "kuis", "nilai", "profil"].includes(hash)) {
        setNav(hash);
      }
    };
    handleHash();
    window.addEventListener("hashchange", handleHash);
    return () => window.removeEventListener("hashchange", handleHash);
  }, []);

  useEffect(() => {
    let active = true;
    const s = localStorage.getItem("lms_user");
    if (!s) {
      router.push("/login");
      return;
    }
    const u: UserItem = JSON.parse(s);
    if (u.role !== "guru") {
      router.push("/login");
      return;
    }
    setUser(u);
    setProfilForm({ noTelepon: u.noTelepon || "", alamat: u.alamat || "", foto: u.foto || "" });
    muat(u);
    verifyClientSession("guru").then((verified) => {
      if (!active) return;
      if (!verified) {
        router.push("/login");
      } else {
        setUser(verified);
      }
    });
    return () => {
      active = false;
    };
  }, [router]);

  async function muat(u: UserItem) {
    setLoading(true);
    const j = async <T,>(url: string): Promise<T[]> => {
      try {
        const res = await fetch(url);
        const r = await res.json();
        return r.success && Array.isArray(r.data) ? r.data : [];
      } catch {
        return [];
      }
    };
    const [m, t, k, n, kls, mpl] = await Promise.all([
      j<MateriItem>(`/api/materi?guru=${u._id}`),
      j<GuruTugasItem>(`/api/tugas?guru=${u._id}`),
      j<GuruKuisItem>(`/api/kuis?guru=${u._id}`),
      j<NilaiItem>(`/api/nilai?guru=${u._id}`),
      j<KelasItem>(`/api/kelas`),
      j<MataPelajaranItem>(`/api/mapel`),
    ]);
    setMateri(m); setTugas(t); setKuisList(k); setNilaiList(n); setKelasList(kls); setMapelList(mpl);
    setLoading(false);
  }

  async function logout() {
    await logoutClient();
    router.push("/login");
  }

  // Daftar mata pelajaran guru (tidak manual: ambil dari pengampu atau daftar master mapel)
  const daftarMapel = user?.mataPelajaran?.length
    ? user.mataPelajaran
    : mapelList.map((m) => m.nama);

  function mapelCocokKelas(namaMapel: string, namaKelas: string): boolean {
    if (!namaMapel || !namaKelas) return true;
    return kelasUntukMapel(namaMapel).some((k) => k.namaKelas === namaKelas);
  }

  function mapelUntukKelas(namaKelas: string): string[] {
    if (!namaKelas) return daftarMapel;
    return daftarMapel.filter((nama) => mapelCocokKelas(nama, namaKelas));
  }

  function kelasUntukMapel(namaMapel: string): KelasItem[] {
    if (!namaMapel) return kelasList;
    const mapelObj = mapelList.find(
      (m) => m.nama.toLowerCase() === namaMapel.trim().toLowerCase()
    );
    const jMapel = (mapelObj?.jurusan || "").trim().toUpperCase();

    // Jika guru ini ditugaskan ke kelas tertentu pada mapel tersebut, tampilkan kelas penugasannya
    if (mapelObj && user?._id && Array.isArray(mapelObj.pengajar)) {
      const tugasGuru = mapelObj.pengajar.find((p) => {
        const gid = typeof p.guru === "object" && p.guru !== null ? p.guru._id : String(p.guru);
        return gid === user._id;
      });
      if (tugasGuru && Array.isArray(tugasGuru.kelas) && tugasGuru.kelas.length > 0) {
        const setAssigned = new Set(tugasGuru.kelas);
        const filtered = kelasList.filter(
          (k) => setAssigned.has(k.namaKelas) && (!jMapel || (k.jurusan || "").trim().toUpperCase() === jMapel)
        );
        if (filtered.length > 0) return filtered;
      }
    }

    if (!jMapel) return kelasList;
    return kelasList.filter(
      (k) => (k.jurusan || "").trim().toUpperCase() === jMapel
    );
  }

  // ===================== MATERI =====================
  const [showMateriForm, setShowMateriForm] = useState(false);
  const [materiEditId, setMateriEditId] = useState<string | null>(null);
  const [materiForm, setMateriForm] = useState<{
    judul: string;
    mataPelajaran: string;
    kelas: string;
    tipe: "link" | "pdf";
    fileUrl: string;
    namaFile: string;
  }>({ judul: "", mataPelajaran: "", kelas: "", tipe: "link", fileUrl: "", namaFile: "" });
  const [savingMateri, setSavingMateri] = useState(false);
  const [pesanMateri, setPesanMateri] = useState("");

  function bukaEditMateri(m: MateriItem) {
    setMateriEditId(m._id);
    setMateriForm({
      judul: m.judul || "",
      mataPelajaran: m.mataPelajaran || "",
      kelas: m.kelas || "",
      tipe: m.tipe === "pdf" ? "pdf" : "link",
      fileUrl: m.fileUrl || "",
      namaFile: m.namaFile || "",
    });
    setPesanMateri("");
    setShowMateriForm(true);
  }

  async function pilihFileMateri(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const fileUrl = await bacaPdfKeDataUrl(file, MAX_TUGAS_GURU_PDF_BYTES);
      setMateriForm((f) => ({ ...f, fileUrl, namaFile: file.name }));
      setPesanMateri("");
    } catch (err: unknown) {
      setPesanMateri(err instanceof Error ? err.message : "Gagal mengunggah file PDF");
    }
  }

  async function simpanMateri() {
    if (!user) return;
    if (!materiForm.judul || !materiForm.mataPelajaran || !materiForm.kelas || !materiForm.fileUrl) {
      return setPesanMateri("Judul, mata pelajaran, kelas, dan file/link wajib diisi");
    }
    setSavingMateri(true);
    const isEdit = Boolean(materiEditId);
    const r = await fetch(isEdit ? `/api/materi/${materiEditId}` : "/api/materi", {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...materiForm, guru: user._id }),
    }).then((x) => x.json());
    setSavingMateri(false);
    if (r.success) {
      setMateriEditId(null);
      setMateriForm({ judul: "", mataPelajaran: "", kelas: "", tipe: "link", fileUrl: "", namaFile: "" });
      setShowMateriForm(false);
      setPesanMateri("");
      muat(user);
    } else {
      setPesanMateri(r.message || "Gagal menyimpan materi");
    }
  }

  async function hapusMateri(id: string) {
    if (!user) return;
    if (!window.confirm("Yakin mau hapus materi ini?")) return;
    const r = await fetch(`/api/materi/${id}`, { method: "DELETE" }).then((x) => x.json());
    if (r.success) muat(user);
  }

  // ===================== TUGAS =====================
  const [showTugasForm, setShowTugasForm] = useState(false);
  const [tugasEditId, setTugasEditId] = useState<string | null>(null);
  const [tugasForm, setTugasForm] = useState({
    judul: "",
    deskripsi: "",
    fileUrl: "",
    namaFile: "",
    mataPelajaran: "",
    kelas: "",
    deadline: "",
  });
  const [savingTugas, setSavingTugas] = useState(false);
  const [pesanTugas, setPesanTugas] = useState("");
  const [previewFotoTugas, setPreviewFotoTugas] = useState<{ url: string; nama: string } | null>(null);

  function toDatetimeLocal(iso?: string | Date | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function bukaEditTugas(t: GuruTugasItem) {
    setTugasEditId(t._id);
    setTugasForm({
      judul: t.judul || "",
      deskripsi: t.deskripsi || "",
      fileUrl: t.fileUrl || "",
      namaFile: t.namaFile || "",
      mataPelajaran: t.mataPelajaran || "",
      kelas: t.kelas || "",
      deadline: toDatetimeLocal(t.deadline),
    });
    setPesanTugas("");
    setShowTugasForm(true);
  }

  async function pilihFileTugas(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await bacaPdfKeDataUrl(file, MAX_TUGAS_GURU_PDF_BYTES);
      setTugasForm((f) => ({ ...f, fileUrl: dataUrl, namaFile: file.name }));
      setPesanTugas("");
    } catch (err: unknown) {
      setPesanTugas(err instanceof Error ? err.message : "Gagal membaca file PDF");
    }
  }

  async function simpanTugas() {
    if (!user) return;
    if (!tugasForm.judul || !tugasForm.mataPelajaran || !tugasForm.kelas || !tugasForm.deadline) {
      return setPesanTugas("Judul, mata pelajaran, kelas, dan deadline wajib diisi");
    }
    if (!tugasForm.deskripsi.trim() && !tugasForm.fileUrl) {
      return setPesanTugas("Isi deskripsi tugas atau unggah file PDF tugas");
    }
    setSavingTugas(true);
    const isEdit = Boolean(tugasEditId);
    const r = await fetch(isEdit ? `/api/tugas/${tugasEditId}` : "/api/tugas", {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...tugasForm,
        fileUrl: tugasForm.fileUrl || null,
        namaFile: tugasForm.fileUrl ? tugasForm.namaFile || "tugas.pdf" : null,
        deadline: new Date(tugasForm.deadline).toISOString(),
        guru: user._id,
      }),
    }).then((x) => x.json());
    setSavingTugas(false);
    if (r.success) {
      setTugasEditId(null);
      setTugasForm({
        judul: "",
        deskripsi: "",
        fileUrl: "",
        namaFile: "",
        mataPelajaran: "",
        kelas: "",
        deadline: "",
      });
      setShowTugasForm(false);
      setPesanTugas("");
      muat(user);
    } else {
      setPesanTugas(r.message || "Gagal menyimpan tugas");
    }
  }

  async function hapusTugas(id: string) {
    if (!user) return;
    if (!window.confirm("Yakin mau hapus tugas ini? Semua kumpulan siswa ikut terhapus.")) return;
    const r = await fetch(`/api/tugas/${id}`, { method: "DELETE" }).then((x) => x.json());
    if (r.success) muat(user);
  }

  const [detailTugas, setDetailTugas] = useState<TugasItem | null>(null);
  const [nilaiInput, setNilaiInput] = useState<Record<string, string | number>>({});
  const [catatanInput, setCatatanInput] = useState<Record<string, string>>({});
  const [savingNilaiTugas, setSavingNilaiTugas] = useState("");

  async function lihatTugas(t: { _id: string }) {
    const r = await fetch(`/api/tugas/${t._id}`).then((x) => x.json());
    if (r.success) {
      setDetailTugas(r.data);
      const awal: Record<string, string | number> = {};
      const awalCatatan: Record<string, string> = {};
      (r.data.submissions || []).forEach((s: TugasSubmission) => {
        const sid = typeof s.siswa === "object" && s.siswa !== null ? s.siswa._id : String(s.siswa);
        awal[sid] = s.nilai ?? "";
        awalCatatan[sid] = s.catatan || "";
      });
      setNilaiInput(awal);
      setCatatanInput(awalCatatan);
    }
  }

  async function simpanNilaiTugas(siswaId: string) {
    if (!detailTugas) return;
    setSavingNilaiTugas(siswaId);
    const r = await fetch(`/api/tugas/${detailTugas._id}/nilai`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        siswaId,
        nilai: Number(nilaiInput[siswaId]),
        catatan: catatanInput[siswaId] ?? "",
      }),
    }).then((x) => x.json());
    setSavingNilaiTugas("");
    if (r.success) lihatTugas({ _id: detailTugas._id });
  }

  // ===================== KUIS MANUAL =====================
  const [showKuisForm, setShowKuisForm] = useState(false);
  const [kuisEditId, setKuisEditId] = useState<string | null>(null);
  const [kuisForm, setKuisForm] = useState({ judul: "", deskripsi: "", mataPelajaran: "", kelas: "", durasiMenit: 30, deadline: "", acak: false, tampilkanNilai: true });
  const [soalForm, setSoalForm] = useState([{ pertanyaan: "", pilihan: ["", "", "", ""], jawabanBenar: 0, poinBenar: 1, poinSalah: 0 }]);
  const [savingKuis, setSavingKuis] = useState(false);
  const [pesanKuis, setPesanKuis] = useState("");

  async function bukaEditKuis(k: GuruKuisItem) {
    setPesanKuis("");
    try {
      const res = await fetch(`/api/kuis/${k._id}?mode=edit`);
      const r = await res.json();
      if (!r.success || !r.data) return;
      const d = r.data as KuisItem;
      setKuisEditId(d._id);
      setKuisForm({
        judul: d.judul || "",
        deskripsi: d.deskripsi || "",
        mataPelajaran: d.mataPelajaran || "",
        kelas: d.kelas || "",
        durasiMenit: d.durasiMenit || 30,
        deadline: toDatetimeLocal(d.deadline),
        acak: Boolean(d.acak),
        tampilkanNilai: d.tampilkanNilai !== false,
      });
      setSoalForm(
        Array.isArray(d.soal) && d.soal.length > 0
          ? d.soal.map((s) => ({
              pertanyaan: s.pertanyaan || "",
              pilihan: Array.isArray(s.pilihan) && s.pilihan.length >= 2 ? s.pilihan : ["", "", "", ""],
              jawabanBenar: typeof s.jawabanBenar === "number" ? s.jawabanBenar : 0,
              poinBenar: typeof s.poinBenar === "number" ? s.poinBenar : 1,
              poinSalah: typeof s.poinSalah === "number" ? s.poinSalah : 0,
            }))
          : [{ pertanyaan: "", pilihan: ["", "", "", ""], jawabanBenar: 0, poinBenar: 1, poinSalah: 0 }]
      );
      setShowImportForm(false);
      setShowKuisForm(true);
    } catch {
      // Abaikan
    }
  }

  async function toggleStatusKuis(k: GuruKuisItem) {
    if (!user) return;
    const statusBaru = k.status === "nonaktif" ? "aktif" : "nonaktif";
    const r = await fetch(`/api/kuis/${k._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: statusBaru }),
    }).then((x) => x.json());
    if (r.success) muat(user);
  }

  async function toggleTampilNilaiKuis(k: GuruKuisItem) {
    if (!user) return;
    const tampilBaru = k.tampilkanNilai === false;
    const r = await fetch(`/api/kuis/${k._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tampilkanNilai: tampilBaru }),
    }).then((x) => x.json());
    if (r.success) muat(user);
  }

  function tambahSoal() {
    setSoalForm([...soalForm, { pertanyaan: "", pilihan: ["", "", "", ""], jawabanBenar: 0, poinBenar: 1, poinSalah: 0 }]);
  }
  function hapusSoal(i: number) {
    if (soalForm.length <= 1) return;
    setSoalForm(soalForm.filter((_, idx) => idx !== i));
  }
  function updatePertanyaan(i: number, value: string) {
    const baru = [...soalForm];
    baru[i] = { ...baru[i], pertanyaan: value };
    setSoalForm(baru);
  }
  function updatePilihan(i: number, pIdx: number, value: string) {
    const baru = [...soalForm];
    const pilihan = [...baru[i].pilihan];
    pilihan[pIdx] = value;
    baru[i] = { ...baru[i], pilihan };
    setSoalForm(baru);
  }
  function updateJawabanBenar(i: number, idx: number) {
    const baru = [...soalForm];
    baru[i] = { ...baru[i], jawabanBenar: idx };
    setSoalForm(baru);
  }

  async function simpanKuis() {
    if (!user) return;
    if (!kuisForm.judul || !kuisForm.mataPelajaran || !kuisForm.kelas) {
      return setPesanKuis("Judul, mata pelajaran, dan kelas wajib diisi");
    }
    const adaKosong = soalForm.some((s) => !s.pertanyaan || s.pilihan.some((p) => !p));
    if (adaKosong) return setPesanKuis("Semua soal & pilihan jawaban wajib diisi");

    setSavingKuis(true);
    const isEdit = Boolean(kuisEditId);
    const r = await fetch(isEdit ? `/api/kuis/${kuisEditId}` : "/api/kuis", {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...kuisForm,
        durasiMenit: Number(kuisForm.durasiMenit) || 30,
        deadline: kuisForm.deadline ? new Date(kuisForm.deadline).toISOString() : null,
        guru: user._id,
        soal: soalForm,
      }),
    }).then((x) => x.json());
    setSavingKuis(false);
    if (r.success) {
      setKuisEditId(null);
      setKuisForm({ judul: "", deskripsi: "", mataPelajaran: "", kelas: "", durasiMenit: 30, deadline: "", acak: false, tampilkanNilai: true });
      setSoalForm([{ pertanyaan: "", pilihan: ["", "", "", ""], jawabanBenar: 0, poinBenar: 1, poinSalah: 0 }]);
      setShowKuisForm(false);
      setPesanKuis("");
      muat(user);
    } else {
      setPesanKuis(r.message || "Gagal menyimpan kuis");
    }
  }

  async function hapusKuis(id: string) {
    if (!user) return;
    if (!window.confirm("Yakin mau hapus kuis ini? Semua hasil pengerjaan siswa ikut terhapus.")) return;
    const r = await fetch(`/api/kuis/${id}`, { method: "DELETE" }).then((x) => x.json());
    if (r.success) muat(user);
  }

  // ===================== KUIS IMPORT DARI FILE =====================
  const [showImportForm, setShowImportForm] = useState(false);
  const [importForm, setImportForm] = useState({ judul: "", mataPelajaran: "", kelas: "", durasiMenit: 30, deadline: "", acak: false, tampilkanNilai: true });
  const [importFile, setImportFile] = useState<File | null>(null);
  const [readingFile, setReadingFile] = useState(false);
  const [savingImport, setSavingImport] = useState(false);
  const [pesanImport, setPesanImport] = useState("");
  const [previewData, setPreviewData] = useState<ImportPreviewData | null>(null);

  function pilihFileImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = file.name.toLowerCase().slice(file.name.lastIndexOf("."));
    if (ext !== ".docx" && ext !== ".txt") {
      setPesanImport("Format file tidak didukung. Harap pilih file .docx atau .txt.");
      setImportFile(null);
      setPreviewData(null);
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setPesanImport("Ukuran file melebihi batas maksimal 2MB.");
      setImportFile(null);
      setPreviewData(null);
      return;
    }
    setImportFile(file);
    setPesanImport("");
    setPreviewData(null);
  }

  async function bacaFile() {
    if (!importFile) {
      setPesanImport("Pilih file kuis terlebih dahulu.");
      return;
    }
    setReadingFile(true);
    setPesanImport("");
    try {
      const formData = new FormData();
      formData.append("file", importFile);

      const res = await fetch("/api/kuis/import", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      setReadingFile(false);

      if (data.success && data.data) {
        setPreviewData(data.data);
      } else {
        setPesanImport(data.message || "Gagal membaca isi file kuis.");
      }
    } catch {
      setReadingFile(false);
      setPesanImport("Terjadi kesalahan koneksi saat membaca file.");
    }
  }

  async function simpanKuisImport() {
    if (!user) return;
    if (!importForm.judul || !importForm.mataPelajaran || !importForm.kelas) {
      setPesanImport("Judul kuis, mata pelajaran, dan kelas wajib diisi.");
      return;
    }
    if (!previewData || previewData.soal.length === 0) {
      setPesanImport("Belum ada soal yang terbaca dari file.");
      return;
    }
    if (previewData.error.length > 0) {
      setPesanImport("Terdapat kesalahan format pada file yang harus diperbaiki terlebih dahulu.");
      return;
    }

    setSavingImport(true);
    setPesanImport("");
    try {
      const res = await fetch("/api/kuis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          judul: importForm.judul,
          mataPelajaran: importForm.mataPelajaran,
          kelas: importForm.kelas,
          durasiMenit: Number(importForm.durasiMenit) || 30,
          deadline: importForm.deadline ? new Date(importForm.deadline).toISOString() : null,
          acak: !!importForm.acak,
          tampilkanNilai: !!importForm.tampilkanNilai,
          guru: user._id,
          soal: previewData.soal,
        }),
      });
      const r = await res.json();
      setSavingImport(false);
      if (r.success) {
        setShowImportForm(false);
        setImportForm({ judul: "", mataPelajaran: "", kelas: "", durasiMenit: 30, deadline: "", acak: false, tampilkanNilai: true });
        setImportFile(null);
        setPreviewData(null);
        setPesanImport("");
        muat(user);
      } else {
        setPesanImport(r.message || "Gagal menyimpan kuis hasil import.");
      }
    } catch {
      setSavingImport(false);
      setPesanImport("Terjadi kesalahan koneksi saat menyimpan kuis.");
    }
  }

  // ===================== LIHAT HASIL KUIS =====================
  const [hasilKuisDetail, setHasilKuisDetail] = useState<HasilKuisDetail | null>(null);
  const [kkmKuis, setKkmKuis] = useState<number>(75);
  const [hanyaRemedKuis, setHanyaRemedKuis] = useState(false);
  const [downloadingKuis, setDownloadingKuis] = useState<"xlsx" | "docx" | null>(null);
  const [errorExportKuis, setErrorExportKuis] = useState("");

  function cariKkmMapel(namaMapel?: string): number {
    if (!namaMapel) return 75;
    const found = mapelList.find((m) => m.nama.toLowerCase() === namaMapel.trim().toLowerCase());
    return found && typeof found.kkm === "number" ? found.kkm : 75;
  }

  async function lihatHasilKuis(k: { _id: string }) {
    if (!user) return;
    try {
      const r = await fetch(`/api/kuis/${k._id}/hasil?guru=${user._id}`).then((x) => x.json());
      if (r.success) {
        setHasilKuisDetail(r.data);
        setKkmKuis(cariKkmMapel(r.data?.mataPelajaran));
        setHanyaRemedKuis(false);
        setErrorExportKuis("");
      } else {
        alert(r.message || "Gagal memuat hasil kuis.");
      }
    } catch {
      alert("Terjadi kesalahan koneksi saat memuat hasil kuis.");
    }
  }

  async function unduhHasilKuis(format: "xlsx" | "docx") {
    if (!hasilKuisDetail || !user) return;
    setDownloadingKuis(format);
    setErrorExportKuis("");
    try {
      const qs = new URLSearchParams({
        format,
        jenis: "kuis",
        kuisId: hasilKuisDetail._id,
        guru: user._id,
        kkm: String(kkmKuis),
        hanyaRemed: String(hanyaRemedKuis),
      });
      const slugText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const fallback = `rekap-nilai-${slugText(hasilKuisDetail.mataPelajaran || "") || "kuis"}-${slugText(hasilKuisDetail.kelas || "") || "kelas"}.${format}`;
      await unduhFileDariApi(`/api/rekap/export?${qs.toString()}`, fallback);
    } catch (err: unknown) {
      setErrorExportKuis(err instanceof Error ? err.message : "Gagal mengunduh rekap hasil kuis.");
    } finally {
      setDownloadingKuis(null);
    }
  }

  function unduhCSV() {
    if (!hasilKuisDetail) return;
    const adaDetail = hasilKuisDetail.hasDetailJawaban !== false;
    const header = [
      "No",
      "NIS",
      "Nama Siswa",
      "Kelas",
      ...(adaDetail ? ["Benar", "Salah", "Kosong"] : []),
      "Skor (0-100)",
      "Poin Didapat",
      "Poin Maksimal",
      "Keterangan",
      "Pelanggaran",
      "Waktu Selesai",
    ];
    const daftar = hanyaRemedKuis
      ? (hasilKuisDetail.attempts || []).filter((a) => (a.skor ?? 0) < kkmKuis)
      : hasilKuisDetail.attempts || [];
    const rows = daftar.map((a, i) => {
      const siswaObj = typeof a.siswa === "object" && a.siswa !== null ? (a.siswa as SiswaPopulated) : null;
      const nama = siswaObj?.nama || "Siswa";
      const nis = siswaObj?.nis || "-";
      const kls = siswaObj?.kelas || "-";
      const ket = (a.skor ?? 0) < kkmKuis ? "Remed" : "Tuntas";
      return [
        i + 1,
        `"${nis.replace(/"/g, '""')}"`,
        `"${nama.replace(/"/g, '""')}"`,
        `"${kls}"`,
        ...(adaDetail ? [a.benar ?? 0, a.salah ?? 0, a.kosong ?? 0] : []),
        a.skor,
        a.poin ?? 0,
        a.poinMaks || hasilKuisDetail.totalPoinMaks || 0,
        ket,
        a.pelanggaran ?? 0,
        `"${fmtJam(a.waktuSelesai)}"`,
      ];
    });

    // Tambahkan UTF-8 BOM (\uFEFF) di awal string agar Microsoft Excel membukanya dengan benar
    const csvContent = "\uFEFF" + [header.join(","), ...rows.map((r) => r.join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `Hasil_Kuis_${hasilKuisDetail.judul.replace(/[^a-zA-Z0-9_-]/g, "_")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // ===================== NILAI MANUAL =====================
  const [showNilaiForm, setShowNilaiForm] = useState(false);
  const [nilaiForm, setNilaiForm] = useState<{
    siswa: string;
    mataPelajaran: string;
    kelas: string;
    jenis: "penilaian_manual" | "kuis" | "ujian_online" | "tugas";
    nilai: string;
  }>({ siswa: "", mataPelajaran: "", kelas: "", jenis: "penilaian_manual", nilai: "" });
  const [daftarSiswaKelas, setDaftarSiswaKelas] = useState<UserItem[]>([]);
  const [savingNilai, setSavingNilai] = useState(false);
  const [pesanNilai, setPesanNilai] = useState("");

  // ===================== REKAP NILAI GURU (KELAS & MAPEL) =====================
  const [rekapKelas, setRekapKelas] = useState("");
  const [rekapMapel, setRekapMapel] = useState("");
  const [rekapKkm, setRekapKkm] = useState<number>(75);
  const [rekapHanyaRemed, setRekapHanyaRemed] = useState(false);
  const [rekapData, setRekapData] = useState<GuruRekapData | null>(null);
  const [loadingRekap, setLoadingRekap] = useState(false);
  const [downloadingRekap, setDownloadingRekap] = useState<"xlsx" | "docx" | null>(null);
  const [errorExportRekap, setErrorExportRekap] = useState("");

  useEffect(() => {
    if (!rekapMapel) {
      setRekapKkm(75);
      return;
    }
    const found = mapelList.find((m) => m.nama.toLowerCase() === rekapMapel.trim().toLowerCase());
    setRekapKkm(found && typeof found.kkm === "number" ? found.kkm : 75);
  }, [rekapMapel, mapelList]);

  useEffect(() => {
    if (nav !== "nilai" || !user) return;
    setLoadingRekap(true);
    const qs = new URLSearchParams({
      jenis: "rekap",
      guru: user._id,
      kkm: String(rekapKkm),
      hanyaRemed: String(rekapHanyaRemed),
    });
    if (rekapKelas) qs.set("kelas", rekapKelas);
    if (rekapMapel) qs.set("mapel", rekapMapel);

    fetch(`/api/rekap?${qs.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        setRekapData(res.success && res.data ? res.data : null);
        setLoadingRekap(false);
      })
      .catch(() => {
        setRekapData(null);
        setLoadingRekap(false);
      });
  }, [nav, user, rekapKelas, rekapMapel, rekapKkm, rekapHanyaRemed, nilaiList]);

  async function unduhRekapGuru(format: "xlsx" | "docx") {
    if (!user) return;
    setDownloadingRekap(format);
    setErrorExportRekap("");
    try {
      const qs = new URLSearchParams({
        format,
        jenis: "rekap",
        guru: user._id,
        kkm: String(rekapKkm),
        hanyaRemed: String(rekapHanyaRemed),
      });
      if (rekapKelas) qs.set("kelas", rekapKelas);
      if (rekapMapel) qs.set("mapel", rekapMapel);
      const slugText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      const fallback = `rekap-nilai-${slugText(rekapMapel) || "semua-mapel"}-${slugText(rekapKelas) || "semua-kelas"}.${format}`;
      await unduhFileDariApi(`/api/rekap/export?${qs.toString()}`, fallback);
    } catch (err: unknown) {
      setErrorExportRekap(err instanceof Error ? err.message : "Gagal mengunduh rekap nilai.");
    } finally {
      setDownloadingRekap(null);
    }
  }

  function unduhCsvRekapGuru() {
    if (!rekapData || rekapData.rows.length === 0) return;
    const header = rekapData.columns.map((c) => c.label);
    const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const baris = rekapData.rows.map((r) =>
      rekapData.columns.map((c) => {
        if (c.key === "keterangan") return r.keterangan;
        const val = r.values[c.key];
        return val === null || val === undefined ? "-" : val;
      })
    );
    const csvContent = "\uFEFF" + [header.map(esc).join(","), ...baris.map((b) => b.map(esc).join(","))].join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    const slugText = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    link.setAttribute(
      "download",
      `rekap-nilai-${slugText(rekapMapel) || "semua-mapel"}-${slugText(rekapKelas) || "semua-kelas"}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (!nilaiForm.kelas) {
      setDaftarSiswaKelas([]);
      return;
    }
    fetch(`/api/users?role=siswa&kelas=${encodeURIComponent(nilaiForm.kelas)}`)
      .then((r) => r.json())
      .then((r) => setDaftarSiswaKelas(r.success && Array.isArray(r.data) ? r.data : []))
      .catch(() => setDaftarSiswaKelas([]));
  }, [nilaiForm.kelas]);

  const [nilaiEditId, setNilaiEditId] = useState<string | null>(null);

  function bukaEditNilai(n: NilaiItem) {
    const sid = typeof n.siswa === "object" && n.siswa !== null ? n.siswa._id : String(n.siswa);
    setNilaiEditId(n._id);
    setNilaiForm({
      siswa: sid,
      mataPelajaran: n.mataPelajaran,
      kelas: n.kelas,
      jenis: n.jenis,
      nilai: String(n.nilai),
    });
    setPesanNilai("");
    setShowNilaiForm(true);
  }

  async function hapusNilaiManual(id: string) {
    if (!user) return;
    if (!window.confirm("Yakin mau hapus nilai ini?")) return;
    const r = await fetch(`/api/nilai/${id}`, { method: "DELETE" }).then((x) => x.json());
    if (r.success) muat(user);
  }

  async function simpanNilaiManual() {
    if (!user) return;
    if (!nilaiForm.siswa || !nilaiForm.mataPelajaran || !nilaiForm.kelas || nilaiForm.nilai === "") {
      return setPesanNilai("Siswa, mata pelajaran, kelas, dan nilai wajib diisi");
    }
    setSavingNilai(true);
    const isEdit = Boolean(nilaiEditId);
    const r = await fetch(isEdit ? `/api/nilai/${nilaiEditId}` : "/api/nilai", {
      method: isEdit ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...nilaiForm, nilai: Number(nilaiForm.nilai), guru: user._id }),
    }).then((x) => x.json());
    setSavingNilai(false);
    if (r.success) {
      setNilaiEditId(null);
      setNilaiForm({ siswa: "", mataPelajaran: "", kelas: "", jenis: "penilaian_manual", nilai: "" });
      setShowNilaiForm(false);
      setPesanNilai("");
      muat(user);
    } else {
      setPesanNilai(r.message || "Gagal menyimpan nilai");
    }
  }

  // ===================== PROFIL =====================
  const [profilForm, setProfilForm] = useState({ noTelepon: "", alamat: "", foto: "" });
  const [savingProfil, setSavingProfil] = useState(false);
  const [profilPesan, setProfilPesan] = useState("");

  function pilihFoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setProfilPesan("File harus berupa gambar");
    if (file.size > 2 * 1024 * 1024) return setProfilPesan("Ukuran foto maksimal 2MB");
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setProfilForm((f) => ({ ...f, foto: reader.result as string }));
        setProfilPesan("");
      }
    };
    reader.readAsDataURL(file);
  }

  async function simpanProfil() {
    if (!user) return;
    setSavingProfil(true);
    setProfilPesan("");
    const r = await fetch(`/api/users/${user._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profilForm),
    }).then((x) => x.json());
    setSavingProfil(false);
    if (r.success) {
      const userBaru: UserItem = { ...user, ...profilForm };
      setUser(userBaru);
      localStorage.setItem("lms_user", JSON.stringify(userBaru));
      setProfilPesan("Profil berhasil disimpan");
    } else {
      setProfilPesan(r.message || "Gagal menyimpan profil");
    }
  }

  if (!user) return null;

  // Aktivitas untuk notifikasi bell
  const aktivitas = [
    ...tugas.map((t) => ({ judul: `Tugas aktif: ${t.judul}`, waktu: t.createdAt })),
    ...kuisList.map((k) => ({ judul: `Kuis aktif: ${k.judul}`, waktu: k.createdAt })),
    ...materi.map((m) => ({ judul: `Materi dibuat: ${m.judul}`, waktu: m.createdAt })),
  ]
    .filter((a): a is { judul: string; waktu: string } => typeof a.waktu === "string")
    .sort((a, b) => new Date(b.waktu).getTime() - new Date(a.waktu).getTime());

  const stats = [
    { label: "Materi", value: materi.length, icon: "materi" },
    { label: "Tugas", value: tugas.length, icon: "tugas" },
    { label: "Kuis", value: kuisList.length, icon: "kuis" },
    { label: "Nilai diinput", value: nilaiList.length, icon: "nilai" },
  ];

  return (
    <div className="flex h-dvh min-h-0 w-full overflow-hidden bg-[#FFF7FB] text-[#59234F]">
      {/* Backdrop overlay di mobile saat drawer terbuka */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden transition-opacity"
        />
      )}

      {/* Sidebar: Drawer di mobile (< md), compact di tablet (md), expanded di desktop (lg) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex h-dvh w-[260px] flex-col overflow-hidden bg-gradient-to-b from-[#70295F] via-[#5D2452] to-[#42183D] text-white shadow-2xl transition-transform duration-300 md:static md:translate-x-0 md:shadow-[8px_0_28px_rgba(76,25,61,0.08)] md:w-[76px] lg:w-[252px] ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-4 py-4 md:justify-center lg:justify-start lg:px-5 lg:py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[#F3B8D3] bg-white shadow-md lg:h-11 lg:w-11">
              <img src="/logo.png" alt="Logo SMK Citra Negara" className="h-full w-full object-contain p-1" />
            </div>
            <div className="min-w-0 md:hidden lg:block">
              <p className="truncate text-[14px] font-bold leading-tight tracking-tight">SMK Citra Negara</p>
              <p className="mt-1 text-[10px] leading-tight text-white/65">Learning Management System</p>
            </div>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition"
            aria-label="Tutup Menu"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 pt-4 [scrollbar-color:rgba(255,255,255,0.25)_transparent] [scrollbar-width:thin] md:px-2 lg:px-3 lg:pt-5">
          <p className="mb-2 hidden items-center gap-2 px-3 text-[9px] font-bold uppercase tracking-[0.18em] text-white/45 lg:flex">
            <span className="h-px flex-1 bg-white/15" />Menu Utama<span className="h-px flex-1 bg-white/15" />
          </p>
          <div className="space-y-1">
            {NAV.map(([key, label]) => {
              const active = nav === key;
              return (
                <button
                  key={key}
                  onClick={() => {
                    setNav(key);
                    setSidebarOpen(false);
                  }}
                  title={label}
                  aria-current={active ? "page" : undefined}
                  className={`group flex min-h-[42px] w-full items-center justify-start gap-3 rounded-xl px-3.5 py-2 text-left text-[13px] font-semibold transition-all duration-200 md:justify-center lg:justify-start ${
                    active
                      ? "bg-gradient-to-r from-[#F8D9E8] to-[#E9A6C6] text-[#541A45] shadow-[0_5px_14px_rgba(35,8,28,0.16)]"
                      : "text-white/75 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Ico k={key} className={`h-[19px] w-[19px] shrink-0 transition-transform ${active ? "scale-105" : "group-hover:scale-105"}`} />
                  <span className="flex-1 truncate md:hidden lg:inline">{label}</span>
                  {active && <span className="hidden h-1.5 w-1.5 shrink-0 rounded-full bg-[#8C326B] lg:block" />}
                </button>
              );
            })}
          </div>
        </nav>

        <div className="shrink-0 border-t border-white/10 bg-black/[0.04] px-3 pb-3 pt-3 md:px-2 lg:px-3 lg:pb-4">
          <div className="mb-2 flex items-center gap-3 rounded-xl px-2 py-2 md:hidden lg:flex">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-sm font-bold text-white ring-1 ring-white/15 overflow-hidden">
              {user.foto ? (
                <img src={user.foto} alt="" className="w-full h-full object-cover" />
              ) : (
                user.nama?.[0]?.toUpperCase() || "G"
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.nama}</span>
              <span className="block truncate text-[11px] text-white/60">Guru · {user.mataPelajaran?.[0] || "Pengampu"}</span>
            </span>
          </div>
          <button
            onClick={logout}
            title="Logout"
            className="flex min-h-[42px] w-full items-center justify-start gap-3 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white md:justify-center lg:justify-start"
          >
            <Ico k="logout" className="h-[19px] w-[19px] shrink-0" />
            <span className="md:hidden lg:inline">Logout</span>
          </button>
        </div>
      </aside>

      {/* Konten Utama */}
      <main className="flex h-dvh min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
        <header className="sticky top-0 z-30 flex h-[68px] sm:h-[82px] min-h-[68px] sm:min-h-[82px] w-full shrink-0 items-center justify-between gap-3 border-b border-[#F0DCE8] bg-white/95 px-3 sm:px-6 xl:px-8 backdrop-blur">
          {/* Tombol Hamburger di Mobile */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(true)}
              className="md:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F0DCE8] bg-white text-[#59234F] hover:bg-[#FFF0F6] transition shadow-xs"
              aria-label="Buka Menu"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5">
                <path d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            </button>
            {/* Desktop Search Bar */}
            <div className="relative hidden sm:block w-full max-w-[340px] lg:max-w-[420px]">
              <div className="flex items-center gap-2.5 bg-white border border-[#EEDCE7] rounded-full px-3.5 py-2 shadow-[0_3px_15px_rgba(91,31,75,0.04)] focus-within:ring-2 focus-within:ring-[#D94383] focus-within:border-transparent transition">
                <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#6B2858] shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-4-4" />
                </svg>
                <input
                  type="text"
                  value={cariTeksGuru}
                  onChange={(e) => {
                    setCariTeksGuru(e.target.value);
                    setSearchOpenGuru(true);
                  }}
                  onFocus={() => setSearchOpenGuru(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const q = cariTeksGuru.toLowerCase().trim();
                      if (!q) return;
                      const matched = NAV.find(([, l]) => l.toLowerCase().includes(q));
                      if (matched) {
                        setNav(matched[0]);
                        setSearchOpenGuru(false);
                      } else if (materi.some((m) => m.judul.toLowerCase().includes(q))) {
                        setNav("materi");
                        setSearchOpenGuru(false);
                      } else if (tugas.some((t) => t.judul.toLowerCase().includes(q))) {
                        setNav("tugas");
                        setSearchOpenGuru(false);
                      } else if (kuisList.some((k) => k.judul.toLowerCase().includes(q))) {
                        setNav("kuis");
                        setSearchOpenGuru(false);
                      }
                    } else if (e.key === "Escape") {
                      setSearchOpenGuru(false);
                    }
                  }}
                  placeholder="Cari materi, tugas, kuis, atau fitur..."
                  className="w-full bg-transparent text-sm text-[#59234F] placeholder:text-[#A78A9D] outline-none"
                />
                {cariTeksGuru && (
                  <button
                    type="button"
                    onClick={() => {
                      setCariTeksGuru("");
                      setSearchOpenGuru(false);
                    }}
                    className="text-[#A78A9D] hover:text-[#59234F] text-xs font-bold p-0.5"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Dropdown Hasil Pencarian Guru */}
              {searchOpenGuru && (
                <div className="absolute left-0 mt-2 w-full bg-white rounded-2xl border border-[#F0DCE8] shadow-2xl z-50 overflow-hidden py-1 max-h-[380px] overflow-y-auto">
                  <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-[#F0DCE8] bg-[#FFF9FC]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#B596AA]">
                      {cariTeksGuru ? `Hasil untuk "${cariTeksGuru}"` : "Pintasan Menu Guru"}
                    </p>
                    <button onClick={() => setSearchOpenGuru(false)} className="text-[10px] text-[#A78A9D] hover:text-[#59234F]">
                      Tutup
                    </button>
                  </div>

                  <div className="p-1">
                    {NAV.filter(([, l]) => !cariTeksGuru || l.toLowerCase().includes(cariTeksGuru.toLowerCase().trim())).map(([k, l]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setNav(k);
                          setSearchOpenGuru(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-semibold transition ${
                          nav === k ? "bg-[#FCEAF2] text-[#8B3569]" : "text-[#59234F] hover:bg-[#FFF0F6]"
                        }`}
                      >
                        <span className="p-1 rounded-lg bg-[#FCE4F0] text-[#B52D78]">
                          <Ico k={k} className="w-3.5 h-3.5" />
                        </span>
                        <span className="flex-1">Buka Menu {l}</span>
                        <span className="text-[10px] text-[#B596AA]">Buka &rarr;</span>
                      </button>
                    ))}
                  </div>

                  {cariTeksGuru.trim() && (
                    <div className="border-t border-[#F0DCE8] p-1 bg-[#FAFAFA]">
                      {materi.filter((m) => m.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Materi Pembelajaran</p>
                          {materi
                            .filter((m) => m.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((m) => (
                              <button
                                key={m._id}
                                onClick={() => {
                                  setNav("materi");
                                  setSearchOpenGuru(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{m.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{m.kelas}</span>
                              </button>
                            ))}
                        </div>
                      )}
                      {tugas.filter((t) => t.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Tugas Siswa</p>
                          {tugas
                            .filter((t) => t.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((t) => (
                              <button
                                key={t._id}
                                onClick={() => {
                                  setNav("tugas");
                                  setSearchOpenGuru(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{t.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{t.kelas}</span>
                              </button>
                            ))}
                        </div>
                      )}
                      {kuisList.filter((k) => k.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Kuis Online</p>
                          {kuisList
                            .filter((k) => k.judul.toLowerCase().includes(cariTeksGuru.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((k) => (
                              <button
                                key={k._id}
                                onClick={() => {
                                  setNav("kuis");
                                  setSearchOpenGuru(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{k.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{k.kelas}</span>
                              </button>
                            ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Mobile Search Button */}
            <button
              onClick={() => setSearchOpenGuru((v) => !v)}
              className="sm:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F0DCE8] bg-white text-[#59234F] hover:bg-[#FFF0F6] transition shadow-xs"
              aria-label="Cari Fitur"
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#6B2858]" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
            </button>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0 ml-auto">
            <ThemeToggle />

            <div className="relative">
              <button
                onClick={() => setBellOpen((v) => !v)}
                className="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full hover:bg-[#FFF0F6] flex items-center justify-center transition"
                aria-label="Notifikasi"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-5 h-5 sm:w-6 sm:h-6 text-[#59234F]">
                  <path d="M6 8a6 6 0 1 1 12 0c0 4 1.5 5.5 1.5 5.5H4.5S6 12 6 8ZM10 19a2 2 0 0 0 4 0" />
                </svg>
                {aktivitas.length > 0 && (
                  <span className="absolute top-0 right-0 min-w-5 h-5 px-1 rounded-full bg-[#D94383] text-[10px] font-bold text-white flex items-center justify-center">
                    {aktivitas.length > 9 ? "9+" : aktivitas.length}
                  </span>
                )}
              </button>

              {bellOpen && (
                <div className="absolute top-[52px] sm:top-[70px] right-0 sm:right-8 w-72 sm:w-80 bg-white rounded-2xl border border-[#F0DCE8] shadow-xl z-30 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#F0DCE8]">
                    <p className="text-sm font-semibold text-[#59234F]">Aktivitas Mengajar</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {aktivitas.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-[#B596AA] text-center">Belum ada aktivitas.</p>
                    ) : (
                      aktivitas.slice(0, 6).map((a, i) => (
                        <div key={i} className="px-4 py-2.5 border-b border-[#F9EAF2] last:border-0">
                          <p className="text-xs font-semibold text-[#59234F]">{a.judul}</p>
                          <p className="text-[10px] text-[#B596AA] mt-0.5">{waktuRelatif(a.waktu)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-7 sm:h-8 w-px bg-[#F0DCE8]" />

            <button onClick={() => setNav("profil")} className="flex items-center gap-2 sm:gap-3 text-left group">
              <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#70295F] text-white text-xs sm:text-sm font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-sm ring-2 ring-transparent group-hover:ring-[#D94383]/30 transition">
                {user.foto ? (
                  <img src={user.foto} alt="" className="w-full h-full object-cover" />
                ) : (
                  user.nama?.[0]?.toUpperCase() || "G"
                )}
              </span>
              <span className="hidden sm:block">
                <span className="block text-sm font-bold text-[#59234F]">{user.nama}</span>
                <span className="block text-xs text-[#B596AA]">Guru · {user.mataPelajaran?.join(", ") || "LMS"}</span>
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Search Overlay */}
        {searchOpenGuru && (
          <div className="sm:hidden px-3 py-2.5 bg-white border-b border-[#F0DCE8] shadow-md z-20">
            <div className="flex items-center gap-2 bg-[#FFF7FB] border border-[#EEDCE7] rounded-xl px-3 py-2">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#6B2858] shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                type="text"
                autoFocus
                value={cariTeksGuru}
                onChange={(e) => setCariTeksGuru(e.target.value)}
                placeholder="Cari materi, tugas, kuis..."
                className="w-full bg-transparent text-sm text-[#59234F] outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpenGuru(false)}
                className="text-xs font-semibold text-[#8B3569] hover:text-[#59234F] px-1"
              >
                Tutup
              </button>
            </div>
            <div className="mt-2 max-h-56 overflow-y-auto space-y-1">
              {NAV.filter(([, l]) => !cariTeksGuru || l.toLowerCase().includes(cariTeksGuru.toLowerCase().trim())).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setNav(k);
                    setSearchOpenGuru(false);
                  }}
                  className="w-full flex items-center justify-between p-2 rounded-lg text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition"
                >
                  <span className="flex items-center gap-2">
                    <Ico k={k} className="w-4 h-4 text-[#8B3569]" />
                    {l}
                  </span>
                  <span className="text-[10px] text-[#B596AA]">Buka &rarr;</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="w-full min-w-0 flex-1 px-3 py-4 sm:px-6 sm:py-6 xl:px-8 xl:py-6">
          {/* ===== BERANDA ===== */}
          {nav === "beranda" && (
            <>
              {/* Hero Banner Guru */}
              <section className="relative mb-5 min-h-[190px] sm:min-h-[230px] w-full overflow-hidden rounded-[26px] border border-[#F1CFE0] bg-gradient-to-r from-[#FCE5F0] via-[#F8D8E8] to-[#E9BBD4] shadow-[0_8px_28px_rgba(91,31,75,0.07)] lg:min-h-[245px]">
                <div className="relative z-10 box-border w-full md:w-[60%] lg:w-[58%] min-w-0 px-5 py-6 sm:px-8 lg:px-9 lg:py-8">
                  <span className="inline-flex items-center rounded-full bg-[#70295F] text-white px-3 py-1 text-[10px] font-bold tracking-wider">
                    RUANG GURU
                  </span>
                  <h1 className="text-2xl sm:text-3xl xl:text-[38px] leading-tight font-extrabold text-[#572047] mt-3">
                    Halo, {user?.nama ? user.nama.split(" ")[0] : "Guru"}!<br />Semangat mengajar hari ini.
                  </h1>
                  <p className="text-xs sm:text-sm xl:text-base text-[#81506F] mt-2 sm:mt-3 leading-relaxed max-w-[560px]">
                    Kelola materi pembelajaran, berikan tugas dan kuis, serta pantau perkembangan nilai siswa di LMS SMK Citra Negara.
                  </p>
                  <div className="mt-3 sm:mt-4 inline-flex items-center gap-2 rounded-full bg-white/75 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-[#70295F]">
                    <span className="w-2 h-2 rounded-full bg-[#D94383]" />
                    {user.mataPelajaran?.join(", ") || "Guru Pengampu"}
                  </div>
                </div>
                <div className="pointer-events-none absolute bottom-0 right-0 top-0 flex w-[55%] sm:w-[48%] md:w-[44%] items-end justify-center opacity-25 md:opacity-95">
                  <svg viewBox="0 0 520 260" className="w-full h-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                    <circle cx="405" cy="48" r="58" fill="#F9EAF2" opacity=".65" />
                    <path d="M40 116 250 28 470 116v144H40Z" fill="#F9F0F5" stroke="#B66C98" strokeWidth="7" />
                    <path d="M18 119 250 18 493 119" fill="none" stroke="#9C4D7D" strokeWidth="13" strokeLinejoin="round" />
                    <path d="M75 137h350v8H75zM75 205h350v8H75z" fill="#D49AB8" />
                    {Array.from({ length: 6 }, (_, i) => (
                      <g key={i}>
                        <rect x={88 + i * 55} y="153" width="36" height="38" rx="4" fill="#B66C98" />
                        <path d={`M${106 + i * 55} 153v38`} stroke="#F9EAF2" strokeWidth="3" />
                      </g>
                    ))}
                    <path d="M0 247h520v13H0z" fill="#B66C98" />
                    <path d="M28 188c-28-35 4-72 32-52 17-34 60-15 49 17 27 16 13 52-18 52H28Z" fill="#789B7D"/>
                    <path d="M72 200v55" stroke="#8D6B4F" strokeWidth="10" />
                    <path d="M445 193c-25-32 3-66 29-48 16-31 54-14 44 16 24 15 12 47-16 47h-57Z" fill="#789B7D" />
                    <path d="M478 205v50" stroke="#8D6B4F" strokeWidth="9" />
                  </svg>
                </div>
              </section>

              {/* Grid Statistik Interaktif */}
              <div className="mb-6 grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                {stats.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => setNav(item.icon)}
                    className="flex text-left min-h-[92px] sm:min-h-[116px] items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-[#F5D8E7] bg-white px-3 sm:px-4 py-2.5 sm:py-4 shadow-[0_4px_14px_rgba(91,31,75,0.045)] hover:-translate-y-1 hover:border-[#D95A91]/50 hover:shadow-[0_12px_28px_rgba(91,31,75,0.1)] active:scale-[0.98] transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-[#FCE4F0] text-[#B52D78] group-hover:scale-110 group-hover:bg-[#FAD0E4] transition-transform">
                        <Ico k={item.icon} className="h-5 w-5 sm:h-6 sm:w-6" />
                      </span>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[11px] sm:text-xs font-semibold leading-snug text-[#81506F]">{item.label}</p>
                        <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl lg:text-3xl font-extrabold leading-none text-[#59234F]">{item.value}</p>
                        <p className="text-[10px] text-[#B596AA] mt-1 group-hover:text-[#D94383] transition-colors font-medium flex items-center gap-0.5">
                          Buka {item.label} &rarr;
                        </p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>

              {/* Menu Aksi Cepat */}
              <div className="mb-6 bg-white rounded-2xl border border-[#F0DCE8] p-4 sm:p-5 shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-[#81506F] mb-3">Aksi Cepat Guru</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                  <button
                    onClick={() => { setNav("materi"); setShowMateriForm(true); }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-xs font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition active:scale-95 cursor-pointer"
                  >
                    + Buat Materi
                  </button>
                  <button
                    onClick={() => { setNav("tugas"); setShowTugasForm(true); }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition active:scale-95 cursor-pointer"
                  >
                    + Buat Tugas
                  </button>
                  <button
                    onClick={() => { setNav("kuis"); setShowKuisForm(true); }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition active:scale-95 cursor-pointer"
                  >
                    + Buat Kuis
                  </button>
                  <button
                    onClick={() => { setNav("nilai"); setShowNilaiForm(true); }}
                    className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition active:scale-95 cursor-pointer"
                  >
                    + Input Nilai
                  </button>
                </div>
              </div>

              {/* Tugas Terbaru Card */}
              <Box
                title="Tugas Terbaru"
                action={
                  <button
                    onClick={() => setNav("tugas")}
                    className="text-xs font-semibold text-[#8B3569] hover:text-[#D95A91] transition"
                  >
                    Lihat Semua Tugas &rarr;
                  </button>
                }
              >
                {loading ? (
                  <Kosong text="Memuat..." />
                ) : tugas.length === 0 ? (
                  <Kosong text="Belum ada tugas yang kamu buat." />
                ) : (
                  tugas.slice(0, 5).map((t) => (
                    <div
                      key={t._id}
                      onClick={() => setNav("tugas")}
                      className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 hover:bg-[#FFF7FB] transition cursor-pointer group"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-[#59234F] truncate group-hover:text-[#D94383] transition-colors">{t.judul}</p>
                        <p className="text-xs text-[#81506F] mt-0.5">{t.kelas} &middot; Deadline {fmtJam(t.deadline)}</p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-[#FCE4F0] text-[#70295F] text-xs font-semibold shrink-0 group-hover:bg-[#FAD0E4] transition-colors">
                        {t.jumlahKumpul || 0} terkumpul &rarr;
                      </span>
                    </div>
                  ))
                )}
              </Box>
            </>
          )}

          {/* ===== MATERI ===== */}
          {nav === "materi" && (
            <Box
              title="Materi Saya"
              action={
                <button
                  onClick={() => {
                    if (showMateriForm) {
                      setShowMateriForm(false);
                      setMateriEditId(null);
                    } else {
                      setMateriEditId(null);
                      setMateriForm({ judul: "", mataPelajaran: "", kelas: "", tipe: "link", fileUrl: "", namaFile: "" });
                      setPesanMateri("");
                      setShowMateriForm(true);
                    }
                  }}
                  className={btnPrimary}
                >
                  {showMateriForm ? "Tutup Form" : "+ Tambah Materi"}
                </button>
              }
            >
              {showMateriForm && (
                <div className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <Field label="Judul Materi">
                      <input
                        placeholder="Contoh: Pemrograman Dasar - Variabel & Tipe Data"
                        value={materiForm.judul}
                        onChange={(e) => setMateriForm({ ...materiForm, judul: e.target.value })}
                        className={inputCls}
                      />
                    </Field>
                    <Field label="Mata Pelajaran">
                      <select
                        value={materiForm.mataPelajaran}
                        onChange={(e) => {
                          const mapelBaru = e.target.value;
                          setMateriForm({
                            ...materiForm,
                            mataPelajaran: mapelBaru,
                            kelas: mapelCocokKelas(mapelBaru, materiForm.kelas) ? materiForm.kelas : "",
                          });
                        }}
                        className={inputCls}
                        disabled={daftarMapel.length === 0}
                      >
                        <option value="">
                          {daftarMapel.length === 0 ? "Belum ada mata pelajaran" : "Pilih mata pelajaran"}
                        </option>
                        {mapelUntukKelas(materiForm.kelas).map((m: string) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Kelas">
                      <select
                        value={materiForm.kelas}
                        onChange={(e) => {
                          const kelasBaru = e.target.value;
                          setMateriForm({
                            ...materiForm,
                            kelas: kelasBaru,
                            mataPelajaran: mapelCocokKelas(materiForm.mataPelajaran, kelasBaru)
                              ? materiForm.mataPelajaran
                              : "",
                          });
                        }}
                        className={inputCls}
                      >
                        <option value="">Pilih kelas</option>
                        {kelasUntukMapel(materiForm.mataPelajaran).map((k) => (
                          <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                        ))}
                      </select>
                    </Field>
                    <Field label="Tipe Materi">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setMateriForm({ ...materiForm, tipe: "link", fileUrl: "", namaFile: "" })}
                          className={`flex-1 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                            materiForm.tipe === "link"
                              ? "bg-[#70295F] text-white shadow-sm"
                              : "bg-white border border-[#E8D5E1] text-[#81506F] hover:bg-[#FFF0F6]"
                          }`}
                        >
                          Link Tautan
                        </button>
                        <button
                          type="button"
                          onClick={() => setMateriForm({ ...materiForm, tipe: "pdf", fileUrl: "", namaFile: "" })}
                          className={`flex-1 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                            materiForm.tipe === "pdf"
                              ? "bg-[#70295F] text-white shadow-sm"
                              : "bg-white border border-[#E8D5E1] text-[#81506F] hover:bg-[#FFF0F6]"
                          }`}
                        >
                          Upload PDF
                        </button>
                      </div>
                    </Field>
                  </div>

                  {materiForm.tipe === "link" ? (
                    <Field label="Link Materi (Google Drive / Dokumen / YouTube)">
                      <input
                        value={materiForm.fileUrl}
                        onChange={(e) => setMateriForm({ ...materiForm, fileUrl: e.target.value })}
                        placeholder="https://drive.google.com/..."
                        className={inputCls}
                      />
                    </Field>
                  ) : (
                    <Field label="File PDF (maksimal 10MB)">
                      <label className="block px-4 py-3 rounded-xl border border-dashed border-[#D9A9C4] bg-white text-sm text-[#81506F] cursor-pointer hover:border-[#A53D78] hover:bg-[#FFF7FB] transition">
                        <span className="font-semibold text-[#59234F]">{materiForm.namaFile || "Klik untuk pilih file PDF"}</span>
                        <input type="file" accept="application/pdf" onChange={pilihFileMateri} className="hidden" />
                      </label>
                    </Field>
                  )}

                  {pesanMateri && <p className="text-xs font-semibold text-red-600">{pesanMateri}</p>}
                  <button onClick={simpanMateri} disabled={savingMateri} className={btnPrimary}>
                    {savingMateri ? "Menyimpan..." : "Simpan Materi"}
                  </button>
                </div>
              )}

              {loading ? (
                <Kosong text="Memuat..." />
              ) : materi.length === 0 ? (
                <Kosong text="Belum ada materi yang kamu buat." />
              ) : (
                materi.map((m) => (
                  <div key={m._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 hover:bg-[#FFF7FB] transition">
                    <div className="min-w-0">
                      <p className="font-bold text-[#59234F]">{m.judul}</p>
                      <p className="text-xs text-[#81506F] mt-0.5">
                        {m.mataPelajaran} &middot; {m.kelas} &middot; {m.tipe === "pdf" ? "PDF" : "Tautan"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <a href={m.fileUrl} target="_blank" rel="noreferrer" className={btnGhost}>
                        Buka
                      </a>
                      <button onClick={() => bukaEditMateri(m)} className={btnGhost}>
                        Edit
                      </button>
                      <button onClick={() => hapusMateri(m._id)} className="px-3 py-1.5 rounded-xl text-red-600 text-xs font-semibold hover:bg-red-50 transition">
                        Hapus
                      </button>
                    </div>
                  </div>
                ))
              )}
            </Box>
          )}

          {/* ===== TUGAS ===== */}
          {nav === "tugas" &&
            (detailTugas ? (
              <Box
                title={`Kumpulan Siswa: ${detailTugas.judul}`}
                action={
                  <button onClick={() => setDetailTugas(null)} className={btnGhost}>
                    Kembali ke Daftar Tugas
                  </button>
                }
              >
                <div className="px-6 py-3.5 border-b border-[#F0DCE8] bg-[#FFF9FC] flex items-center justify-between gap-3 flex-wrap text-xs font-semibold text-[#81506F]">
                  <span>
                    Kelas {detailTugas.kelas} &middot; {detailTugas.mataPelajaran} &middot; Deadline: {fmtJam(detailTugas.deadline)}
                  </span>
                  {detailTugas.fileUrl && (
                    <button
                      type="button"
                      onClick={() => bukaLampiranDataUrl(detailTugas.fileUrl!)}
                      className="px-3 py-1 rounded-lg bg-[#FCE4F0] text-[#70295F] font-bold hover:bg-[#FAD0E4] transition cursor-pointer"
                    >
                      Buka PDF Soal ({detailTugas.namaFile || "PDF"})
                    </button>
                  )}
                </div>
                {(detailTugas.submissions || []).length === 0 ? (
                  <Kosong text="Belum ada siswa yang mengumpulkan tugas ini." />
                ) : (
                  detailTugas.submissions?.map((s) => {
                    const sid = typeof s.siswa === "object" && s.siswa !== null ? s.siswa._id : String(s.siswa);
                    const namaSiswa = typeof s.siswa === "object" && s.siswa !== null ? s.siswa.nama : "Siswa";
                    const kelasSiswa = typeof s.siswa === "object" && s.siswa !== null ? s.siswa.kelas : "";
                    const isFoto = s.tipe === "foto" || s.fileUrl?.startsWith("data:image/");
                    const isPdf = s.tipe === "pdf" || s.fileUrl?.startsWith("data:application/pdf");
                    return (
                      <div key={sid} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 flex-wrap hover:bg-[#FFF7FB] transition">
                        <div className="flex items-center gap-3 min-w-0">
                          {isFoto && (
                            <button
                              type="button"
                              onClick={() => setPreviewFotoTugas({ url: s.fileUrl, nama: `${namaSiswa} - ${s.namaFile || "Foto Tugas"}` })}
                              className="w-12 h-12 rounded-xl overflow-hidden border border-[#E8D5E1] shrink-0 hover:opacity-90 transition cursor-pointer"
                              title="Klik untuk perbesar foto"
                            >
                              <img src={s.fileUrl} alt={`Tugas ${namaSiswa}`} className="w-full h-full object-cover" />
                            </button>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-[#59234F]">{namaSiswa}</p>
                              {s.terlambat && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                                  Terlambat
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#81506F] mt-0.5 flex items-center gap-1.5 flex-wrap">
                              <span>
                                {kelasSiswa ? `${kelasSiswa} · ` : ""}Dikumpulkan {fmtJam(s.waktuKumpul)}
                              </span>
                              <span>&middot;</span>
                              {isFoto ? (
                                <button
                                  type="button"
                                  onClick={() => setPreviewFotoTugas({ url: s.fileUrl, nama: `${namaSiswa} - ${s.namaFile || "Foto Tugas"}` })}
                                  className="text-[#D94383] font-semibold underline hover:text-[#70295F] cursor-pointer"
                                >
                                  Lihat Foto ({s.namaFile || "Foto"})
                                </button>
                              ) : isPdf ? (
                                <button
                                  type="button"
                                  onClick={() => bukaLampiranDataUrl(s.fileUrl)}
                                  className="text-[#D94383] font-semibold underline hover:text-[#70295F] cursor-pointer"
                                >
                                  {s.namaFile || "Lihat File PDF"}
                                </button>
                              ) : (
                                <a href={s.fileUrl} target="_blank" rel="noreferrer" className="text-[#D94383] font-semibold underline hover:text-[#70295F]">
                                  Buka Tautan Tugas
                                </a>
                              )}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 flex-wrap">
                          <input
                            type="text"
                            placeholder="Catatan/feedback (opsional)"
                            value={catatanInput[sid] ?? ""}
                            onChange={(e) => setCatatanInput({ ...catatanInput, [sid]: e.target.value })}
                            className="w-44 sm:w-56 px-3 py-1.5 rounded-xl border border-[#E8D5E1] text-xs text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383]"
                          />
                          <input
                            type="number"
                            min={0}
                            max={100}
                            placeholder="Nilai"
                            value={nilaiInput[sid] ?? ""}
                            onChange={(e) => setNilaiInput({ ...nilaiInput, [sid]: e.target.value })}
                            className="w-20 px-3 py-1.5 rounded-xl border border-[#E8D5E1] text-sm text-center font-bold text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383]"
                          />
                          <button onClick={() => simpanNilaiTugas(sid)} disabled={savingNilaiTugas === sid} className={btnPrimary}>
                            {savingNilaiTugas === sid ? "..." : "Simpan"}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
                {previewFotoTugas && (
                  <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
                    <div className="bg-white rounded-2xl border border-[#F0DCE8] max-w-2xl w-full overflow-hidden shadow-2xl">
                      <div className="px-5 py-3.5 border-b border-[#F0DCE8] flex items-center justify-between gap-3">
                        <p className="text-sm font-bold text-[#59234F] truncate">{previewFotoTugas.nama}</p>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => bukaLampiranDataUrl(previewFotoTugas.url)}
                            className="px-3 py-1 rounded-lg bg-[#FCE4F0] text-[#70295F] text-xs font-semibold hover:bg-[#FAD0E4] cursor-pointer"
                          >
                            Tab Baru
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewFotoTugas(null)}
                            className="px-3 py-1 rounded-lg border border-[#E8D5E1] text-xs font-semibold text-[#59234F] hover:bg-[#FFF7FB] cursor-pointer"
                          >
                            Tutup
                          </button>
                        </div>
                      </div>
                      <div className="p-4 bg-[#140C13] flex items-center justify-center max-h-[75vh] overflow-auto">
                        <img src={previewFotoTugas.url} alt={previewFotoTugas.nama} className="max-w-full max-h-[68vh] object-contain rounded-lg" />
                      </div>
                    </div>
                  </div>
                )}
              </Box>
            ) : (
              <Box
                title="Tugas Saya"
                action={
                  <button
                    onClick={() => {
                      if (showTugasForm) {
                        setShowTugasForm(false);
                        setTugasEditId(null);
                      } else {
                        setTugasEditId(null);
                        setTugasForm({
                          judul: "",
                          deskripsi: "",
                          fileUrl: "",
                          namaFile: "",
                          mataPelajaran: "",
                          kelas: "",
                          deadline: "",
                        });
                        setPesanTugas("");
                        setShowTugasForm(true);
                      }
                    }}
                    className={btnPrimary}
                  >
                    {showTugasForm ? "Tutup Form" : "+ Tambah Tugas"}
                  </button>
                }
              >
                {showTugasForm && (
                  <div className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Judul Tugas">
                        <input
                          placeholder="Contoh: Latihan 1 - Struktur Algoritma"
                          value={tugasForm.judul}
                          onChange={(e) => setTugasForm({ ...tugasForm, judul: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Mata Pelajaran">
                        <select
                          value={tugasForm.mataPelajaran}
                          onChange={(e) => {
                            const mapelBaru = e.target.value;
                            setTugasForm({
                              ...tugasForm,
                              mataPelajaran: mapelBaru,
                              kelas: mapelCocokKelas(mapelBaru, tugasForm.kelas) ? tugasForm.kelas : "",
                            });
                          }}
                          className={inputCls}
                          disabled={daftarMapel.length === 0}
                        >
                          <option value="">
                            {daftarMapel.length === 0 ? "Belum ada mata pelajaran" : "Pilih mata pelajaran"}
                          </option>
                          {mapelUntukKelas(tugasForm.kelas).map((m: string) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Kelas">
                        <select
                          value={tugasForm.kelas}
                          onChange={(e) => {
                            const kelasBaru = e.target.value;
                            setTugasForm({
                              ...tugasForm,
                              kelas: kelasBaru,
                              mataPelajaran: mapelCocokKelas(tugasForm.mataPelajaran, kelasBaru)
                                ? tugasForm.mataPelajaran
                                : "",
                            });
                          }}
                          className={inputCls}
                        >
                          <option value="">Pilih kelas</option>
                          {kelasUntukMapel(tugasForm.mataPelajaran).map((k) => (
                            <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Batas Waktu (Deadline)">
                        <input type="datetime-local" value={tugasForm.deadline} onChange={(e) => setTugasForm({ ...tugasForm, deadline: e.target.value })} className={inputCls} />
                      </Field>
                    </div>
                    <Field label="Petunjuk / Deskripsi Tugas (bisa dikombinasikan dengan PDF)">
                      <textarea
                        rows={3}
                        placeholder="Tuliskan petunjuk atau soal tugas untuk siswa..."
                        value={tugasForm.deskripsi}
                        onChange={(e) => setTugasForm({ ...tugasForm, deskripsi: e.target.value })}
                        className={inputCls}
                      />
                    </Field>
                    <Field label="Upload File PDF Tugas (opsional, maksimal 10MB)">
                      <div className="flex items-center gap-2 flex-wrap">
                        <label className="flex-1 min-w-[220px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-dashed border-[#D9A9C4] bg-white text-sm text-[#81506F] cursor-pointer hover:border-[#A53D78] hover:bg-[#FFF7FB] transition">
                          <span className="font-semibold text-[#59234F]">
                            {tugasForm.namaFile || "Pilih file PDF soal / petunjuk tugas"}
                          </span>
                          <input type="file" accept="application/pdf" onChange={pilihFileTugas} className="hidden" />
                        </label>
                        {tugasForm.fileUrl && (
                          <button
                            type="button"
                            onClick={() => setTugasForm((f) => ({ ...f, fileUrl: "", namaFile: "" }))}
                            className="px-3 py-2 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition cursor-pointer"
                          >
                            Hapus PDF
                          </button>
                        )}
                      </div>
                    </Field>
                    {pesanTugas && <p className="text-xs font-semibold text-red-600">{pesanTugas}</p>}
                    <button onClick={simpanTugas} disabled={savingTugas} className={btnPrimary}>
                      {savingTugas ? "Menyimpan..." : "Simpan Tugas"}
                    </button>
                  </div>
                )}

                {loading ? (
                  <Kosong text="Memuat..." />
                ) : tugas.length === 0 ? (
                  <Kosong text="Belum ada tugas yang kamu buat." />
                ) : (
                  tugas.map((t) => (
                    <div key={t._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 hover:bg-[#FFF7FB] transition">
                      <div className="min-w-0">
                        <p className="font-bold text-[#59234F]">{t.judul}</p>
                        <p className="text-xs text-[#81506F] mt-0.5">
                          {t.kelas} &middot; Deadline: {fmtJam(t.deadline)} &middot;{" "}
                          <span className="font-semibold text-[#D94383]">{t.jumlahKumpul || 0} terkumpul</span>
                          {t.fileUrl && " · Ada Lampiran PDF"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {t.fileUrl && (
                          <button type="button" onClick={() => bukaLampiranDataUrl(t.fileUrl!)} className={btnGhost}>
                            Buka PDF
                          </button>
                        )}
                        <button onClick={() => lihatTugas(t)} className={btnGhost}>
                          Lihat & Nilai
                        </button>
                        <button onClick={() => bukaEditTugas(t)} className={btnGhost}>
                          Edit
                        </button>
                        <button onClick={() => hapusTugas(t._id)} className="px-3 py-1.5 rounded-xl text-red-600 text-xs font-semibold hover:bg-red-50 transition">
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </Box>
            ))}

          {/* ===== KUIS ===== */}
          {nav === "kuis" &&
            (hasilKuisDetail ? (() => {
              const allAttempts = hasilKuisDetail.attempts || [];
              const jumlahRemedKuis = allAttempts.filter((a) => (a.skor ?? 0) < kkmKuis).length;
              const tampilAttempts = hanyaRemedKuis
                ? allAttempts.filter((a) => (a.skor ?? 0) < kkmKuis)
                : allAttempts;
              const adaDetailJawaban = hasilKuisDetail.hasDetailJawaban !== false;

              return (
              <Box
                title={`Hasil Kuis: ${hasilKuisDetail.judul}`}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => unduhHasilKuis("xlsx")}
                      disabled={allAttempts.length === 0 || downloadingKuis !== null}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition disabled:opacity-40 cursor-pointer"
                    >
                      {downloadingKuis === "xlsx" ? "Menyiapkan Excel..." : "Unduh Excel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => unduhHasilKuis("docx")}
                      disabled={allAttempts.length === 0 || downloadingKuis !== null}
                      className="px-3 py-1.5 rounded-xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 transition disabled:opacity-40 cursor-pointer"
                    >
                      {downloadingKuis === "docx" ? "Menyiapkan Word..." : "Unduh Word"}
                    </button>
                    <button
                      type="button"
                      onClick={unduhCSV}
                      disabled={tampilAttempts.length === 0}
                      className={btnGhost + " !text-xs font-semibold flex items-center gap-1.5 disabled:opacity-40"}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                      </svg>
                      Unduh CSV
                    </button>
                    <button type="button" onClick={() => setHasilKuisDetail(null)} className={btnGhost}>
                      Kembali ke Daftar Kuis
                    </button>
                  </div>
                }
              >
                {errorExportKuis && (
                  <div className="px-6 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-xs font-semibold text-red-700">
                    <span>{errorExportKuis}</span>
                    <button type="button" onClick={() => setErrorExportKuis("")} className="underline shrink-0">
                      Tutup
                    </button>
                  </div>
                )}

                <div className="px-4 sm:px-6 py-3.5 border-b border-[#F0DCE8] bg-[#FFF9FC] flex items-center justify-between gap-4 flex-wrap text-xs font-semibold text-[#81506F]">
                  <div>
                    {hasilKuisDetail.kelas} &middot; {hasilKuisDetail.mataPelajaran} &middot; {hasilKuisDetail.jumlahSoal} soal
                    {hasilKuisDetail.totalPoinMaks ? ` · Total Poin: ${hasilKuisDetail.totalPoinMaks}` : ""}
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="kuis-kkm" className="text-xs font-semibold text-[#81506F]">
                        KKM
                      </label>
                      <input
                        id="kuis-kkm"
                        type="number"
                        min={0}
                        max={100}
                        value={kkmKuis}
                        onChange={(e) => {
                          const v = e.target.value === "" ? 0 : Math.min(100, Math.max(0, Number(e.target.value)));
                          setKkmKuis(Number.isFinite(v) ? v : 75);
                        }}
                        className="w-16 px-2 py-1 rounded-lg border border-[#E8D5E1] bg-white text-xs font-bold text-[#59234F] text-center focus:outline-none focus:ring-2 focus:ring-[#D94383]"
                      />
                    </div>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hanyaRemedKuis}
                        onChange={(e) => setHanyaRemedKuis(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-[#D94383]"
                      />
                      <span className="text-xs font-semibold text-[#59234F]">Hanya tampilkan remed</span>
                    </label>
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-semibold">
                      Nilai bersifat RAHASIA (hanya guru pemilik kuis)
                    </span>
                  </div>
                </div>

                {/* Ringkasan Statistik Hasil Kuis */}
                {allAttempts.length > 0 && (
                  <div className="p-4 sm:p-6 border-b border-[#F0DCE8] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 bg-[#FCF8FB]">
                    <div className="p-3.5 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Siswa Mengerjakan</p>
                      <p className="text-xl font-extrabold text-[#59234F] mt-1">{allAttempts.length}</p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Rata-rata Skor</p>
                      <p className="text-xl font-extrabold text-[#70295F] mt-1">
                        {Math.round(allAttempts.reduce((a, b) => a + (b.skor ?? 0), 0) / allAttempts.length)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Skor Tertinggi</p>
                      <p className="text-xl font-extrabold text-green-600 mt-1">
                        {Math.max(...allAttempts.map((a) => a.skor ?? 0))}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Skor Terendah</p>
                      <p className="text-xl font-extrabold text-red-600 mt-1">
                        {Math.min(...allAttempts.map((a) => a.skor ?? 0))}
                      </p>
                    </div>
                    <div className="col-span-2 sm:col-span-1 p-3.5 rounded-xl bg-red-50/70 border border-red-200 text-center">
                      <p className="text-[11px] font-semibold text-red-700">Jumlah remed</p>
                      <p className="text-xl font-extrabold text-red-700 mt-1">{jumlahRemedKuis}</p>
                    </div>
                  </div>
                )}

                {tampilAttempts.length === 0 ? (
                  <Kosong
                    text={
                      allAttempts.length === 0
                        ? "Belum ada siswa yang mengerjakan kuis ini."
                        : "Tidak ada siswa remedial pada kuis ini."
                    }
                  />
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-sm min-w-[700px]">
                      <thead>
                        <tr className="text-left text-[#81506F] text-xs font-bold uppercase tracking-wider bg-[#FFF7FB] border-b border-[#F0DCE8]">
                          <th className="px-4 py-3">No</th>
                          <th className="px-4 py-3">NIS</th>
                          <th className="px-4 py-3">Nama</th>
                          {adaDetailJawaban && (
                            <>
                              <th className="px-3 py-3 text-right text-green-700">Benar</th>
                              <th className="px-3 py-3 text-right text-red-600">Salah</th>
                              <th className="px-3 py-3 text-right text-gray-500">Kosong</th>
                            </>
                          )}
                          <th className="px-4 py-3 text-right">Skor</th>
                          <th className="px-4 py-3 text-center">Poin / Maks</th>
                          <th className="px-4 py-3 text-center">Keterangan</th>
                          <th className="px-4 py-3 text-center">Pelanggaran</th>
                          <th className="px-4 py-3">Waktu Selesai</th>
                        </tr>
                      </thead>
                      <tbody>
                        {tampilAttempts.map((a, i) => {
                          const siswaObj = typeof a.siswa === "object" && a.siswa !== null ? (a.siswa as SiswaPopulated) : null;
                          const namaSiswa = siswaObj?.nama || "Siswa";
                          const nisSiswa = siswaObj?.nis || "-";
                          const isRemed = (a.skor ?? 0) < kkmKuis;
                          return (
                            <tr
                              key={i}
                              className={`border-b border-[#F9EAF2] last:border-0 transition ${
                                isRemed ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-[#FFF7FB]"
                              }`}
                            >
                              <td className="px-4 py-3.5 text-xs text-[#B596AA] font-semibold">{i + 1}</td>
                              <td className="px-4 py-3.5 text-xs text-[#81506F]">{nisSiswa}</td>
                              <td className="px-4 py-3.5 font-bold text-[#59234F]">{namaSiswa}</td>
                              {adaDetailJawaban && (
                                <>
                                  <td className="px-3 py-3.5 text-right font-bold text-xs text-green-700">{a.benar ?? 0}</td>
                                  <td className="px-3 py-3.5 text-right font-bold text-xs text-red-600">{a.salah ?? 0}</td>
                                  <td className="px-3 py-3.5 text-right font-medium text-xs text-gray-500">{a.kosong ?? 0}</td>
                                </>
                              )}
                              <td className="px-4 py-3.5 text-right">
                                <span
                                  className={`inline-block px-3 py-1 rounded-full border text-xs font-bold ${
                                    isRemed
                                      ? "bg-red-100 text-red-700 border-red-200"
                                      : "bg-green-50 text-green-700 border-green-200"
                                  }`}
                                >
                                  {a.skor}
                                </span>
                              </td>
                              <td className="px-4 py-3.5 text-center font-semibold text-xs text-[#59234F]">
                                {a.poin ?? 0} / {a.poinMaks || hasilKuisDetail.totalPoinMaks || 0}
                              </td>
                              <td className="px-4 py-3.5 text-center">
                                {isRemed ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-xs font-bold">
                                    Remed
                                  </span>
                                ) : (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs font-bold">
                                    Tuntas
                                  </span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-center">
                                {(a.pelanggaran ?? 0) > 0 ? (
                                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold">
                                    {a.pelanggaran}x
                                  </span>
                                ) : (
                                  <span className="text-xs text-[#B596AA]">0</span>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-xs text-[#81506F]">{fmtJam(a.waktuSelesai)}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Box>
              );
            })() : (
              <Box
                title="Kuis Saya"
                action={
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setShowImportForm((v) => !v);
                        setShowKuisForm(false);
                      }}
                      className={btnGhost + " !text-xs font-semibold"}
                    >
                      {showImportForm ? "Tutup Import" : "Import dari File"}
                    </button>
                    <button
                      onClick={() => {
                        if (showKuisForm) {
                          setShowKuisForm(false);
                          setKuisEditId(null);
                        } else {
                          setKuisEditId(null);
                          setKuisForm({ judul: "", deskripsi: "", mataPelajaran: "", kelas: "", durasiMenit: 30, deadline: "", acak: false, tampilkanNilai: true });
                          setSoalForm([{ pertanyaan: "", pilihan: ["", "", "", ""], jawabanBenar: 0, poinBenar: 1, poinSalah: 0 }]);
                          setPesanKuis("");
                          setShowKuisForm(true);
                          setShowImportForm(false);
                        }
                      }}
                      className={btnPrimary}
                    >
                      {showKuisForm ? "Tutup Form" : "+ Buat Kuis"}
                    </button>
                  </div>
                }
              >
                {/* Form Import dari File (.docx / .txt) */}
                {showImportForm && (
                  <div className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
                    <div className="flex items-center justify-between pb-2 border-b border-[#F0DCE8]">
                      <div>
                        <h3 className="font-bold text-[#59234F] text-sm">Import Kuis dari File (.docx / .txt)</h3>
                        <p className="text-xs text-[#81506F] mt-0.5">Unggah dokumen berisi kumpulan soal dengan format tag standar.</p>
                      </div>
                      <a
                        href="/template-kuis.txt"
                        download="template-kuis.txt"
                        className="text-xs font-semibold text-[#D94383] underline hover:text-[#70295F] flex items-center gap-1"
                      >
                        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-3.5 h-3.5">
                          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3" />
                        </svg>
                        Unduh Template (.txt)
                      </a>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Judul Kuis">
                        <input
                          placeholder="Contoh: Penilaian Harian 1 - Pemrograman Web"
                          value={importForm.judul}
                          onChange={(e) => setImportForm({ ...importForm, judul: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Mata Pelajaran">
                        <select
                          value={importForm.mataPelajaran}
                          onChange={(e) => {
                            const mapelBaru = e.target.value;
                            setImportForm({
                              ...importForm,
                              mataPelajaran: mapelBaru,
                              kelas: mapelCocokKelas(mapelBaru, importForm.kelas) ? importForm.kelas : "",
                            });
                          }}
                          className={inputCls}
                          disabled={daftarMapel.length === 0}
                        >
                          <option value="">
                            {daftarMapel.length === 0 ? "Belum ada mata pelajaran" : "Pilih mata pelajaran"}
                          </option>
                          {mapelUntukKelas(importForm.kelas).map((m: string) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Kelas">
                        <select
                          value={importForm.kelas}
                          onChange={(e) => {
                            const kelasBaru = e.target.value;
                            setImportForm({
                              ...importForm,
                              kelas: kelasBaru,
                              mataPelajaran: mapelCocokKelas(importForm.mataPelajaran, kelasBaru)
                                ? importForm.mataPelajaran
                                : "",
                            });
                          }}
                          className={inputCls}
                        >
                          <option value="">Pilih kelas</option>
                          {kelasUntukMapel(importForm.mataPelajaran).map((k) => (
                            <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Durasi Pengerjaan (menit)">
                        <input
                          type="number"
                          min={1}
                          value={importForm.durasiMenit}
                          onChange={(e) => setImportForm({ ...importForm, durasiMenit: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Batas Waktu / Deadline (opsional)">
                        <input
                          type="datetime-local"
                          value={importForm.deadline}
                          onChange={(e) => setImportForm({ ...importForm, deadline: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <div className="flex flex-wrap gap-4">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#59234F] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={importForm.acak}
                          onChange={(e) => setImportForm({ ...importForm, acak: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#70295F]"
                        />
                        Acak urutan soal &amp; pilihan jawaban per siswa
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#59234F] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={importForm.tampilkanNilai}
                          onChange={(e) => setImportForm({ ...importForm, tampilkanNilai: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#70295F]"
                        />
                        Tampilkan nilai ke siswa
                      </label>
                    </div>

                    <Field label="Pilih File Kuis (.docx / .txt, maks 2MB)">
                      <div className="flex gap-2 items-center flex-wrap">
                        <label className="flex-1 min-w-[220px] px-4 py-3 rounded-xl border border-dashed border-[#D9A9C4] bg-white text-sm text-[#81506F] cursor-pointer hover:border-[#A53D78] hover:bg-[#FFF7FB] transition">
                          <span className="font-semibold text-[#59234F]">{importFile ? importFile.name : "Klik untuk pilih file .docx atau .txt"}</span>
                          <input type="file" accept=".docx,.txt" onChange={pilihFileImport} className="hidden" />
                        </label>
                        <button
                          type="button"
                          onClick={bacaFile}
                          disabled={!importFile || readingFile}
                          className="px-4 py-3 rounded-xl bg-[#59234F] text-white text-sm font-semibold hover:bg-[#D94383] transition disabled:opacity-50 shrink-0"
                        >
                          {readingFile ? "Membaca File..." : "Baca File"}
                        </button>
                      </div>
                    </Field>

                    {pesanImport && <p className="text-xs font-semibold text-red-600">{pesanImport}</p>}

                    {/* Pratinjau Hasil Pembacaan File */}
                    {previewData && (
                      <div className="mt-4 p-4 rounded-2xl bg-white border border-[#F0DCE8] space-y-4">
                        <div className="flex items-center justify-between gap-3 flex-wrap border-b border-[#F0DCE8] pb-3">
                          <div className="flex items-center gap-3">
                            <span className="px-3 py-1 rounded-full bg-[#FCE4F0] text-[#70295F] text-xs font-bold">
                              {previewData.soal.length} Soal Terbaca
                            </span>
                            <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-xs font-bold">
                              Total Poin: {previewData.totalPoin}
                            </span>
                          </div>
                          {previewData.error.length === 0 ? (
                            <span className="text-xs font-bold text-green-600 flex items-center gap-1">
                              ✓ Format file valid dan siap disimpan
                            </span>
                          ) : (
                            <span className="text-xs font-bold text-red-600 flex items-center gap-1">
                              ⚠ Format file memiliki error
                            </span>
                          )}
                        </div>

                        {/* Error List */}
                        {previewData.error.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 space-y-1">
                            <p className="text-xs font-bold text-red-700">Daftar Error (Perbaiki file sebelum menyimpan):</p>
                            <ul className="list-disc list-inside text-xs text-red-600 space-y-0.5">
                              {previewData.error.map((err, i) => (
                                <li key={i}>{err}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Warning List */}
                        {previewData.peringatan.length > 0 && (
                          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                            <p className="text-xs font-bold text-amber-700">Peringatan:</p>
                            <ul className="list-disc list-inside text-xs text-amber-600 space-y-0.5">
                              {previewData.peringatan.map((warn, i) => (
                                <li key={i}>{warn}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {/* Pratinjau 3 Soal Pertama */}
                        {previewData.soal.length > 0 && (
                          <div className="space-y-3">
                            <p className="text-xs font-bold text-[#81506F]">Pratinjau 3 Soal Pertama:</p>
                            {previewData.soal.slice(0, 3).map((s, idx) => (
                              <div key={idx} className="p-3.5 rounded-xl border border-[#F0DCE8] bg-[#FFF9FC] space-y-2">
                                <div className="flex items-start justify-between gap-2">
                                  <p className="text-xs font-bold text-[#59234F]">
                                    {idx + 1}. {s.pertanyaan}
                                  </p>
                                  <span className="text-[11px] font-semibold text-[#81506F] shrink-0">
                                    PT: {s.poinBenar} | PF: {s.poinSalah}
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pl-4">
                                  {s.pilihan.map((opsi, oIdx) => {
                                    const huruf = String.fromCharCode(65 + oIdx);
                                    const isKunci = s.jawabanBenar === oIdx;
                                    return (
                                      <div
                                        key={oIdx}
                                        className={`px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-2 ${
                                          isKunci
                                            ? "bg-green-100 text-green-800 font-bold border border-green-300"
                                            : "bg-white text-[#59234F] border border-[#F0DCE8]"
                                        }`}
                                      >
                                        <span className="w-5 h-5 rounded-full bg-[#70295F]/10 flex items-center justify-center font-bold shrink-0">
                                          {huruf}
                                        </span>
                                        <span className="truncate">{opsi}</span>
                                        {isKunci && <span className="ml-auto text-[10px] text-green-700 shrink-0 font-bold">(KUNCI)</span>}
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            ))}
                            {previewData.soal.length > 3 && (
                              <p className="text-xs text-[#B596AA] text-center italic">
                                ... dan {previewData.soal.length - 3} soal lainnya siap disimpan.
                              </p>
                            )}
                          </div>
                        )}

                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={simpanKuisImport}
                            disabled={
                              savingImport ||
                              previewData.error.length > 0 ||
                              previewData.soal.length === 0 ||
                              !importForm.judul ||
                              !importForm.mataPelajaran ||
                              !importForm.kelas
                            }
                            className={btnPrimary}
                          >
                            {savingImport ? "Menyimpan Kuis..." : "Simpan Kuis"}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Form Buat Kuis Manual */}
                {showKuisForm && (
                  <div className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Judul Kuis">
                        <input
                          placeholder="Contoh: Kuis 1 - Pemahaman Dasar"
                          value={kuisForm.judul}
                          onChange={(e) => setKuisForm({ ...kuisForm, judul: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Mata Pelajaran">
                        <select
                          value={kuisForm.mataPelajaran}
                          onChange={(e) => {
                            const mapelBaru = e.target.value;
                            setKuisForm({
                              ...kuisForm,
                              mataPelajaran: mapelBaru,
                              kelas: mapelCocokKelas(mapelBaru, kuisForm.kelas) ? kuisForm.kelas : "",
                            });
                          }}
                          className={inputCls}
                          disabled={daftarMapel.length === 0}
                        >
                          <option value="">
                            {daftarMapel.length === 0 ? "Belum ada mata pelajaran" : "Pilih mata pelajaran"}
                          </option>
                          {mapelUntukKelas(kuisForm.kelas).map((m: string) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Kelas">
                        <select
                          value={kuisForm.kelas}
                          onChange={(e) => {
                            const kelasBaru = e.target.value;
                            setKuisForm({
                              ...kuisForm,
                              kelas: kelasBaru,
                              mataPelajaran: mapelCocokKelas(kuisForm.mataPelajaran, kelasBaru)
                                ? kuisForm.mataPelajaran
                                : "",
                            });
                          }}
                          className={inputCls}
                        >
                          <option value="">Pilih kelas</option>
                          {kelasUntukMapel(kuisForm.mataPelajaran).map((k) => (
                            <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Durasi Pengerjaan (menit)">
                        <input
                          type="number"
                          min={1}
                          value={kuisForm.durasiMenit}
                          onChange={(e) => setKuisForm({ ...kuisForm, durasiMenit: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </Field>
                      <Field label="Batas Waktu / Deadline (opsional)">
                        <input
                          type="datetime-local"
                          value={kuisForm.deadline}
                          onChange={(e) => setKuisForm({ ...kuisForm, deadline: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    <Field label="Petunjuk Kuis (opsional)">
                      <textarea
                        rows={2}
                        placeholder="Petunjuk khusus untuk pengerjaan kuis..."
                        value={kuisForm.deskripsi}
                        onChange={(e) => setKuisForm({ ...kuisForm, deskripsi: e.target.value })}
                        className={inputCls}
                      />
                    </Field>
                    <div className="flex flex-wrap gap-4">
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#59234F] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={kuisForm.acak}
                          onChange={(e) => setKuisForm({ ...kuisForm, acak: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#70295F]"
                        />
                        Acak urutan soal &amp; pilihan jawaban per siswa
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#59234F] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={kuisForm.tampilkanNilai}
                          onChange={(e) => setKuisForm({ ...kuisForm, tampilkanNilai: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#70295F]"
                        />
                        Tampilkan nilai ke siswa
                      </label>
                    </div>

                    <div className="space-y-4 pt-2">
                      <p className="text-sm font-bold text-[#59234F]">Daftar Soal Pilihan Ganda</p>
                      {soalForm.map((s, i) => (
                        <div key={i} className="bg-white rounded-2xl border border-[#F0DCE8] p-4.5 space-y-3 shadow-sm">
                          <div className="flex items-start gap-2.5">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#FCE4F0] text-xs font-bold text-[#B52D78]">
                              {i + 1}
                            </span>
                            <input
                              placeholder="Tuliskan pertanyaan soal di sini..."
                              value={s.pertanyaan}
                              onChange={(e) => updatePertanyaan(i, e.target.value)}
                              className={inputCls + " flex-1"}
                            />
                            {soalForm.length > 1 && (
                              <button
                                onClick={() => hapusSoal(i)}
                                className="text-red-600 text-xs font-semibold px-2.5 py-2 hover:bg-red-50 rounded-xl transition shrink-0"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pl-9">
                            {s.pilihan.map((p, pIdx) => (
                              <label key={pIdx} className="flex items-center gap-2 p-1.5 rounded-xl border border-[#F0DCE8] bg-[#FFF9FC] hover:bg-white transition">
                                <input
                                  type="radio"
                                  name={`jawaban-${i}`}
                                  checked={s.jawabanBenar === pIdx}
                                  onChange={() => updateJawabanBenar(i, pIdx)}
                                  className="accent-[#70295F] ml-1.5 h-4 w-4"
                                />
                                <input
                                  placeholder={`Pilihan ${String.fromCharCode(65 + pIdx)}`}
                                  value={p}
                                  onChange={(e) => updatePilihan(i, pIdx, e.target.value)}
                                  className="w-full bg-transparent px-2 py-1 text-sm text-[#59234F] focus:outline-none"
                                />
                              </label>
                            ))}
                          </div>
                          <p className="text-[11px] text-[#B596AA] pl-9">
                            Pilih bulatan di sebelah kiri opsi untuk menandai jawaban yang benar.
                          </p>
                        </div>
                      ))}
                      <button onClick={tambahSoal} className={btnGhost + " !text-xs font-semibold"}>
                        + Tambah Soal Baru
                      </button>
                    </div>

                    {pesanKuis && <p className="text-xs font-semibold text-red-600">{pesanKuis}</p>}
                    <button onClick={simpanKuis} disabled={savingKuis} className={btnPrimary}>
                      {savingKuis ? "Menyimpan..." : "Simpan Kuis"}
                    </button>
                  </div>
                )}

                {loading ? (
                  <Kosong text="Memuat..." />
                ) : kuisList.length === 0 ? (
                  <Kosong text="Belum ada kuis yang kamu buat." />
                ) : (
                  kuisList.map((k) => (
                    <div key={k._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 flex-wrap hover:bg-[#FFF7FB] transition">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-[#59234F]">{k.judul}</p>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              k.status === "nonaktif"
                                ? "bg-gray-100 text-gray-600"
                                : "bg-emerald-50 text-emerald-700"
                            }`}
                          >
                            {k.status === "nonaktif" ? "Nonaktif" : "Aktif"}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              k.tampilkanNilai === false
                                ? "bg-amber-50 text-amber-700"
                                : "bg-[#FCE4F0] text-[#70295F]"
                            }`}
                          >
                            {k.tampilkanNilai === false ? "Nilai disembunyikan" : "Nilai tampil ke siswa"}
                          </span>
                        </div>
                        <p className="text-xs text-[#81506F] mt-0.5">
                          {k.kelas} &middot; {k.jumlahSoal} soal &middot; {k.jumlahMengerjakan || 0} siswa mengerjakan
                          {k.rataRata != null && ` · Rata-rata: ${k.rataRata}`}
                          {k.deadline && ` · Deadline: ${fmtJam(k.deadline)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        <button onClick={() => toggleTampilNilaiKuis(k)} className={btnGhost}>
                          {k.tampilkanNilai === false ? "Tampilkan Nilai" : "Sembunyikan Nilai"}
                        </button>
                        <button onClick={() => toggleStatusKuis(k)} className={btnGhost}>
                          {k.status === "nonaktif" ? "Aktifkan" : "Nonaktifkan"}
                        </button>
                        <button onClick={() => bukaEditKuis(k)} className={btnGhost}>
                          Edit
                        </button>
                        <button onClick={() => lihatHasilKuis(k)} className={btnGhost}>
                          Lihat Hasil
                        </button>
                        <button onClick={() => hapusKuis(k._id)} className="px-3 py-1.5 rounded-xl text-red-600 text-xs font-semibold hover:bg-red-50 transition">
                          Hapus
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </Box>
            ))}

          {/* ===== NILAI ===== */}
          {nav === "nilai" && (
            <div className="space-y-6">
              <Box
                title="Nilai Manual"
                action={
                  <button
                    onClick={() => {
                      if (showNilaiForm) {
                        setShowNilaiForm(false);
                        setNilaiEditId(null);
                      } else {
                        setNilaiEditId(null);
                        setNilaiForm({ siswa: "", mataPelajaran: "", kelas: "", jenis: "penilaian_manual", nilai: "" });
                        setPesanNilai("");
                        setShowNilaiForm(true);
                      }
                    }}
                    className={btnPrimary}
                  >
                    {showNilaiForm ? "Tutup Form" : "+ Input Nilai"}
                  </button>
                }
              >
                {showNilaiForm && (
                  <div className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <Field label="Kelas">
                        <select
                          value={nilaiForm.kelas}
                          onChange={(e) => {
                            const kelasBaru = e.target.value;
                            setNilaiForm({
                              ...nilaiForm,
                              kelas: kelasBaru,
                              siswa: "",
                              mataPelajaran: mapelCocokKelas(nilaiForm.mataPelajaran, kelasBaru)
                                ? nilaiForm.mataPelajaran
                                : "",
                            });
                          }}
                          className={inputCls}
                        >
                          <option value="">Pilih kelas</option>
                          {kelasUntukMapel(nilaiForm.mataPelajaran).map((k) => (
                            <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Siswa">
                        <select value={nilaiForm.siswa} onChange={(e) => setNilaiForm({ ...nilaiForm, siswa: e.target.value })} className={inputCls} disabled={!nilaiForm.kelas}>
                          <option value="">Pilih siswa</option>
                          {daftarSiswaKelas.map((s) => <option key={s._id} value={s._id}>{s.nama}</option>)}
                        </select>
                      </Field>
                      <Field label="Mata Pelajaran">
                        <select
                          value={nilaiForm.mataPelajaran}
                          onChange={(e) => {
                            const mapelBaru = e.target.value;
                            const tetapKelas = mapelCocokKelas(mapelBaru, nilaiForm.kelas);
                            setNilaiForm({
                              ...nilaiForm,
                              mataPelajaran: mapelBaru,
                              kelas: tetapKelas ? nilaiForm.kelas : "",
                              siswa: tetapKelas ? nilaiForm.siswa : "",
                            });
                          }}
                          className={inputCls}
                          disabled={daftarMapel.length === 0}
                        >
                          <option value="">
                            {daftarMapel.length === 0 ? "Belum ada mata pelajaran" : "Pilih mata pelajaran"}
                          </option>
                          {mapelUntukKelas(nilaiForm.kelas).map((m: string) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </Field>
                      <Field label="Jenis Penilaian">
                        <select value={nilaiForm.jenis} onChange={(e) => setNilaiForm({ ...nilaiForm, jenis: e.target.value as "penilaian_manual" | "kuis" | "ujian_online" | "tugas" })} className={inputCls}>
                          <option value="penilaian_manual">Penilaian Manual</option>
                          <option value="tugas">Tugas</option>
                          <option value="kuis">Kuis</option>
                          <option value="ujian_online">Ujian Online</option>
                        </select>
                      </Field>
                      <Field label="Nilai (0-100)">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          placeholder="Contoh: 85"
                          value={nilaiForm.nilai}
                          onChange={(e) => setNilaiForm({ ...nilaiForm, nilai: e.target.value })}
                          className={inputCls}
                        />
                      </Field>
                    </div>
                    {pesanNilai && <p className="text-xs font-semibold text-red-600">{pesanNilai}</p>}
                    <button onClick={simpanNilaiManual} disabled={savingNilai} className={btnPrimary}>
                      {savingNilai ? "Menyimpan..." : "Simpan Nilai"}
                    </button>
                  </div>
                )}

                {loading ? (
                  <Kosong text="Memuat..." />
                ) : nilaiList.length === 0 ? (
                  <Kosong text="Belum ada nilai yang kamu input." />
                ) : (
                  nilaiList.map((n) => {
                    const namaSiswa = typeof n.siswa === "object" && n.siswa !== null ? (n.siswa as SiswaPopulated).nama : "Siswa";
                    return (
                      <div key={n._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 hover:bg-[#FFF7FB] transition">
                        <div className="min-w-0">
                          <p className="font-bold text-[#59234F]">{namaSiswa}</p>
                          <p className="text-xs text-[#81506F]">{n.mataPelajaran} &middot; {n.kelas} &middot; {n.jenis}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-extrabold text-xl text-[#59234F] mr-2">{n.nilai}</span>
                          <button onClick={() => bukaEditNilai(n)} className={btnGhost}>
                            Edit
                          </button>
                          <button onClick={() => hapusNilaiManual(n._id)} className="px-3 py-1.5 rounded-xl text-red-600 text-xs font-semibold hover:bg-red-50 transition">
                            Hapus
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </Box>

              {/* Rekap Nilai Per Kelas & Mata Pelajaran (Tugas + Kuis Milik Guru + Nilai Manual) */}
              <Box
                title="Rekap Nilai Kelas & Mata Pelajaran"
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => unduhRekapGuru("xlsx")}
                      disabled={!rekapData || rekapData.allRowsCount === 0 || downloadingRekap !== null}
                      className="px-3 py-1.5 rounded-xl bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 transition disabled:opacity-40 cursor-pointer"
                    >
                      {downloadingRekap === "xlsx" ? "Menyiapkan Excel..." : "Unduh Excel"}
                    </button>
                    <button
                      type="button"
                      onClick={() => unduhRekapGuru("docx")}
                      disabled={!rekapData || rekapData.allRowsCount === 0 || downloadingRekap !== null}
                      className="px-3 py-1.5 rounded-xl bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800 transition disabled:opacity-40 cursor-pointer"
                    >
                      {downloadingRekap === "docx" ? "Menyiapkan Word..." : "Unduh Word"}
                    </button>
                    <button
                      type="button"
                      onClick={unduhCsvRekapGuru}
                      disabled={!rekapData || rekapData.rows.length === 0}
                      className={btnGhost + " !text-xs font-semibold disabled:opacity-40"}
                    >
                      Unduh CSV
                    </button>
                  </div>
                }
              >
                {errorExportRekap && (
                  <div className="px-6 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-xs font-semibold text-red-700">
                    <span>{errorExportRekap}</span>
                    <button type="button" onClick={() => setErrorExportRekap("")} className="underline shrink-0">
                      Tutup
                    </button>
                  </div>
                )}

                <div className="px-4 sm:px-6 py-4 border-b border-[#F0DCE8] bg-[#FFF9FC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
                  <Field label="Kelas">
                    <select value={rekapKelas} onChange={(e) => setRekapKelas(e.target.value)} className={inputCls}>
                      <option value="">Semua kelas</option>
                      {kelasList.map((k) => (
                        <option key={k._id} value={k.namaKelas}>{k.namaKelas}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Mata Pelajaran">
                    <select value={rekapMapel} onChange={(e) => setRekapMapel(e.target.value)} className={inputCls}>
                      <option value="">Semua mata pelajaran</option>
                      {(daftarMapel.length ? daftarMapel : mapelList.map((m) => m.nama)).map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="KKM (0-100)">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={rekapKkm}
                      onChange={(e) => {
                        const v = e.target.value === "" ? 0 : Math.min(100, Math.max(0, Number(e.target.value)));
                        setRekapKkm(Number.isFinite(v) ? v : 75);
                      }}
                      className={inputCls}
                    />
                  </Field>
                  <div className="pb-2">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={rekapHanyaRemed}
                        onChange={(e) => setRekapHanyaRemed(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#D94383]"
                      />
                      <span className="text-xs font-semibold text-[#59234F]">Hanya tampilkan remed</span>
                    </label>
                  </div>
                </div>

                {rekapData && rekapData.allRowsCount > 0 && (
                  <div className="px-4 sm:px-6 py-4 border-b border-[#F0DCE8] grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#FCF8FB]">
                    <div className="p-3 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Jumlah siswa</p>
                      <p className="text-xl font-extrabold text-[#59234F] mt-1">{rekapData.ringkasan.jumlahSiswa}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Tuntas (&ge; {rekapKkm})</p>
                      <p className="text-xl font-extrabold text-green-600 mt-1">{rekapData.ringkasan.tuntas}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-white border border-[#F0DCE8] text-center">
                      <p className="text-[11px] font-semibold text-[#81506F]">Rata-rata</p>
                      <p className="text-xl font-extrabold text-[#70295F] mt-1">{rekapData.ringkasan.rataRata}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-red-50/70 border border-red-200 text-center">
                      <p className="text-[11px] font-semibold text-red-700">Jumlah remed</p>
                      <p className="text-xl font-extrabold text-red-700 mt-1">{rekapData.ringkasan.remed}</p>
                    </div>
                  </div>
                )}

                {loadingRekap ? (
                  <Kosong text="Memuat rekap nilai..." />
                ) : !rekapData || rekapData.rows.length === 0 ? (
                  <Kosong
                    text={
                      rekapHanyaRemed && rekapData && rekapData.allRowsCount > 0
                        ? "Tidak ada siswa remedial pada filter ini."
                        : "Belum ada data nilai tugas, kuis, atau nilai manual untuk filter ini."
                    }
                  />
                ) : (
                  <div className="w-full overflow-x-auto">
                    <table className="w-full text-sm min-w-[700px]">
                      <thead>
                        <tr className="text-left text-[#81506F] text-xs font-bold uppercase tracking-wider bg-[#FFF7FB] border-b border-[#F0DCE8]">
                          {rekapData.columns.map((col) => (
                            <th
                              key={col.key}
                              className={`px-4 py-3 ${
                                col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left"
                              }`}
                            >
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {rekapData.rows.map((r) => (
                          <tr
                            key={r.siswaId}
                            className={`border-b border-[#F9EAF2] last:border-0 transition ${
                              r.isRemed ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-[#FFF7FB]"
                            }`}
                          >
                            {rekapData.columns.map((col) => {
                              if (col.key === "keterangan") {
                                return (
                                  <td key={col.key} className="px-4 py-3.5 text-center">
                                    {r.isRemed ? (
                                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-xs font-bold">
                                        Remed
                                      </span>
                                    ) : (
                                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs font-bold">
                                        Tuntas
                                      </span>
                                    )}
                                  </td>
                                );
                              }
                              const val = r.values[col.key];
                              const isNum = typeof val === "number" && Number.isFinite(val);
                              const isBelow = Boolean(col.isScore && isNum && val < rekapKkm);
                              return (
                                <td
                                  key={col.key}
                                  className={`px-4 py-3.5 ${
                                    col.key === "nama" ? "font-bold text-[#59234F]" : "text-[#81506F]"
                                  } ${
                                    col.key === "no"
                                      ? "text-center text-xs text-[#B596AA] font-semibold"
                                      : isNum || col.isNumeric
                                        ? "text-right font-bold"
                                        : "text-left text-xs"
                                  } ${isBelow ? "text-red-600" : isNum ? "text-[#59234F]" : ""}`}
                                >
                                  {val === null || val === undefined ? "-" : val}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </Box>
            </div>
          )}

          {/* ===== PROFIL ===== */}
          {nav === "profil" && (
            <Box title="Profil Saya">
              <div className="px-6 py-6">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-20 h-20 rounded-full bg-[#70295F] text-white text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-md">
                    {profilForm.foto ? <img src={profilForm.foto} alt="" className="w-full h-full object-cover" /> : user.nama?.[0]?.toUpperCase()}
                  </div>
                  <div>
                    <label className="inline-block px-3.5 py-1.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#70295F] cursor-pointer hover:bg-[#FFF0F6] transition shadow-sm">
                      Ganti Foto
                      <input type="file" accept="image/*" onChange={pilihFoto} className="hidden" />
                    </label>
                    <p className="text-[11px] text-[#B596AA] mt-1">JPG/PNG, maks 2MB</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                  <div className="p-3.5 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                    <label className="text-xs font-semibold text-[#81506F]">Nama</label>
                    <p className="text-sm text-[#59234F] font-bold mt-1">{user.nama}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                    <label className="text-xs font-semibold text-[#81506F]">Email (Login)</label>
                    <p className="text-sm text-[#59234F] font-bold mt-1">{user.email || "-"}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                    <label className="text-xs font-semibold text-[#81506F]">NIP</label>
                    <p className="text-sm text-[#59234F] font-bold mt-1">{user.nip || "-"}</p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                    <label className="text-xs font-semibold text-[#81506F]">Mata Pelajaran</label>
                    <p className="text-sm text-[#59234F] font-bold mt-1">{user.mataPelajaran?.join(", ") || "-"}</p>
                  </div>
                </div>

                <p className="text-xs text-[#B596AA] mb-4">
                  Data di atas cuma bisa diubah oleh Admin. Kamu bisa ubah data di bawah ini sendiri:
                </p>

                <div className="space-y-4 max-w-md">
                  <div>
                    <label className="text-xs font-semibold text-[#81506F]">No. Telepon</label>
                    <input
                      value={profilForm.noTelepon}
                      onChange={(e) => setProfilForm({ ...profilForm, noTelepon: e.target.value })}
                      className={inputCls + " mt-1"}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[#81506F]">Alamat</label>
                    <textarea
                      value={profilForm.alamat}
                      onChange={(e) => setProfilForm({ ...profilForm, alamat: e.target.value })}
                      rows={3}
                      className={inputCls + " mt-1"}
                    />
                  </div>
                  <button onClick={simpanProfil} disabled={savingProfil} className={btnPrimary}>
                    {savingProfil ? "Menyimpan..." : "Simpan Perubahan"}
                  </button>
                  {profilPesan && <p className="text-xs font-semibold text-[#81506F]">{profilPesan}</p>}
                </div>

                <UbahPasswordForm />
              </div>
            </Box>
          )}
        </div>
      </main>
    </div>
  );
}
