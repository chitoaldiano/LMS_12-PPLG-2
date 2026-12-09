"use client";

import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import { UbahPasswordForm } from "@/components/ProfilPanel";
import { verifyClientSession, logoutClient } from "@/lib/clientSession";
import { bacaPdfKeDataUrl, bukaLampiranDataUrl, kompresGambarKeDataUrl } from "@/lib/fileUpload";
import type {
  UserItem,
  MateriItem,
  TugasItem,
  NilaiSiswaItem,
  RingkasanMapelSiswa,
  RingkasanNilaiSiswa,
  PengumumanItem,
  KuisItem,
  GuruPopulated,
} from "@/types/lms";

const PATHS: Record<string, string> = {
  beranda: "M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V9.5Z",
  materi: "M5 4h11a2 2 0 0 1 2 2v14l-7-3-7 3V6a2 2 0 0 1 1-1Z",
  tugas: "M9 11l3 3 8-8M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9",
  kuis: "M9 11l3 3 8-8M4 4h9M4 9h5M4 14h9M4 19h5",
  nilai: "M4 20V10M10 20V4M16 20v-8M22 20H2",
  pengumuman: "M3 11v2a1 1 0 0 0 1 1h3l5 4V6L7 10H4a1 1 0 0 0-1 1ZM16 8.5a5 5 0 0 1 0 7",
  profil: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 20c0-4 3.6-6 8-6s8 2 8 6",
  logout: "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9",
};

const NAV = [
  ["beranda", "Beranda"],
  ["materi", "Materi"],
  ["tugas", "Tugas"],
  ["kuis", "Kuis"],
  ["nilai", "Nilai"],
  ["pengumuman", "Pengumuman"],
  ["profil", "Profil"],
];

const fmt = (d: string | Date | undefined | null) =>
  d ? new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-";

const fmtJam = (d: string | Date | undefined | null) =>
  d ? new Date(d).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "-";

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

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bg-white rounded-2xl border border-[#F0DCE8] shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-[#F0DCE8]">
        <h2 className="font-semibold text-[#59234F]">{title}</h2>
      </div>
      {children}
    </div>
  );
}

const Kosong = ({ text }: { text: string }) => <p className="px-6 py-10 text-sm text-[#B596AA] text-center">{text}</p>;

function Pengumuman({ list }: { list: PengumumanItem[] }) {
  return (
    <>
      {list.map((p) => (
        <div key={p._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0">
          <div className="flex items-center gap-2 mb-1">
            {p.prioritas === "penting" && (
              <span className="px-2 py-0.5 rounded-full bg-red-50 text-red-600 text-[11px] font-semibold">Penting</span>
            )}
            <span className="text-xs text-[#B596AA]">{fmt(p.createdAt)}</span>
          </div>
          <p className="font-semibold text-[#59234F]">{p.judul}</p>
          <p className="text-sm text-[#8B6B82] mt-1 whitespace-pre-line">{p.isi}</p>
        </div>
      ))}
    </>
  );
}

export default function SiswaDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<UserItem | null>(null);
  const [nav, setNav] = useState("beranda");
  const [loading, setLoading] = useState(true);
  const [materi, setMateri] = useState<MateriItem[]>([]);
  const [tugas, setTugas] = useState<TugasItem[]>([]);
  const [nilaiItems, setNilaiItems] = useState<NilaiSiswaItem[]>([]);
  const [ringkasanNilai, setRingkasanNilai] = useState<RingkasanNilaiSiswa>({
    totalItem: 0,
    rataRata: null,
    tertinggi: null,
    terendah: null,
    tuntas: 0,
    remed: 0,
  });
  const [ringkasanMapel, setRingkasanMapel] = useState<RingkasanMapelSiswa[]>([]);
  const [filterMapelNilai, setFilterMapelNilai] = useState("");
  const [filterJenisNilai, setFilterJenisNilai] = useState("");
  const [cariNilai, setCariNilai] = useState("");
  const [hanyaRemedNilai, setHanyaRemedNilai] = useState(false);
  const [pengumuman, setPengumuman] = useState<PengumumanItem[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [pesan, setPesan] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<Record<string, "link" | "pdf" | "foto">>({});
  const [fileTerpilih, setFileTerpilih] = useState<
    Record<string, { dataUrl: string; namaFile: string; tipe: "pdf" | "foto" } | null>
  >({});
  const [previewTugasPdf, setPreviewTugasPdf] = useState<string | null>(null);
  const [previewFotoSiswa, setPreviewFotoSiswa] = useState<{ url: string; nama: string } | null>(null);

  // ==== Kuis / Ujian Online ====
  const [kuisList, setKuisList] = useState<KuisItem[]>([]);
  const [kuisNotif, setKuisNotif] = useState("");

  // ==== Preview materi (PDF) ====
  const [previewMateri, setPreviewMateri] = useState<string | null>(null);

  // ==== Profil ====
  const [profilForm, setProfilForm] = useState({ noTelepon: "", alamat: "", foto: "" });
  const [savingProfil, setSavingProfil] = useState(false);
  const [profilPesan, setProfilPesan] = useState("");

  // ==== Notifikasi & Navigasi Mobile ====
  const [bellOpen, setBellOpen] = useState(false);
  const [bellExpand, setBellExpand] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cariTeksSiswa, setCariTeksSiswa] = useState("");
  const [searchOpenSiswa, setSearchOpenSiswa] = useState(false);

  useEffect(() => {
    const handleHash = () => {
      const hash = window.location.hash.replace("#", "").toLowerCase();
      if (["beranda", "materi", "tugas", "kuis", "nilai", "pengumuman", "profil"].includes(hash)) {
        setNav(hash);
      }
    };
    handleHash();

    const sp = new URLSearchParams(window.location.search);
    const tab = (sp.get("tab") || "").toLowerCase();
    const pesanQuery = sp.get("pesan");
    if (["beranda", "materi", "tugas", "kuis", "nilai", "pengumuman", "profil"].includes(tab)) {
      setNav(tab);
    }
    if (pesanQuery === "sudah-dikerjakan") {
      setNav("kuis");
      setKuisNotif("Kuis ini sudah pernah kamu kerjakan dan tidak dapat dibuka kembali.");
    }
    if (tab || pesanQuery) {
      window.history.replaceState(null, "", window.location.pathname + window.location.hash);
    }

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
    if (u.role !== "siswa") {
      router.push("/login");
      return;
    }
    setUser(u);
    setProfilForm({ noTelepon: u.noTelepon || "", alamat: u.alamat || "", foto: u.foto || "" });
    muat(u);
    verifyClientSession("siswa").then((verified) => {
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
    const fetchNilaiSaya = async () => {
      try {
        const res = await fetch("/api/nilai/saya");
        const r = await res.json();
        if (r.success && r.data) {
          return {
            items: Array.isArray(r.data.items) ? (r.data.items as NilaiSiswaItem[]) : [],
            ringkasan: r.data.ringkasan as RingkasanNilaiSiswa,
            ringkasanMapel: Array.isArray(r.data.ringkasanMapel)
              ? (r.data.ringkasanMapel as RingkasanMapelSiswa[])
              : [],
          };
        }
      } catch {
        // Abaikan
      }
      return {
        items: [],
        ringkasan: { totalItem: 0, rataRata: null, tertinggi: null, terendah: null, tuntas: 0, remed: 0 },
        ringkasanMapel: [],
      };
    };
    const k = encodeURIComponent(u.kelas || "");
    const [m, t, nSaya, p, q] = await Promise.all([
      j<MateriItem>(`/api/materi?kelas=${k}`),
      j<TugasItem>(`/api/tugas?kelas=${k}&siswa=${u._id}`),
      fetchNilaiSaya(),
      j<PengumumanItem>("/api/pengumuman?target=siswa"),
      j<KuisItem>(`/api/kuis?kelas=${k}&siswa=${u._id}`),
    ]);
    setMateri(m);
    setTugas(t);
    setNilaiItems(nSaya.items);
    setRingkasanNilai(nSaya.ringkasan);
    setRingkasanMapel(nSaya.ringkasanMapel);
    setPengumuman(p);
    setKuisList(q);
    setLoading(false);
  }

  async function pilihFile(t: TugasItem, e: ChangeEvent<HTMLInputElement>, targetTipe: "pdf" | "foto") {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl =
        targetTipe === "pdf"
          ? await bacaPdfKeDataUrl(file)
          : await kompresGambarKeDataUrl(file);
      setFileTerpilih((prev) => ({
        ...prev,
        [t._id]: { dataUrl, namaFile: file.name, tipe: targetTipe },
      }));
      setPesan((prev) => ({ ...prev, [t._id]: "" }));
    } catch (err: unknown) {
      setPesan((prev) => ({
        ...prev,
        [t._id]: err instanceof Error ? err.message : "Gagal memproses file",
      }));
    }
  }

  async function kumpul(t: TugasItem) {
    if (!user) return;
    const modeAktif = mode[t._id] || "link";
    let payload: { siswaId: string; fileUrl: string; namaFile?: string; tipe: "link" | "pdf" | "foto" };

    if (modeAktif === "pdf" || modeAktif === "foto") {
      const dipilih = fileTerpilih[t._id];
      if (!dipilih || dipilih.tipe !== modeAktif) {
        return setPesan((prev) => ({
          ...prev,
          [t._id]: modeAktif === "pdf" ? "Pilih file PDF dulu" : "Pilih foto dari galeri atau kamera dulu",
        }));
      }
      payload = {
        siswaId: user._id,
        fileUrl: dipilih.dataUrl,
        namaFile: dipilih.namaFile,
        tipe: modeAktif,
      };
    } else {
      const fileUrl = (links[t._id] || "").trim();
      if (!fileUrl) return setPesan((prev) => ({ ...prev, [t._id]: "Isi link tugas dulu" }));
      payload = { siswaId: user._id, fileUrl, tipe: "link" };
    }

    const res = await fetch(`/api/tugas/${t._id}/kumpul`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const r = await res.json();

    setPesan((prev) => ({ ...prev, [t._id]: r.success ? "Tugas berhasil dikumpulkan" : r.message }));
    if (r.success) {
      setLinks((prev) => ({ ...prev, [t._id]: "" }));
      setFileTerpilih((prev) => ({ ...prev, [t._id]: null }));
      muat(user);
    }
  }

  async function logout() {
    await logoutClient();
    router.push("/login");
  }

  function pilihFoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setProfilPesan("File harus berupa gambar");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setProfilPesan("Ukuran foto maksimal 2MB");
      return;
    }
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
    const res = await fetch(`/api/users/${user._id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(profilForm),
    });
    const r = await res.json();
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

  // Gabungan aktivitas terbaru buat notifikasi bell (materi, tugas, kuis, pengumuman)
  const aktivitas = [
    ...materi.map((m) => ({ judul: `Materi baru: ${m.judul}`, waktu: m.createdAt })),
    ...tugas.map((t) => ({ judul: `Tugas baru: ${t.judul}`, waktu: t.createdAt })),
    ...kuisList.map((k) => ({ judul: `Kuis baru: ${k.judul}`, waktu: k.createdAt })),
    ...pengumuman.map((p) => ({ judul: `Pengumuman: ${p.judul}`, waktu: p.createdAt })),
  ]
    .filter((a): a is { judul: string; waktu: string } => typeof a.waktu === "string")
    .sort((a, b) => new Date(b.waktu).getTime() - new Date(a.waktu).getTime());

  const belum = tugas.filter((t) => !t.pengumpulan).length;
  const kuisBelum = kuisList.filter((k) => !k.sudahDikerjakan).length;
  const rata = ringkasanNilai.rataRata !== null ? ringkasanNilai.rataRata : "-";
  const daftarMapelNilai = Array.from(new Set(nilaiItems.map((item) => item.mataPelajaran).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, "id")
  );
  const nilaiTersaring = nilaiItems.filter((item) => {
    if (filterMapelNilai && item.mataPelajaran !== filterMapelNilai) return false;
    if (filterJenisNilai && item.jenis !== filterJenisNilai) return false;
    if (hanyaRemedNilai && !item.isRemed) return false;
    if (cariNilai.trim()) {
      const q = cariNilai.toLowerCase().trim();
      const cocok =
        item.judul.toLowerCase().includes(q) ||
        item.mataPelajaran.toLowerCase().includes(q) ||
        item.guruNama.toLowerCase().includes(q) ||
        item.jenisLabel.toLowerCase().includes(q);
      if (!cocok) return false;
    }
    return true;
  });
  const stats = [
    ["Materi", materi.length],
    ["Tugas belum dikumpulkan", belum],
    ["Kuis belum dikerjakan", kuisBelum],
    ["Rata-rata nilai", rata],
    ["Pengumuman", pengumuman.length],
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
              {user.foto ? <img src={user.foto} alt="" className="w-full h-full object-cover" /> : user.nama?.[0]?.toUpperCase() || "S"}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{user.nama}</span>
              <span className="block truncate text-[11px] text-white/60">Siswa · {user.kelas || "-"}</span>
            </span>
          </div>
          <button onClick={logout} title="Logout" className="flex min-h-[42px] w-full items-center justify-start gap-3 rounded-xl px-3.5 py-2 text-[13px] font-semibold text-white/75 transition hover:bg-white/10 hover:text-white md:justify-center lg:justify-start">
            <Ico k="logout" className="h-[19px] w-[19px] shrink-0" />
            <span className="md:hidden lg:inline">Logout</span>
          </button>
        </div>
      </aside>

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
                  value={cariTeksSiswa}
                  onChange={(e) => {
                    setCariTeksSiswa(e.target.value);
                    setSearchOpenSiswa(true);
                  }}
                  onFocus={() => setSearchOpenSiswa(true)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const q = cariTeksSiswa.toLowerCase().trim();
                      if (!q) return;
                      const matched = NAV.find(([, l]) => l.toLowerCase().includes(q));
                      if (matched) {
                        setNav(matched[0]);
                        setSearchOpenSiswa(false);
                      } else if (materi.some((m) => m.judul.toLowerCase().includes(q))) {
                        setNav("materi");
                        setSearchOpenSiswa(false);
                      } else if (tugas.some((t) => t.judul.toLowerCase().includes(q))) {
                        setNav("tugas");
                        setSearchOpenSiswa(false);
                      } else if (kuisList.some((k) => k.judul.toLowerCase().includes(q))) {
                        setNav("kuis");
                        setSearchOpenSiswa(false);
                      } else if (pengumuman.some((p) => p.judul.toLowerCase().includes(q))) {
                        setNav("pengumuman");
                        setSearchOpenSiswa(false);
                      }
                    } else if (e.key === "Escape") {
                      setSearchOpenSiswa(false);
                    }
                  }}
                  placeholder="Cari materi, tugas, kuis, atau menu..."
                  className="w-full bg-transparent text-sm text-[#59234F] placeholder:text-[#A78A9D] outline-none"
                />
                {cariTeksSiswa && (
                  <button
                    type="button"
                    onClick={() => {
                      setCariTeksSiswa("");
                      setSearchOpenSiswa(false);
                    }}
                    className="text-[#A78A9D] hover:text-[#59234F] text-xs font-bold p-0.5"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* Dropdown Hasil Pencarian Siswa */}
              {searchOpenSiswa && (
                <div className="absolute left-0 mt-2 w-full bg-white rounded-2xl border border-[#F0DCE8] shadow-2xl z-50 overflow-hidden py-1 max-h-[380px] overflow-y-auto">
                  <div className="flex items-center justify-between px-3.5 py-1.5 border-b border-[#F0DCE8] bg-[#FFF9FC]">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#B596AA]">
                      {cariTeksSiswa ? `Hasil untuk "${cariTeksSiswa}"` : "Pintasan Menu Siswa"}
                    </p>
                    <button onClick={() => setSearchOpenSiswa(false)} className="text-[10px] text-[#A78A9D] hover:text-[#59234F]">
                      Tutup
                    </button>
                  </div>

                  <div className="p-1">
                    {NAV.filter(([, l]) => !cariTeksSiswa || l.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim())).map(([k, l]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setNav(k);
                          setSearchOpenSiswa(false);
                        }}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-left text-xs font-semibold transition ${
                          nav === k ? "bg-[#FCEAF2] text-[#8B3569]" : "text-[#59234F] hover:bg-[#FFF0F6]"
                        }`}
                      >
                        <span className="p-1 rounded-lg bg-[#FCE4F0] text-[#B52D78]">
                          <Ico k={k} className="w-3.5 h-3.5" />
                        </span>
                        <span className="flex-1">Buka {l}</span>
                        <span className="text-[10px] text-[#B596AA]">Buka &rarr;</span>
                      </button>
                    ))}
                  </div>

                  {cariTeksSiswa.trim() && (
                    <div className="border-t border-[#F0DCE8] p-1 bg-[#FAFAFA]">
                      {materi.filter((m) => m.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Materi Pembelajaran</p>
                          {materi
                            .filter((m) => m.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((m) => (
                              <button
                                key={m._id}
                                onClick={() => {
                                  setNav("materi");
                                  setSearchOpenSiswa(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{m.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{m.mataPelajaran}</span>
                              </button>
                            ))}
                        </div>
                      )}
                      {tugas.filter((t) => t.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Tugas</p>
                          {tugas
                            .filter((t) => t.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((t) => (
                              <button
                                key={t._id}
                                onClick={() => {
                                  setNav("tugas");
                                  setSearchOpenSiswa(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{t.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{t.mataPelajaran}</span>
                              </button>
                            ))}
                        </div>
                      )}
                      {kuisList.filter((k) => k.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim())).length > 0 && (
                        <div className="mb-1">
                          <p className="px-3 py-1 text-[10px] font-bold text-[#8A7182]">Kuis Online</p>
                          {kuisList
                            .filter((k) => k.judul.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim()))
                            .slice(0, 2)
                            .map((k) => (
                              <button
                                key={k._id}
                                onClick={() => {
                                  setNav("kuis");
                                  setSearchOpenSiswa(false);
                                }}
                                className="w-full text-left px-3 py-1.5 rounded-lg text-xs hover:bg-[#FFF0F6] flex justify-between"
                              >
                                <span className="font-semibold text-[#59234F] truncate">{k.judul}</span>
                                <span className="text-[10px] text-[#B596AA] shrink-0 ml-2">{k.mataPelajaran}</span>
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
              onClick={() => setSearchOpenSiswa((v) => !v)}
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
                onClick={() => { setBellOpen((v) => !v); setBellExpand(false); }}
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
                    <p className="text-sm font-semibold text-[#59234F]">Aktivitas Terbaru</p>
                  </div>
                  <div className="max-h-80 overflow-y-auto">
                    {aktivitas.length === 0 ? (
                      <p className="px-4 py-6 text-xs text-[#B596AA] text-center">Belum ada aktivitas.</p>
                    ) : (
                      (bellExpand ? aktivitas.slice(0, 20) : aktivitas.slice(0, 5)).map((a, i) => (
                        <div key={i} className="px-4 py-2.5 border-b border-[#F9EAF2] last:border-0">
                          <p className="text-xs text-[#59234F]">{a.judul}</p>
                          <p className="text-[10px] text-[#B596AA] mt-0.5">{waktuRelatif(a.waktu)}</p>
                        </div>
                      ))
                    )}
                  </div>
                  {aktivitas.length > 5 && (
                    <button onClick={() => setBellExpand((v) => !v)} className="w-full px-4 py-2 text-xs font-medium text-[#59234F] hover:bg-[#FFF7FB] transition border-t border-[#F0DCE8]">
                      {bellExpand ? "Sembunyikan" : "Lihat Semua"}
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="h-7 sm:h-10 w-px bg-[#F0DCE8]" />

            <button onClick={() => setNav("profil")} className="flex items-center gap-2 sm:gap-3 text-left">
              <span className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-[#70295F] text-white text-xs sm:text-sm font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-sm">
                {user.foto ? <img src={user.foto} alt="" className="w-full h-full object-cover" /> : user.nama?.[0]?.toUpperCase()}
              </span>
              <span className="hidden sm:block">
                <span className="block text-sm font-bold text-[#59234F]">{user.nama}</span>
                <span className="block text-xs text-[#B596AA]">Siswa · {user.kelas || "-"}</span>
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Search Overlay */}
        {searchOpenSiswa && (
          <div className="sm:hidden px-3 py-2.5 bg-white border-b border-[#F0DCE8] shadow-md z-20">
            <div className="flex items-center gap-2 bg-[#FFF7FB] border border-[#EEDCE7] rounded-xl px-3 py-2">
              <svg viewBox="0 0 24 24" className="w-4 h-4 text-[#6B2858] shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
              <input
                type="text"
                autoFocus
                value={cariTeksSiswa}
                onChange={(e) => setCariTeksSiswa(e.target.value)}
                placeholder="Cari materi, tugas, kuis..."
                className="w-full bg-transparent text-sm text-[#59234F] outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpenSiswa(false)}
                className="text-xs font-semibold text-[#8B3569] hover:text-[#59234F] px-1"
              >
                Tutup
              </button>
            </div>
            <div className="mt-2 max-h-56 overflow-y-auto space-y-1">
              {NAV.filter(([, l]) => !cariTeksSiswa || l.toLowerCase().includes(cariTeksSiswa.toLowerCase().trim())).map(([k, l]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setNav(k);
                    setSearchOpenSiswa(false);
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
        {nav === "beranda" && (
          <>
            <section className="relative mb-5 min-h-[190px] sm:min-h-[230px] w-full overflow-hidden rounded-[26px] border border-[#F1CFE0] bg-gradient-to-r from-[#FCE5F0] via-[#F8D8E8] to-[#E9BBD4] shadow-[0_8px_28px_rgba(91,31,75,0.07)] lg:min-h-[245px]">
              <div className="relative z-10 box-border w-full md:w-[60%] lg:w-[58%] min-w-0 px-5 py-6 sm:px-8 lg:px-9 lg:py-8">
                <span className="inline-flex items-center rounded-full bg-[#70295F] text-white px-3 py-1 text-[10px] font-bold tracking-wider">RUANG BELAJAR SISWA</span>
                <h1 className="text-2xl sm:text-3xl xl:text-[38px] leading-tight font-extrabold text-[#572047] mt-3">Halo, {user?.nama ? user.nama.split(" ")[0] : "Siswa"}!<br />Semangat belajar hari ini.</h1>
                <p className="text-xs sm:text-sm xl:text-base text-[#81506F] mt-2 sm:mt-3 leading-relaxed max-w-[560px]">Pantau materi, kerjakan tugas, ikuti kuis, dan lihat perkembangan belajarmu di LMS SMK Citra Negara.</p>
                <div className="mt-3 sm:mt-4 inline-flex items-center gap-2 rounded-full bg-white/75 px-3 py-1.5 sm:px-4 sm:py-2 text-xs font-semibold text-[#70295F]">
                  <span className="w-2 h-2 rounded-full bg-[#D94383]" /> Kelas {user.kelas || "-"}
                </div>
              </div>
              <div className="pointer-events-none absolute bottom-0 right-0 top-0 flex w-[55%] sm:w-[48%] md:w-[44%] items-end justify-center opacity-30 md:opacity-95">
                <svg viewBox="0 0 520 260" className="w-full h-full" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
                  <circle cx="405" cy="48" r="58" fill="#F9EAF2" opacity=".65"/>
                  <path d="M40 116 250 28 470 116v144H40Z" fill="#F9F0F5" stroke="#B66C98" strokeWidth="7"/>
                  <path d="M18 119 250 18 493 119" fill="none" stroke="#9C4D7D" strokeWidth="13" strokeLinejoin="round"/>
                  <path d="M75 137h350v8H75zM75 205h350v8H75z" fill="#D49AB8"/>
                  {Array.from({length:6},(_,i)=><g key={i}><rect x={88+i*55} y="153" width="36" height="38" rx="4" fill="#B66C98"/><path d={`M${106+i*55} 153v38`} stroke="#F9EAF2" strokeWidth="3"/></g>)}
                  <path d="M0 247h520v13H0z" fill="#B66C98"/>
                  <path d="M28 188c-28-35 4-72 32-52 17-34 60-15 49 17 27 16 13 52-18 52H28Z" fill="#789B7D"/>
                  <path d="M72 200v55" stroke="#8D6B4F" strokeWidth="10"/>
                  <path d="M445 193c-25-32 3-66 29-48 16-31 54-14 44 16 24 15 12 47-16 47h-57Z" fill="#789B7D"/>
                  <path d="M478 205v50" stroke="#8D6B4F" strokeWidth="9"/>
                </svg>
              </div>
            </section>
            <div className="mb-5 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-5">
              {stats.map(([label, v], i) => {
                const navKey = ["materi", "tugas", "kuis", "nilai", "pengumuman"][i];
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setNav(navKey)}
                    className="flex text-left min-h-[92px] sm:min-h-[116px] items-center justify-between gap-2.5 sm:gap-3 rounded-2xl border border-[#F5D8E7] bg-white px-3 sm:px-4 py-2.5 sm:py-3.5 shadow-[0_4px_14px_rgba(91,31,75,0.045)] hover:-translate-y-1 hover:border-[#D95A91]/50 hover:shadow-[0_12px_28px_rgba(91,31,75,0.1)] active:scale-[0.98] transition-all cursor-pointer group"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-full bg-[#FCE4F0] text-[#B52D78] group-hover:scale-110 group-hover:bg-[#FAD0E4] transition-transform">
                        <Ico k={navKey} className="h-5 w-5 sm:h-6 sm:w-6" />
                      </span>
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-[11px] sm:text-xs font-semibold leading-snug text-[#81506F]">{label}</p>
                        <p className="mt-0.5 sm:mt-1 text-xl sm:text-2xl lg:text-3xl font-extrabold leading-none text-[#59234F]">{v}</p>
                        <p className="text-[10px] text-[#B596AA] mt-1 group-hover:text-[#D94383] transition-colors font-medium flex items-center gap-0.5">
                          Buka {navKey} &rarr;
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
            <section className="overflow-hidden rounded-[24px] border border-[#F5D8E7] bg-white shadow-[0_6px_22px_rgba(91,31,75,0.05)]">
              <div className="flex items-center gap-3 px-4 py-4 sm:px-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#FCE4F0] text-[#B52D78]">
                  <Ico k="pengumuman" className="h-6 w-6" />
                </span>
                <h2 className="text-lg font-bold text-[#59234F] sm:text-xl">Pengumuman Terbaru</h2>
                <button onClick={() => setNav("pengumuman")} className="ml-auto shrink-0 text-xs font-semibold text-[#D94383] transition hover:text-[#70295F] sm:text-sm">
                  Lihat Semua <span aria-hidden="true">→</span>
                </button>
              </div>
              <div className="mx-5 h-px bg-[#F5D8E7]" />
              {pengumuman.length === 0 ? (
                <div className="flex min-h-[190px] flex-col items-center justify-center px-5 py-7 text-center">
                  <div className="relative mb-3 flex h-[82px] w-[190px] items-center justify-center">
                    <div className="absolute bottom-1 h-10 w-44 rounded-full bg-[#FCE4F0]" />
                    <div className="absolute bottom-2 left-3 h-10 w-20 rounded-full bg-[#FCEAF3]" />
                    <div className="absolute bottom-2 right-3 h-9 w-20 rounded-full bg-[#FCEAF3]" />
                    <svg viewBox="0 0 120 100" className="relative z-10 h-[82px] w-[100px] -rotate-6" aria-hidden="true">
                      <path d="M18 38 76 18v56L18 54Z" fill="#EFA5CA" />
                      <path d="M76 18 103 9v74L76 74Z" fill="#B52D78" />
                      <path d="M26 54 42 82q5 8 13 2l7-6-20-26Z" fill="#76245F" />
                      <path d="M34 42 76 28v35L34 50Z" fill="#FFF5FA" opacity=".9" />
                      <path d="m93 4 9-9M108 23l12-3M108 67l12 4" stroke="#D94383" strokeWidth="4" strokeLinecap="round" />
                    </svg>
                  </div>
                  <p className="text-sm font-bold text-[#59234F]">Belum ada pengumuman terbaru</p>
                  <p className="mt-1 text-xs text-[#B596AA] sm:text-sm">Informasi dari sekolah dan guru akan muncul di sini.</p>
                </div>
              ) : <Pengumuman list={pengumuman.slice(0, 3)} />}
            </section>
          </>
        )}

        {nav === "materi" && (
          <Box title="Materi Pembelajaran">
            {loading ? <Kosong text="Memuat..." /> : materi.length === 0 ? <Kosong text="Belum ada materi untuk kelasmu." /> : materi.map((m) => {
              const guruNama = typeof m.guru === "object" && m.guru !== null ? (m.guru as GuruPopulated).nama : "Guru";
              return (
                <div key={m._id} className="border-b border-[#F9EAF2] last:border-0">
                  <div className="px-6 py-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#59234F]">{m.judul}</p>
                      <p className="text-xs text-[#B596AA] mt-0.5">
                        {m.mataPelajaran} &middot; {guruNama} &middot; {m.tipe === "pdf" ? "PDF" : "Tautan"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {m.tipe === "pdf" && (
                        <button
                          onClick={() => setPreviewMateri(previewMateri === m._id ? null : m._id)}
                          className="px-3 py-2 rounded-lg border border-[#E8C9DA] text-[#59234F] text-xs font-medium hover:bg-[#FFF7FB] transition"
                        >
                          {previewMateri === m._id ? "Tutup" : "Pratinjau"}
                        </button>
                      )}
                      <a href={m.fileUrl} target="_blank" rel="noreferrer" className="px-4 py-2 rounded-lg bg-[#59234F] text-white text-xs font-medium hover:bg-[#D85A93] hover:text-[#59234F] transition">
                        Buka
                      </a>
                    </div>
                  </div>
                  {previewMateri === m._id && (
                    <div className="px-6 pb-5">
                      <iframe src={m.fileUrl} className="w-full h-[480px] rounded-lg border border-[#F0DCE8]" title={m.judul} />
                    </div>
                  )}
                </div>
              );
            })}
          </Box>
        )}

        {nav === "tugas" && (
          <Box title="Tugas">
            {loading ? <Kosong text="Memuat..." /> : tugas.length === 0 ? <Kosong text="Belum ada tugas untuk kelasmu." /> : tugas.map((t) => {
              const telat = !t.pengumpulan && new Date(t.deadline) < new Date();
              const badge = t.pengumpulan
                ? ["Sudah dikumpulkan", "bg-green-50 text-green-700"]
                : telat
                ? ["Lewat deadline", "bg-red-50 text-red-600"]
                : ["Belum dikumpulkan", "bg-amber-50 text-amber-700"];
              return (
                <div key={t._id} className="px-6 py-5 border-b border-[#F9EAF2] last:border-0">
                  <div className="flex items-start justify-between gap-4 flex-wrap">
                    <div>
                      <p className="font-semibold text-[#59234F]">{t.judul}</p>
                      <p className="text-xs text-[#B596AA] mt-0.5">
                        {t.mataPelajaran} &middot; Deadline {fmt(t.deadline)}
                      </p>
                      {t.deskripsi && <p className="text-sm text-[#8B6B82] mt-2 whitespace-pre-line">{t.deskripsi}</p>}
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${badge[1]}`}>{badge[0]}</span>
                  </div>
                  {t.fileUrl && (
                    <div className="mt-3 p-3 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8] flex items-center justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#59234F] truncate">
                          Lampiran Soal PDF: {t.namaFile || "tugas.pdf"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewTugasPdf(previewTugasPdf === t._id ? null : t._id)}
                          className="px-3 py-1.5 rounded-lg border border-[#E8C9DA] text-[#59234F] text-xs font-semibold hover:bg-white transition cursor-pointer"
                        >
                          {previewTugasPdf === t._id ? "Tutup Pratinjau" : "Pratinjau PDF"}
                        </button>
                        <button
                          type="button"
                          onClick={() => bukaLampiranDataUrl(t.fileUrl!)}
                          className="px-3 py-1.5 rounded-lg bg-[#59234F] text-white text-xs font-semibold hover:bg-[#D85A93] hover:text-[#59234F] transition cursor-pointer"
                        >
                          Buka PDF
                        </button>
                      </div>
                    </div>
                  )}
                  {previewTugasPdf === t._id && t.fileUrl && (
                    <div className="mt-3">
                      <iframe
                        src={t.fileUrl}
                        className="w-full h-[420px] rounded-xl border border-[#F0DCE8]"
                        title={t.namaFile || t.judul}
                      />
                    </div>
                  )}
                  {t.pengumpulan?.nilai != null && (
                    <div className="mt-2 p-3 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                      <p className="text-sm text-[#59234F]">
                        Nilai: <strong>{t.pengumpulan.nilai}</strong>
                      </p>
                      {t.pengumpulan.catatan && (
                        <p className="text-xs text-[#8B6B82] mt-1">
                          Catatan guru: <span className="font-medium text-[#59234F]">{t.pengumpulan.catatan}</span>
                        </p>
                      )}
                    </div>
                  )}

                  {t.pengumpulan && (
                    <div className="text-xs text-[#8B6B82] mt-2 flex items-center gap-2 flex-wrap">
                      <span>Terkumpul:</span>
                      {t.pengumpulan.terlambat && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 text-[11px] font-semibold">
                          Terlambat
                        </span>
                      )}
                      {t.pengumpulan.tipe === "foto" || t.pengumpulan.fileUrl?.startsWith("data:image/") ? (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewFotoSiswa({
                              url: t.pengumpulan!.fileUrl,
                              nama: t.pengumpulan!.namaFile || "Foto Tugas",
                            })
                          }
                          className="inline-flex items-center gap-2 text-[#59234F] font-medium underline cursor-pointer"
                        >
                          <img
                            src={t.pengumpulan.fileUrl}
                            alt="Hasil tugas"
                            className="w-8 h-8 rounded object-cover border border-[#E8C9DA]"
                          />
                          <span>{t.pengumpulan.namaFile || "Lihat Foto"}</span>
                        </button>
                      ) : t.pengumpulan.tipe === "pdf" || t.pengumpulan.fileUrl?.startsWith("data:application/pdf") ? (
                        <button
                          type="button"
                          onClick={() => bukaLampiranDataUrl(t.pengumpulan!.fileUrl)}
                          className="text-[#59234F] font-medium underline cursor-pointer"
                        >
                          {t.pengumpulan.namaFile || "Lihat PDF"}
                        </button>
                      ) : (
                        <a href={t.pengumpulan.fileUrl} target="_blank" rel="noreferrer" className="text-[#59234F] font-medium underline">
                          Lihat link
                        </a>
                      )}
                    </div>
                  )}

                  <div className="mt-3">
                    <div className="flex gap-1 mb-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setMode({ ...mode, [t._id]: "link" })}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                          (mode[t._id] || "link") === "link" ? "bg-[#59234F] text-white" : "bg-[#FFF7FB] text-[#8B6B82]"
                        }`}
                      >
                        Link
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode({ ...mode, [t._id]: "pdf" })}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                          mode[t._id] === "pdf" ? "bg-[#59234F] text-white" : "bg-[#FFF7FB] text-[#8B6B82]"
                        }`}
                      >
                        Upload PDF
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode({ ...mode, [t._id]: "foto" })}
                        className={`px-3 py-1.5 rounded-md text-xs font-medium transition cursor-pointer ${
                          mode[t._id] === "foto" ? "bg-[#59234F] text-white" : "bg-[#FFF7FB] text-[#8B6B82]"
                        }`}
                      >
                        Foto / Galeri
                      </button>
                    </div>

                    <div className="flex gap-2 flex-wrap items-start">
                      {(mode[t._id] || "link") === "link" ? (
                        <input
                          placeholder="Tempel link tugas (Google Drive, dll)"
                          value={links[t._id] || ""}
                          onChange={(e) => setLinks({ ...links, [t._id]: e.target.value })}
                          className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[#E8C9DA] text-sm focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                        />
                      ) : mode[t._id] === "pdf" ? (
                        <label className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-dashed border-[#E8C9DA] text-sm text-[#8B6B82] cursor-pointer hover:bg-[#FFF7FB] transition">
                          {fileTerpilih[t._id]?.tipe === "pdf"
                            ? fileTerpilih[t._id]?.namaFile
                            : "Pilih file PDF (maks 3MB)"}
                          <input type="file" accept="application/pdf" onChange={(e) => pilihFile(t, e, "pdf")} className="hidden" />
                        </label>
                      ) : (
                        <div className="flex-1 min-w-[220px] space-y-2">
                          <div className="flex gap-2 flex-wrap">
                            <label className="flex-1 min-w-[140px] text-center px-3 py-2 rounded-lg border border-dashed border-[#E8C9DA] text-xs sm:text-sm font-medium text-[#59234F] cursor-pointer hover:bg-[#FFF7FB] transition">
                              Pilih dari Galeri
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => pilihFile(t, e, "foto")}
                                className="hidden"
                              />
                            </label>
                            <label className="flex-1 min-w-[140px] text-center px-3 py-2 rounded-lg border border-[#E8C9DA] bg-[#FFF7FB] text-xs sm:text-sm font-medium text-[#59234F] cursor-pointer hover:bg-[#FCE4F0] transition">
                              Ambil Foto (Kamera)
                              <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                onChange={(e) => pilihFile(t, e, "foto")}
                                className="hidden"
                              />
                            </label>
                          </div>
                          {fileTerpilih[t._id]?.tipe === "foto" && (
                            <div className="flex items-center gap-2.5 p-2 rounded-xl border border-[#F0DCE8] bg-[#FFF9FC]">
                              <img
                                src={fileTerpilih[t._id]!.dataUrl}
                                alt="Pratinjau foto tugas"
                                className="w-12 h-12 rounded-lg object-cover border border-[#E8C9DA] shrink-0"
                              />
                              <span className="text-xs text-[#59234F] font-medium truncate flex-1">
                                {fileTerpilih[t._id]!.namaFile}
                              </span>
                              <button
                                type="button"
                                onClick={() => setFileTerpilih((prev) => ({ ...prev, [t._id]: null }))}
                                className="text-xs text-red-600 font-semibold px-2 py-1 hover:bg-red-50 rounded-lg shrink-0 cursor-pointer"
                              >
                                Hapus
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                      <button onClick={() => kumpul(t)} className="px-4 py-2 rounded-lg bg-[#59234F] text-white text-sm font-medium hover:bg-[#D85A93] hover:text-[#59234F] transition cursor-pointer">
                        {t.pengumpulan ? "Kirim ulang" : "Kumpulkan"}
                      </button>
                    </div>
                  </div>
                  {pesan[t._id] && <p className="text-xs text-[#8B6B82] mt-2">{pesan[t._id]}</p>}
                </div>
              );
            })}
            {previewFotoSiswa && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
                <div className="bg-white rounded-2xl border border-[#F0DCE8] max-w-2xl w-full overflow-hidden shadow-2xl">
                  <div className="px-5 py-3.5 border-b border-[#F0DCE8] flex items-center justify-between gap-3">
                    <p className="text-sm font-bold text-[#59234F] truncate">{previewFotoSiswa.nama}</p>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => bukaLampiranDataUrl(previewFotoSiswa.url)}
                        className="px-3 py-1 rounded-lg bg-[#FCE4F0] text-[#70295F] text-xs font-semibold hover:bg-[#FAD0E4] cursor-pointer"
                      >
                        Tab Baru
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFotoSiswa(null)}
                        className="px-3 py-1 rounded-lg border border-[#E8C9DA] text-xs font-semibold text-[#59234F] hover:bg-[#FFF7FB] cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                  </div>
                  <div className="p-4 bg-[#140C13] flex items-center justify-center max-h-[75vh] overflow-auto">
                    <img src={previewFotoSiswa.url} alt={previewFotoSiswa.nama} className="max-w-full max-h-[68vh] object-contain rounded-lg" />
                  </div>
                </div>
              </div>
            )}
          </Box>
        )}

        {nav === "kuis" && (
          <Box title="Kuis & Ujian Online">
            {kuisNotif && (
              <div className="mx-6 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-900 flex items-center justify-between gap-3">
                <span className="font-semibold">{kuisNotif}</span>
                <button
                  type="button"
                  onClick={() => setKuisNotif("")}
                  className="text-xs font-bold underline shrink-0"
                >
                  Tutup
                </button>
              </div>
            )}
            {loading ? (
              <Kosong text="Memuat..." />
            ) : kuisList.length === 0 ? (
              <Kosong text="Belum ada kuis untuk kelasmu." />
            ) : (
              kuisList.map((k) => {
                const lewatDeadline =
                  !k.sudahDikerjakan &&
                  !k.sedangBerjalan &&
                  !!k.deadline &&
                  new Date(k.deadline).getTime() < Date.now();

                return (
                  <div key={k._id} className="px-6 py-4 border-b border-[#F9EAF2] last:border-0 flex items-center justify-between gap-4 flex-wrap">
                    <div>
                      <p className="font-semibold text-[#59234F]">{k.judul}</p>
                      <p className="text-xs text-[#B596AA] mt-0.5">
                        {k.mataPelajaran} &middot; {k.jumlahSoal || k.soal?.length || 0} soal &middot; {k.durasiMenit} menit
                        {k.deadline ? ` · Deadline ${fmtJam(k.deadline)}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {k.sudahDikerjakan ? (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-3 py-1.5 rounded-full bg-gray-100 text-gray-600 text-xs font-semibold">
                            Sudah dikerjakan
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterJenisNilai("kuis");
                              setNav("nilai");
                            }}
                            className="px-3 py-1.5 rounded-lg border border-[#E8C9DA] text-[#59234F] text-xs font-semibold hover:bg-[#FFF7FB] transition cursor-pointer"
                          >
                            Lihat Nilai
                          </button>
                        </div>
                      ) : lewatDeadline ? (
                        <span className="px-3 py-1.5 rounded-full bg-red-50 text-red-600 text-xs font-semibold">
                          Lewat deadline
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => router.push(`/ujian/${k._id}`)}
                          className="px-4 py-2 rounded-lg bg-[#59234F] text-white text-sm font-medium hover:bg-[#D85A93] hover:text-[#59234F] transition cursor-pointer"
                        >
                          {k.sedangBerjalan ? "Lanjutkan" : "Kerjakan"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </Box>
        )}

        {nav === "nilai" && (
          <div className="space-y-5">
            {!loading && nilaiItems.length > 0 && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="rounded-2xl border border-[#F0DCE8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-[#8B6B82]">Rata-rata Keseluruhan</p>
                    <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#59234F]">
                      {ringkasanNilai.rataRata ?? "-"}
                    </p>
                    <p className="mt-1 text-[11px] text-[#B596AA]">
                      Gabungan tugas, kuis/ujian &amp; penilaian manual
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[#F0DCE8] bg-white p-4 shadow-sm">
                    <p className="text-xs font-semibold text-[#8B6B82]">Total Nilai Tercatat</p>
                    <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-[#70295F]">
                      {ringkasanNilai.totalItem}
                    </p>
                    <p className="mt-1 text-[11px] text-[#B596AA]">
                      Tertinggi: {ringkasanNilai.tertinggi ?? "-"} · Terendah: {ringkasanNilai.terendah ?? "-"}
                    </p>
                  </div>
                  <div className="rounded-2xl border border-green-200 bg-green-50/60 p-4 shadow-sm">
                    <p className="text-xs font-semibold text-green-800">Tuntas (&ge; KKM)</p>
                    <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-green-700">
                      {ringkasanNilai.tuntas}
                    </p>
                    <p className="mt-1 text-[11px] text-green-700/80">Memenuhi standar KKM mapel</p>
                  </div>
                  <div className="rounded-2xl border border-red-200 bg-red-50/60 p-4 shadow-sm">
                    <p className="text-xs font-semibold text-red-800">Perlu Perbaikan (&lt; KKM)</p>
                    <p className="mt-1 text-2xl sm:text-3xl font-extrabold text-red-700">
                      {ringkasanNilai.remed}
                    </p>
                    <p className="mt-1 text-[11px] text-red-700/80">Di bawah batas KKM mapel</p>
                  </div>
                </div>

                {ringkasanMapel.length > 0 && (
                  <Box title="Ringkasan per Mata Pelajaran">
                    <div className="p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {ringkasanMapel.map((rm) => {
                        const aktif = filterMapelNilai === rm.mataPelajaran;
                        return (
                          <button
                            key={rm.mataPelajaran}
                            type="button"
                            onClick={() =>
                              setFilterMapelNilai(aktif ? "" : rm.mataPelajaran)
                            }
                            className={`text-left rounded-xl border p-3.5 transition cursor-pointer ${
                              aktif
                                ? "border-[#70295F] bg-[#FCE4F0]/50 shadow-sm"
                                : "border-[#F0DCE8] bg-[#FFF9FC] hover:bg-[#FFF0F6]"
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-bold text-sm text-[#59234F]">{rm.mataPelajaran}</p>
                              <span className="shrink-0 rounded-full bg-white border border-[#E8C9DA] px-2 py-0.5 text-[11px] font-semibold text-[#70295F]">
                                KKM {rm.kkm}
                              </span>
                            </div>
                            <div className="mt-2 flex items-baseline justify-between gap-2">
                              <p className="text-xl font-extrabold text-[#59234F]">
                                {rm.rataRata !== null ? rm.rataRata : "-"}
                                <span className="ml-1 text-[11px] font-medium text-[#8B6B82]">rata-rata</span>
                              </p>
                              <p className="text-[11px] text-[#8B6B82]">
                                {rm.jumlahNilai} nilai ·{" "}
                                <span className="text-green-700 font-semibold">{rm.tuntas} tuntas</span>
                                {rm.remed > 0 && (
                                  <>
                                    {" "}
                                    · <span className="text-red-600 font-semibold">{rm.remed} remed</span>
                                  </>
                                )}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </Box>
                )}
              </>
            )}

            <Box title="Rincian Nilai (Tugas, Kuis &amp; Ujian)">
              {!loading && nilaiItems.length > 0 && (
                <div className="px-4 sm:px-6 py-4 border-b border-[#F0DCE8] bg-[#FFF9FC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-center">
                  <input
                    type="text"
                    value={cariNilai}
                    onChange={(e) => setCariNilai(e.target.value)}
                    placeholder="Cari judul tugas, ujian, atau mapel..."
                    className="w-full px-3 py-2 rounded-xl border border-[#E8C9DA] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                  />
                  <select
                    value={filterMapelNilai}
                    onChange={(e) => setFilterMapelNilai(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8C9DA] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                  >
                    <option value="">Semua Mata Pelajaran</option>
                    {daftarMapelNilai.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterJenisNilai}
                    onChange={(e) => setFilterJenisNilai(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#E8C9DA] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                  >
                    <option value="">Semua Jenis Penilaian</option>
                    <option value="tugas">Tugas</option>
                    <option value="kuis">Kuis / Ujian CBT</option>
                    <option value="ujian_online">Ujian Online</option>
                    <option value="penilaian_manual">Penilaian Manual</option>
                  </select>
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#59234F] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={hanyaRemedNilai}
                        onChange={(e) => setHanyaRemedNilai(e.target.checked)}
                        className="h-4 w-4 rounded accent-[#D94383]"
                      />
                      Hanya di bawah KKM
                    </label>
                    {(filterMapelNilai || filterJenisNilai || cariNilai || hanyaRemedNilai) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterMapelNilai("");
                          setFilterJenisNilai("");
                          setCariNilai("");
                          setHanyaRemedNilai(false);
                        }}
                        className="text-xs font-semibold text-[#D94383] hover:underline shrink-0 cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
              )}

              {loading ? (
                <Kosong text="Memuat..." />
              ) : nilaiItems.length === 0 ? (
                <Kosong text="Belum ada nilai dari tugas, kuis/ujian, maupun penilaian manual." />
              ) : nilaiTersaring.length === 0 ? (
                <Kosong text="Tidak ada nilai yang sesuai dengan filter." />
              ) : (
                <div className="w-full overflow-x-auto">
                  <table className="w-full text-sm min-w-[720px]">
                    <thead>
                      <tr className="text-left text-[#8B6B82] text-xs font-bold uppercase tracking-wider bg-[#FFF7FB] border-b border-[#F0DCE8]">
                        <th className="px-5 py-3">Penilaian</th>
                        <th className="px-4 py-3">Mata Pelajaran</th>
                        <th className="px-4 py-3">Jenis</th>
                        <th className="px-4 py-3">Tanggal</th>
                        <th className="px-4 py-3 text-right">KKM</th>
                        <th className="px-4 py-3 text-right">Nilai</th>
                        <th className="px-5 py-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {nilaiTersaring.map((item) => {
                        const badgeCls =
                          item.jenis === "tugas"
                            ? "bg-sky-50 text-sky-700 border-sky-200"
                            : item.jenis === "kuis"
                              ? "bg-purple-50 text-purple-700 border-purple-200"
                              : item.jenis === "ujian_online"
                                ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                                : "bg-[#FCE4F0] text-[#70295F] border-[#F1CFE0]";
                        return (
                          <tr
                            key={item.id}
                            className={`border-b border-[#F9EAF2] last:border-0 transition ${
                              item.isRemed ? "bg-red-50/40 hover:bg-red-50/70" : "hover:bg-[#FFF9FC]"
                            }`}
                          >
                            <td className="px-5 py-3.5">
                              <p className="font-semibold text-[#59234F]">{item.judul}</p>
                              {item.catatan && (
                                <p className="text-xs text-[#8B6B82] mt-0.5">
                                  Catatan guru: <span className="font-medium text-[#59234F]">{item.catatan}</span>
                                </p>
                              )}
                            </td>
                            <td className="px-4 py-3.5">
                              <p className="font-medium text-[#59234F]">{item.mataPelajaran}</p>
                              <p className="text-xs text-[#B596AA]">{item.guruNama}</p>
                            </td>
                            <td className="px-4 py-3.5">
                              <span className={`inline-block px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${badgeCls}`}>
                                {item.jenisLabel}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-xs text-[#8B6B82]">{fmt(item.tanggal)}</td>
                            <td className="px-4 py-3.5 text-right text-xs font-semibold text-[#8B6B82]">
                              {item.kkm}
                            </td>
                            <td
                              className={`px-4 py-3.5 text-right text-base font-extrabold ${
                                item.nilaiDisembunyikan
                                  ? "text-xs font-semibold text-amber-700"
                                  : item.isRemed
                                    ? "text-red-600"
                                    : "text-[#59234F]"
                              }`}
                            >
                              {item.nilaiDisembunyikan ? "Menunggu guru" : item.nilai}
                            </td>
                            <td className="px-5 py-3.5 text-center">
                              {item.nilaiDisembunyikan ? (
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-xs font-semibold">
                                  Belum dirilis
                                </span>
                              ) : item.isRemed ? (
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 border border-red-200 text-xs font-bold">
                                  Remed
                                </span>
                              ) : (
                                <span className="inline-block px-2.5 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200 text-xs font-bold">
                                  Tuntas
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Box>
          </div>
        )}

        {nav === "pengumuman" && (
          <Box title="Pengumuman">
            {pengumuman.length === 0 ? <Kosong text="Belum ada pengumuman." /> : <Pengumuman list={pengumuman} />}
          </Box>
        )}

        {nav === "profil" && (
          <Box title="Profil Saya">
            <div className="px-6 py-6">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-20 h-20 rounded-full bg-[#59234F] text-[#D85A93] text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0">
                  {profilForm.foto ? <img src={profilForm.foto} alt="" className="w-full h-full object-cover" /> : user.nama?.[0]?.toUpperCase()}
                </div>
                <div>
                  <label className="inline-block px-3 py-1.5 rounded-lg border border-[#E8C9DA] text-xs font-medium text-[#59234F] cursor-pointer hover:bg-[#FFF7FB] transition">
                    Ganti Foto
                    <input type="file" accept="image/*" onChange={pilihFoto} className="hidden" />
                  </label>
                  <p className="text-[11px] text-[#B596AA] mt-1">JPG/PNG, maks 2MB</p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">Nama</label>
                  <p className="text-sm text-[#59234F] font-medium mt-1">{user.nama}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">NISN (Login)</label>
                  <p className="text-sm text-[#59234F] font-medium mt-1">{user.nisn || user.username || "-"}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">NIS</label>
                  <p className="text-sm text-[#59234F] font-medium mt-1">{user.nis || "-"}</p>
                </div>
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">Kelas</label>
                  <p className="text-sm text-[#59234F] font-medium mt-1">{user.kelas || "-"}</p>
                </div>
              </div>

              <p className="text-xs text-[#B596AA] mb-4">
                Data di atas cuma bisa diubah oleh Admin. Kamu bisa ubah data di bawah ini sendiri:
              </p>

              <div className="space-y-4 max-w-md">
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">No. Telepon</label>
                  <input
                    value={profilForm.noTelepon}
                    onChange={(e) => setProfilForm({ ...profilForm, noTelepon: e.target.value })}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-[#E8C9DA] text-sm focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#8B6B82]">Alamat</label>
                  <textarea
                    value={profilForm.alamat}
                    onChange={(e) => setProfilForm({ ...profilForm, alamat: e.target.value })}
                    rows={3}
                    className="w-full mt-1 px-3 py-2 rounded-lg border border-[#E8C9DA] text-sm focus:outline-none focus:ring-2 focus:ring-[#D85A93]"
                  />
                </div>
                <button
                  onClick={simpanProfil}
                  disabled={savingProfil}
                  className="px-4 py-2 rounded-lg bg-[#59234F] text-white text-sm font-medium hover:bg-[#D85A93] hover:text-[#59234F] transition disabled:opacity-50"
                >
                  {savingProfil ? "Menyimpan..." : "Simpan Perubahan"}
                </button>
                {profilPesan && <p className="text-xs font-semibold text-[#8B6B82]">{profilPesan}</p>}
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
