"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import type { UserItem } from "@/types/lms";

type Layar = "memuat" | "ditolak" | "petunjuk" | "ujian" | "selesai";

interface InfoKuis {
  _id: string;
  judul: string;
  deskripsi?: string;
  mataPelajaran: string;
  kelas: string;
  durasiMenit: number;
  deadline?: string | null;
  jumlahSoal: number;
  guru?: { _id?: string; nama?: string } | string;
  sudahDikerjakan?: boolean;
  sedangBerjalan?: boolean;
}

interface SoalUjian {
  pertanyaan: string;
  pilihan: string[];
}

interface BackupUjian {
  jawaban: number[];
  ragu: number[];
  pelanggaran: number;
  berakhir: string;
  dirty: boolean;
}

function fmtMmSs(totalDetik: number | null): string {
  if (totalDetik == null) return "--:--";
  const clamped = Math.max(0, totalDetik);
  const menit = Math.floor(clamped / 60);
  const detik = clamped % 60;
  return `${String(menit).padStart(2, "0")}:${String(detik).padStart(2, "0")}`;
}

function fmtDeadline(d: string | null | undefined): string {
  if (!d) return "-";
  return new Date(d).toLocaleString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getBackupKey(kuisId: string, siswaId: string): string {
  return `lms_ujian_backup_${kuisId}_${siswaId}`;
}

function bacaBackup(kuisId: string, siswaId: string): BackupUjian | null {
  try {
    const raw = localStorage.getItem(getBackupKey(kuisId, siswaId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.jawaban) || !Array.isArray(parsed.ragu)) return null;
    return parsed as BackupUjian;
  } catch {
    return null;
  }
}

function tulisBackup(kuisId: string, siswaId: string, data: BackupUjian): void {
  try {
    localStorage.setItem(getBackupKey(kuisId, siswaId), JSON.stringify(data));
  } catch {
    // Abaikan jika penyimpanan browser penuh / diblokir
  }
}

function hapusBackup(kuisId: string, siswaId: string): void {
  try {
    localStorage.removeItem(getBackupKey(kuisId, siswaId));
  } catch {
    // Abaikan
  }
}

export default function HalamanUjianCBT() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const kuisId = typeof params?.id === "string" ? params.id : "";

  const [user, setUser] = useState<UserItem | null>(null);
  const [layar, setLayar] = useState<Layar>("memuat");
  const [pesanError, setPesanError] = useState("");
  const [infoKuis, setInfoKuis] = useState<InfoKuis | null>(null);

  // State sesi ujian aktif (Layar 2)
  const [soal, setSoal] = useState<SoalUjian[]>([]);
  const [jawaban, setJawaban] = useState<number[]>([]);
  const [ragu, setRagu] = useState<number[]>([]);
  const [pelanggaran, setPelanggaran] = useState<number>(0);
  const [soalAktif, setSoalAktif] = useState<number>(0);
  const [berakhirIso, setBerakhirIso] = useState<string>("");
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [sisaDetik, setSisaDetik] = useState<number | null>(null);

  // State UI ujian
  const [mulaiLoading, setMulaiLoading] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [konfirmasiOpen, setKonfirmasiOpen] = useState(false);
  const [mengumpulkan, setMengumpulkan] = useState(false);
  const [selesaiOtomatis, setSelesaiOtomatis] = useState(false);
  const [statusSimpan, setStatusSimpan] = useState<"siap" | "menyimpan" | "tersimpan" | "offline">("siap");
  const [peringatanPelanggaran, setPeringatanPelanggaran] = useState<string>("");
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Refs agar callback timer, interval, dan listener selalu membaca state terbaru
  const jawabanRef = useRef<number[]>([]);
  const raguRef = useRef<number[]>([]);
  const pelanggaranRef = useRef<number>(0);
  const berakhirRef = useRef<string>("");
  const userRef = useRef<UserItem | null>(null);
  const layarRef = useRef<Layar>("memuat");
  const dirtyRef = useRef<boolean>(false);
  const mengumpulkanRef = useRef<boolean>(false);
  const gagalPermanenRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pernahFullscreenRef = useRef<boolean>(false);
  const lastViolationAtRef = useRef<number>(0);

  useEffect(() => {
    jawabanRef.current = jawaban;
  }, [jawaban]);

  useEffect(() => {
    raguRef.current = ragu;
  }, [ragu]);

  useEffect(() => {
    pelanggaranRef.current = pelanggaran;
  }, [pelanggaran]);

  useEffect(() => {
    berakhirRef.current = berakhirIso;
  }, [berakhirIso]);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    layarRef.current = layar;
  }, [layar]);

  const masukFullscreen = useCallback(async () => {
    try {
      const el = document.documentElement;
      if (el.requestFullscreen && !document.fullscreenElement) {
        await el.requestFullscreen();
        pernahFullscreenRef.current = true;
        setIsFullscreen(true);
      }
    } catch {
      // Browser/perangkat (misal iOS Safari) bisa menolak fullscreen; tetap lanjutkan ujian
    }
  }, []);

  const keluarFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Abaikan
    }
  }, []);

  const kumpulkanUjian = useCallback(
    async (otomatis: boolean) => {
      const currentUser = userRef.current;
      if (!currentUser || !kuisId || mengumpulkanRef.current || layarRef.current === "selesai") return;

      mengumpulkanRef.current = true;
      setMengumpulkan(true);
      setKonfirmasiOpen(false);
      setDrawerOpen(false);

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }

      try {
        const res = await fetch(`/api/kuis/${kuisId}/kumpul`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            siswaId: currentUser._id,
            jawaban: jawabanRef.current,
            pelanggaran: pelanggaranRef.current,
            otomatis,
          }),
        });
        const r = await res.json();

        if (res.ok && r.success) {
          hapusBackup(kuisId, currentUser._id);
          setSelesaiOtomatis(otomatis);
          setLayar("selesai");
          keluarFullscreen();
          return;
        }

        if (r.sudahDikerjakan || res.status === 409) {
          hapusBackup(kuisId, currentUser._id);
          setSelesaiOtomatis(otomatis);
          setLayar("selesai");
          keluarFullscreen();
          return;
        }

        if (res.status >= 400 && res.status < 500) {
          gagalPermanenRef.current = true;
        }
        setPesanError(r.message || "Gagal mengumpulkan jawaban. Silakan coba lagi.");
      } catch {
        setPesanError("Koneksi bermasalah saat mengumpulkan jawaban. Periksa internet lalu coba lagi.");
      } finally {
        mengumpulkanRef.current = false;
        setMengumpulkan(false);
      }
    },
    [keluarFullscreen, kuisId]
  );

  const simpanKeServer = useCallback(
    async (opts?: { keepalive?: boolean }) => {
      const currentUser = userRef.current;
      if (!currentUser || !kuisId || layarRef.current !== "ujian" || mengumpulkanRef.current) return;

      setStatusSimpan("menyimpan");
      try {
        const res = await fetch(`/api/kuis/${kuisId}/simpan`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          keepalive: opts?.keepalive,
          body: JSON.stringify({
            siswaId: currentUser._id,
            jawaban: jawabanRef.current,
            ragu: raguRef.current,
            pelanggaran: pelanggaranRef.current,
          }),
        });
        const r = await res.json().catch(() => ({}));

        if (res.ok && r.success) {
          dirtyRef.current = false;
          setStatusSimpan("tersimpan");
          tulisBackup(kuisId, currentUser._id, {
            jawaban: jawabanRef.current,
            ragu: raguRef.current,
            pelanggaran: pelanggaranRef.current,
            berakhir: berakhirRef.current,
            dirty: false,
          });
          return;
        }

        if (r?.waktuHabis) {
          kumpulkanUjian(true);
          return;
        }

        if (r?.sudahDikerjakan || res.status === 409) {
          hapusBackup(kuisId, currentUser._id);
          setLayar("selesai");
          keluarFullscreen();
          return;
        }

        setStatusSimpan("offline");
      } catch {
        setStatusSimpan("offline");
      }
    },
    [keluarFullscreen, kuisId, kumpulkanUjian]
  );

  const jadwalkanSimpan = useCallback(() => {
    dirtyRef.current = true;
    const currentUser = userRef.current;
    if (currentUser && kuisId) {
      tulisBackup(kuisId, currentUser._id, {
        jawaban: jawabanRef.current,
        ragu: raguRef.current,
        pelanggaran: pelanggaranRef.current,
        berakhir: berakhirRef.current,
        dirty: true,
      });
    }
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      simpanKeServer();
    }, 800);
  }, [kuisId, simpanKeServer]);

  const mulaiSesiUjian = useCallback(
    async (currentUser: UserItem, mintaFullscreen: boolean) => {
      if (!kuisId) return;
      setMulaiLoading(true);
      setPesanError("");

      if (mintaFullscreen) {
        await masukFullscreen();
      }

      try {
        const res = await fetch(`/api/kuis/${kuisId}/mulai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ siswaId: currentUser._id }),
        });
        const r = await res.json();

        if (res.status === 409 || r?.data?.sudahDikerjakan || r?.sudahDikerjakan) {
          hapusBackup(kuisId, currentUser._id);
          router.replace("/siswa?tab=kuis&pesan=sudah-dikerjakan");
          return;
        }

        if (!res.ok || !r.success) {
          setPesanError(r.message || "Gagal memulai ujian.");
          setLayar("ditolak");
          return;
        }

        const d = r.data;
        const soalServer: SoalUjian[] = Array.isArray(d.soal) ? d.soal : [];
        let jawabanAwal: number[] = Array.isArray(d.jawaban)
          ? d.jawaban
          : Array(soalServer.length).fill(-1);
        let raguAwal: number[] = Array.isArray(d.ragu) ? d.ragu : [];
        let pelanggaranAwal: number = typeof d.pelanggaran === "number" ? d.pelanggaran : 0;

        // Pulihkan dari cadangan localStorage jika server belum sempat menerima perubahan terakhir saat refresh
        const backup = bacaBackup(kuisId, currentUser._id);
        let perluSinkronBackup = false;
        if (
          backup &&
          backup.berakhir === d.berakhir &&
          backup.jawaban.length === soalServer.length
        ) {
          const serverSemuaKosong = jawabanAwal.every((x) => x === -1);
          const backupAdaIsi = backup.jawaban.some((x) => x !== -1) || backup.ragu.length > 0;
          if (backup.dirty || (serverSemuaKosong && backupAdaIsi)) {
            jawabanAwal = backup.jawaban;
            raguAwal = backup.ragu;
            pelanggaranAwal = Math.max(pelanggaranAwal, backup.pelanggaran || 0);
            perluSinkronBackup = true;
          }
        }

        const offset = new Date(d.waktuServer).getTime() - Date.now();
        setInfoKuis({
          _id: d._id,
          judul: d.judul,
          deskripsi: d.deskripsi,
          mataPelajaran: d.mataPelajaran,
          kelas: d.kelas,
          durasiMenit: d.durasiMenit,
          deadline: d.deadline || null,
          jumlahSoal: soalServer.length,
          guru: d.guru,
        });
        setSoal(soalServer);
        setJawaban(jawabanAwal);
        setRagu(raguAwal);
        setPelanggaran(pelanggaranAwal);
        setBerakhirIso(d.berakhir);
        setServerOffsetMs(offset);
        setSoalAktif(0);

        jawabanRef.current = jawabanAwal;
        raguRef.current = raguAwal;
        pelanggaranRef.current = pelanggaranAwal;
        berakhirRef.current = d.berakhir;

        tulisBackup(kuisId, currentUser._id, {
          jawaban: jawabanAwal,
          ragu: raguAwal,
          pelanggaran: pelanggaranAwal,
          berakhir: d.berakhir,
          dirty: perluSinkronBackup,
        });

        setLayar("ujian");

        if (perluSinkronBackup) {
          setTimeout(() => {
            simpanKeServer();
          }, 200);
        }
      } catch {
        setPesanError("Terjadi kesalahan koneksi saat memuat soal ujian.");
        setLayar("ditolak");
      } finally {
        setMulaiLoading(false);
      }
    },
    [kuisId, masukFullscreen, router, simpanKeServer]
  );

  // Inisialisasi akses & muat info kuis
  useEffect(() => {
    if (!kuisId) return;
    let aktif = true;

    async function init() {
      let parsedUser: UserItem | null = null;
      try {
        const raw = localStorage.getItem("lms_user");
        if (raw) parsedUser = JSON.parse(raw);
      } catch {
        parsedUser = null;
      }

      if (!parsedUser || !parsedUser._id || parsedUser.role !== "siswa") {
        router.replace("/login");
        return;
      }

      if (!aktif) return;
      setUser(parsedUser);
      userRef.current = parsedUser;

      try {
        const res = await fetch(`/api/kuis/${kuisId}?siswa=${encodeURIComponent(parsedUser._id)}`);
        const r = await res.json();

        if (!aktif) return;

        if (!res.ok || !r.success) {
          setPesanError(r.message || "Kuis tidak dapat diakses.");
          setLayar("ditolak");
          return;
        }

        const d: InfoKuis = r.data;
        if (d.sudahDikerjakan) {
          hapusBackup(kuisId, parsedUser._id);
          router.replace("/siswa?tab=kuis&pesan=sudah-dikerjakan");
          return;
        }

        setInfoKuis(d);

        // Jika sesi ujian sudah berjalan (misal karena refresh halaman), langsung lanjutkan Layar 2
        if (d.sedangBerjalan) {
          await mulaiSesiUjian(parsedUser, false);
        } else {
          setLayar("petunjuk");
        }
      } catch {
        if (!aktif) return;
        setPesanError("Gagal terhubung ke server. Periksa koneksi internet Anda.");
        setLayar("ditolak");
      }
    }

    init();
    return () => {
      aktif = false;
    };
  }, [kuisId, mulaiSesiUjian, router]);

  // Timer hitung mundur berdasarkan waktu server (bukan jam lokal perangkat siswa)
  useEffect(() => {
    if (layar !== "ujian" || !berakhirIso) return;
    const berakhirMs = new Date(berakhirIso).getTime();

    const tick = () => {
      const perkiraanWaktuServer = Date.now() + serverOffsetMs;
      const sisa = Math.max(0, Math.ceil((berakhirMs - perkiraanWaktuServer) / 1000));
      setSisaDetik(sisa);
      if (sisa <= 0 && !mengumpulkanRef.current && !gagalPermanenRef.current) {
        kumpulkanUjian(true);
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [berakhirIso, kumpulkanUjian, layar, serverOffsetMs]);

  // Auto-save berkala setiap 15 detik selama ujian berlangsung
  useEffect(() => {
    if (layar !== "ujian") return;
    const interval = setInterval(() => {
      simpanKeServer();
    }, 15000);

    return () => {
      clearInterval(interval);
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [layar, simpanKeServer]);

  // Pengamanan ringan di sisi klien (BUKAN jaminan keamanan penuh; hanya pencegah & pencatat dasar)
  useEffect(() => {
    if (layar !== "ujian") return;

    const catatPelanggaran = (alasan: string) => {
      const now = Date.now();
      // Cegah penghitungan ganda bila perpindahan tab dan keluar fullscreen terjadi bersamaan
      if (now - lastViolationAtRef.current < 500) return;
      lastViolationAtRef.current = now;

      const nextCount = pelanggaranRef.current + 1;
      pelanggaranRef.current = nextCount;
      setPelanggaran(nextCount);

      setPeringatanPelanggaran(
        `Peringatan: ${alasan} Pelanggaran tercatat (${nextCount}x). Tetap fokus di halaman ujian.`
      );
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(() => {
        setPeringatanPelanggaran("");
      }, 6000);

      const currentUser = userRef.current;
      if (currentUser && kuisId) {
        tulisBackup(kuisId, currentUser._id, {
          jawaban: jawabanRef.current,
          ragu: raguRef.current,
          pelanggaran: nextCount,
          berakhir: berakhirRef.current,
          dirty: true,
        });
      }
      simpanKeServer({ keepalive: true });
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        catatPelanggaran("Anda terdeteksi berpindah tab atau meninggalkan jendela ujian.");
      }
    };

    const handleFullscreenChange = () => {
      const aktifFs = !!document.fullscreenElement;
      setIsFullscreen(aktifFs);
      if (aktifFs) {
        pernahFullscreenRef.current = true;
      } else if (pernahFullscreenRef.current) {
        catatPelanggaran("Anda keluar dari mode layar penuh.");
      }
    };

    setIsFullscreen(!!document.fullscreenElement);
    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    document.addEventListener("fullscreenchange", handleFullscreenChange);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [kuisId, layar, simpanKeServer]);

  function pilihJawaban(opsiIdx: number) {
    if (layar !== "ujian" || mengumpulkan) return;
    const next = [...jawabanRef.current];
    next[soalAktif] = opsiIdx;
    jawabanRef.current = next;
    setJawaban(next);
    jadwalkanSimpan();
  }

  function toggleRagu() {
    if (layar !== "ujian" || mengumpulkan) return;
    const current = raguRef.current;
    const next = current.includes(soalAktif)
      ? current.filter((x) => x !== soalAktif)
      : [...current, soalAktif];
    raguRef.current = next;
    setRagu(next);
    jadwalkanSimpan();
  }

  function lompatKeSoal(idx: number) {
    if (idx < 0 || idx >= soal.length) return;
    setSoalAktif(idx);
    setDrawerOpen(false);
  }

  const totalSoal = soal.length;
  const jumlahTerjawab = jawaban.filter((j) => j >= 0).length;
  const jumlahBelumDijawab = Math.max(0, totalSoal - jumlahTerjawab);
  const jumlahRagu = ragu.length;
  const soalSaatIni = soal[soalAktif];
  const raguSaatIni = ragu.includes(soalAktif);
  const waktuKritis = sisaDetik != null && sisaDetik < 300; // Di bawah 5 menit

  // ==== LAYAR MEMUAT ====
  if (layar === "memuat") {
    return (
      <div className="min-h-dvh bg-[#FFF7FB] text-[#59234F] flex flex-col items-center justify-center p-6">
        <div className="w-12 h-12 rounded-full border-4 border-[#F0DCE8] border-t-[#70295F] animate-spin mb-4" />
        <p className="text-base font-semibold">Mempersiapkan ruang ujian...</p>
      </div>
    );
  }

  // ==== LAYAR DITOLAK / ERROR ====
  if (layar === "ditolak") {
    return (
      <div className="min-h-dvh bg-[#FFF7FB] text-[#59234F] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl border border-[#F0DCE8] shadow-lg p-6 sm:p-8 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-red-50 text-red-600 flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-7 h-7">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5M12 16h.01" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-[#59234F]">Ujian Tidak Dapat Dibuka</h1>
          <p className="mt-2 text-sm text-[#81506F] leading-relaxed">{pesanError}</p>
          <button
            type="button"
            onClick={() => router.push("/siswa?tab=kuis")}
            className="mt-6 w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#70295F] text-white text-sm font-semibold hover:bg-[#5E2250] transition cursor-pointer"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ==== LAYAR 1: PETUNJUK UJIAN ====
  if (layar === "petunjuk" && infoKuis && user) {
    return (
      <div className="min-h-dvh bg-[#FFF7FB] text-[#59234F] flex flex-col">
        <header className="border-b border-[#F0DCE8] bg-white px-4 py-3 sm:px-8">
          <div className="max-w-3xl mx-auto flex items-center gap-3">
            <div className="w-9 h-9 rounded-full border border-[#F0DCE8] bg-white flex items-center justify-center overflow-hidden shrink-0">
              <img src="/logo.png" alt="Logo SMK Citra Negara" className="w-full h-full object-contain p-0.5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#59234F]">SMK Citra Negara</p>
              <p className="text-[11px] text-[#81506F]">Mode Ujian Layar Penuh (CBT)</p>
            </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#F0DCE8] shadow-sm overflow-hidden">
            <div className="px-5 py-5 sm:px-8 sm:py-6 border-b border-[#F0DCE8] bg-gradient-to-r from-[#FCE5F0] via-[#F8D8E8] to-[#F1D5E5]">
              <span className="inline-block px-3 py-1 rounded-full bg-[#70295F] text-white text-[11px] font-bold tracking-wider">
                PETUNJUK UJIAN
              </span>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#572047] mt-3">{infoKuis.judul}</h1>
              <p className="text-sm font-medium text-[#70295F] mt-1">{infoKuis.mataPelajaran}</p>
            </div>

            <div className="p-5 sm:p-8 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8]">
                  <p className="text-[11px] font-semibold text-[#81506F]">Nama Siswa</p>
                  <p className="text-sm font-bold text-[#59234F] mt-1 truncate">{user.nama}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8]">
                  <p className="text-[11px] font-semibold text-[#81506F]">Kelas</p>
                  <p className="text-sm font-bold text-[#59234F] mt-1">{user.kelas || "-"}</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8]">
                  <p className="text-[11px] font-semibold text-[#81506F]">Jumlah Soal</p>
                  <p className="text-sm font-bold text-[#59234F] mt-1">{infoKuis.jumlahSoal} Soal</p>
                </div>
                <div className="p-3.5 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8]">
                  <p className="text-[11px] font-semibold text-[#81506F]">Durasi</p>
                  <p className="text-sm font-bold text-[#59234F] mt-1">{infoKuis.durasiMenit} Menit</p>
                </div>
              </div>

              {infoKuis.deadline && (
                <div className="p-3.5 rounded-xl bg-amber-50/80 border border-amber-200 flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-xs font-semibold text-amber-900">Batas Waktu Pengumpulan (Deadline)</span>
                  <span className="text-xs sm:text-sm font-bold text-amber-950">{fmtDeadline(infoKuis.deadline)}</span>
                </div>
              )}

              {infoKuis.deskripsi && (
                <div className="p-4 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#81506F] mb-1">Catatan Guru</p>
                  <p className="text-sm text-[#59234F] whitespace-pre-line leading-relaxed">{infoKuis.deskripsi}</p>
                </div>
              )}

              <div className="space-y-2.5">
                <p className="text-sm font-bold text-[#59234F]">Tata Tertib &amp; Aturan Singkat:</p>
                <ul className="space-y-2 text-sm text-[#59234F] leading-relaxed">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-[#D94383] shrink-0" />
                    <span>Waktu ujian mulai berjalan otomatis setelah Anda menekan tombol <strong>Mulai ujian</strong>.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-[#D94383] shrink-0" />
                    <span>Jangan menutup halaman atau keluar dari aplikasi selama ujian berlangsung.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-[#D94383] shrink-0" />
                    <span>Jawaban Anda tersimpan secara otomatis dan akan dikumpulkan otomatis saat waktu habis{infoKuis.deadline ? " atau melewati deadline" : ""}.</span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-1.5 w-2 h-2 rounded-full bg-[#D94383] shrink-0" />
                    <span>Jangan berpindah tab atau keluar dari layar penuh; aktivitas tersebut akan tercatat sebagai pelanggaran.</span>
                  </li>
                </ul>
              </div>

              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-2 border-t border-[#F0DCE8]">
                <button
                  type="button"
                  onClick={() => router.push("/siswa?tab=kuis")}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl border border-[#E8C9DA] text-sm font-semibold text-[#59234F] hover:bg-[#FFF7FB] transition cursor-pointer"
                >
                  Kembali ke dashboard
                </button>
                <button
                  type="button"
                  disabled={mulaiLoading}
                  onClick={() => mulaiSesiUjian(user, true)}
                  className="min-h-[48px] px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-bold shadow-md hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-60 cursor-pointer"
                >
                  {mulaiLoading ? "Memulai Ujian..." : "Mulai ujian"}
                </button>
              </div>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==== LAYAR 3: SELESAI ====
  if (layar === "selesai") {
    return (
      <div className="min-h-dvh bg-[#FFF7FB] text-[#59234F] flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-[#F0DCE8] shadow-sm p-8 sm:p-12 text-center">
          <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-green-50 text-green-600 flex items-center justify-center">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="w-8 h-8">
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-[#59234F]">
            Jawabanmu sudah terkirim.
          </h1>
          <p className="mt-2 text-base text-[#81506F]">
            Nilai akan diberikan oleh gurumu.
          </p>
          {selesaiOtomatis && (
            <p className="mt-3 text-xs text-[#81506F] italic">
              Waktu ujian telah berakhir dan jawabanmu dikumpulkan secara otomatis.
            </p>
          )}
          <button
            type="button"
            onClick={() => router.push("/siswa?tab=kuis")}
            className="mt-8 w-full sm:w-auto min-h-[48px] px-7 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition cursor-pointer"
          >
            Kembali ke Dashboard
          </button>
        </div>
      </div>
    );
  }

  // ==== LAYAR 2: UJIAN CBT ====
  if (!infoKuis || !user || !soalSaatIni) return null;

  const renderPanelNavigasi = () => (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#F0DCE8]">
        <div>
          <h2 className="text-sm font-bold text-[#59234F]">Navigasi Soal</h2>
          <p className="text-xs text-[#81506F] mt-0.5">
            {jumlahTerjawab} dari {totalSoal} terjawab
          </p>
        </div>
        {drawerOpen && (
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="lg:hidden min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E8C9DA] text-xs font-semibold text-[#59234F] hover:bg-[#FFF7FB]"
          >
            Tutup
          </button>
        )}
      </div>

      <div className="py-4 flex-1 overflow-y-auto">
        <div className="grid grid-cols-5 gap-2.5">
          {soal.map((_, idx) => {
            const terjawab = (jawaban[idx] ?? -1) >= 0;
            const isRagu = ragu.includes(idx);
            const sedangDibuka = idx === soalAktif;

            let warnaCls =
              "border-2 border-[#D6C3CF] bg-white text-[#59234F] hover:bg-[#FFF7FB] dark:border-[#4A2D44] dark:text-[#F5EEF3]";
            if (isRagu) {
              warnaCls =
                "border-2 border-amber-500 bg-amber-400 text-amber-950 font-bold hover:bg-amber-300";
            } else if (terjawab) {
              warnaCls =
                "border-2 border-[#1E3A8A] bg-[#1E3A8A] text-white font-bold hover:bg-[#1E40AF]";
            }

            const ringCls = sedangDibuka
              ? "ring-[3px] ring-[#D94383] ring-offset-2 dark:ring-offset-[#1A1119]"
              : "";

            return (
              <button
                key={idx}
                type="button"
                onClick={() => lompatKeSoal(idx)}
                aria-label={`Soal nomor ${idx + 1}`}
                aria-current={sedangDibuka ? "step" : undefined}
                className={`h-11 min-w-[44px] rounded-xl text-sm font-semibold transition flex items-center justify-center cursor-pointer ${warnaCls} ${ringCls}`}
              >
                {idx + 1}
              </button>
            );
          })}
        </div>

        {/* Legenda Status Soal */}
        <div className="mt-5 pt-4 border-t border-[#F0DCE8] grid grid-cols-2 gap-2.5 text-xs text-[#59234F]">
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-[#1E3A8A] border border-[#1E3A8A] shrink-0" />
            <span>Terjawab</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-amber-400 border border-amber-500 shrink-0" />
            <span>Ragu-ragu</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-white border-2 border-[#D6C3CF] dark:border-[#4A2D44] shrink-0" />
            <span>Belum dijawab</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-5 h-5 rounded-md bg-white border-2 border-[#D6C3CF] ring-2 ring-[#D94383] shrink-0" />
            <span>Sedang dibuka</span>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-[#F0DCE8] space-y-2">
        <button
          type="button"
          onClick={() => {
            setDrawerOpen(false);
            setKonfirmasiOpen(true);
          }}
          disabled={mengumpulkan}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-bold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-50 cursor-pointer"
        >
          Kumpulkan jawaban
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-[#FFF7FB] text-[#1E161C] dark:text-[#F5EEF3] flex flex-col">
      {/* Bilah atas tetap terlihat (sticky) */}
      <header className="sticky top-0 z-30 border-b border-[#F0DCE8] bg-white/95 backdrop-blur px-3 py-2.5 sm:px-6">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-2 sm:gap-4">
          {/* Kiri: Sekolah & Judul Ujian */}
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div className="w-9 h-9 rounded-full border border-[#F0DCE8] bg-white flex items-center justify-center overflow-hidden shrink-0">
              <img src="/logo.png" alt="Logo SMK Citra Negara" className="w-full h-full object-contain p-0.5" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#81506F] truncate">
                SMK Citra Negara
              </p>
              <h1 className="text-sm sm:text-base font-extrabold text-[#59234F] truncate">
                {infoKuis.judul}
              </h1>
            </div>
          </div>

          {/* Tengah/Kanan: Timer Hitung Mundur + Identitas Siswa + Tombol Drawer Mobile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div
              className={`px-3 py-1.5 sm:px-4 sm:py-2 rounded-xl border text-sm sm:text-base font-extrabold tabular-nums tracking-wide transition ${
                waktuKritis
                  ? "bg-red-600 text-white border-red-700 animate-pulse"
                  : "bg-[#FCE4F0] text-[#70295F] border-[#F1CFE0] dark:bg-[#2A1426] dark:text-[#F5EEF3] dark:border-[#4A1E40]"
              }`}
              aria-live="polite"
              title="Sisa waktu ujian"
            >
              {fmtMmSs(sisaDetik)}
            </div>

            {!isFullscreen && (
              <button
                type="button"
                onClick={masukFullscreen}
                title="Masuk mode layar penuh"
                className="hidden sm:inline-flex min-h-[38px] items-center px-3 py-1.5 rounded-xl border border-[#E8C9DA] text-xs font-semibold text-[#59234F] hover:bg-[#FFF7FB] transition cursor-pointer"
              >
                Layar Penuh
              </button>
            )}

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden min-h-[40px] px-3 py-1.5 rounded-xl border border-[#E8C9DA] bg-white text-xs font-bold text-[#59234F] hover:bg-[#FFF7FB] transition cursor-pointer"
            >
              Daftar soal
            </button>

            <div className="hidden md:block text-right pl-2 border-l border-[#F0DCE8]">
              <p className="text-xs font-bold text-[#59234F] max-w-[160px] truncate">{user.nama}</p>
              <p className="text-[11px] text-[#81506F]">{user.kelas || "-"}</p>
            </div>
          </div>
        </div>
      </header>

      {/* Identitas ringkas di HP (lebar < md) */}
      <div className="md:hidden bg-white border-b border-[#F0DCE8] px-3 py-1.5 flex items-center justify-between text-[11px] text-[#81506F]">
        <span className="font-semibold text-[#59234F] truncate">
          {user.nama} &middot; {user.kelas || "-"}
        </span>
        <span className="shrink-0 ml-2">
          {statusSimpan === "menyimpan"
            ? "Menyimpan..."
            : statusSimpan === "tersimpan"
            ? "Tersimpan"
            : statusSimpan === "offline"
            ? "Cadangan lokal"
            : ""}
        </span>
      </div>

      {/* Banner peringatan pelanggaran ringan & error */}
      {(peringatanPelanggaran || pesanError) && (
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 pt-3 space-y-2">
          {peringatanPelanggaran && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <span>{peringatanPelanggaran}</span>
              <button
                type="button"
                onClick={() => setPeringatanPelanggaran("")}
                className="text-xs underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}
          {pesanError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-red-800 text-xs sm:text-sm font-semibold flex items-center justify-between gap-3">
              <span>{pesanError}</span>
              <button
                type="button"
                onClick={() => setPesanError("")}
                className="text-xs underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}
        </div>
      )}

      {/* Konten Utama: Area Soal + Panel Navigasi Desktop */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 py-4 sm:px-6 sm:py-6 flex flex-col lg:flex-row gap-6">
        {/* Area Soal */}
        <section className="flex-1 min-w-0 flex flex-col">
          <div className="bg-white rounded-2xl border border-[#F0DCE8] shadow-sm flex-1 flex flex-col overflow-hidden">
            {/* Sub-header nomor soal */}
            <div className="px-4 py-3.5 sm:px-6 border-b border-[#F0DCE8] flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <span className="px-3 py-1 rounded-full bg-[#70295F] text-white text-xs sm:text-sm font-bold">
                  Soal {soalAktif + 1} dari {totalSoal}
                </span>
                {raguSaatIni && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-bold">
                    Ragu-ragu
                  </span>
                )}
              </div>
              <span className="hidden md:inline text-xs text-[#81506F]">
                {statusSimpan === "menyimpan"
                  ? "Menyimpan otomatis..."
                  : statusSimpan === "tersimpan"
                  ? "Tersimpan otomatis"
                  : statusSimpan === "offline"
                  ? "Tersimpan di cadangan perangkat"
                  : infoKuis.mataPelajaran}
              </span>
            </div>

            {/*
              Pengamanan ringan: nonaktifkan klik kanan dan salin teks HANYA di area soal.
              Catatan: Ini bukan jaminan keamanan penuh karena dapat dilewati via DevTools atau ekstensi browser.
            */}
            <div
              onContextMenu={(e) => e.preventDefault()}
              onCopy={(e) => e.preventDefault()}
              onCut={(e) => e.preventDefault()}
              className="p-4 sm:p-6 md:p-8 flex-1 space-y-6 select-none"
            >
              <p className="text-base sm:text-lg font-medium text-[#1E161C] dark:text-[#F5EEF3] leading-relaxed whitespace-pre-line">
                {soalSaatIni.pertanyaan}
              </p>

              <div className="space-y-3" role="radiogroup" aria-label={`Pilihan jawaban soal ${soalAktif + 1}`}>
                {soalSaatIni.pilihan.map((opsi, optIdx) => {
                  const terpilih = jawaban[soalAktif] === optIdx;
                  const huruf = String.fromCharCode(65 + optIdx);

                  return (
                    <button
                      key={optIdx}
                      type="button"
                      role="radio"
                      aria-checked={terpilih}
                      onClick={() => pilihJawaban(optIdx)}
                      className={`w-full min-h-[56px] text-left p-4 rounded-2xl border-2 transition flex items-start sm:items-center gap-3.5 cursor-pointer ${
                        terpilih
                          ? "border-[#1E3A8A] bg-[#EFF6FF] text-[#1E3A8A] dark:border-[#60A5FA] dark:bg-[#1E293B] dark:text-white shadow-xs"
                          : "border-[#EEDCE7] bg-white text-[#1E161C] hover:bg-[#FFF7FB] hover:border-[#D94383]/50 dark:border-[#3A2236] dark:text-[#F5EEF3]"
                      }`}
                    >
                      <span
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-sm font-bold shrink-0 transition ${
                          terpilih
                            ? "bg-[#1E3A8A] text-white dark:bg-[#3B82F6]"
                            : "bg-[#F4E3EC] text-[#59234F] dark:bg-[#2F172B] dark:text-[#F5EEF3]"
                        }`}
                      >
                        {huruf}
                      </span>
                      <span className="text-base leading-snug font-medium flex-1 break-words">
                        {opsi}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Footer Soal: Ragu-ragu + Sebelumnya / Selanjutnya (Selesai) */}
            <div className="px-4 py-4 sm:px-6 border-t border-[#F0DCE8] bg-[#FFF9FC] dark:bg-[#150C14] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2.5 min-h-[44px] px-3 py-1.5 rounded-xl border border-amber-300 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-700 cursor-pointer select-none self-start sm:self-auto">
                <input
                  type="checkbox"
                  checked={raguSaatIni}
                  onChange={toggleRagu}
                  className="w-5 h-5 rounded accent-amber-500 cursor-pointer"
                />
                <span className="text-sm font-bold text-amber-900 dark:text-amber-300">
                  Ragu-ragu
                </span>
              </label>

              <div className="grid grid-cols-2 sm:flex items-center gap-2.5 sm:ml-auto">
                <button
                  type="button"
                  disabled={soalAktif === 0}
                  onClick={() => lompatKeSoal(soalAktif - 1)}
                  className="min-h-[48px] px-5 py-2.5 rounded-xl border border-[#E8C9DA] bg-white text-sm font-semibold text-[#59234F] hover:bg-[#FFF7FB] transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  &larr; Sebelumnya
                </button>

                {soalAktif < totalSoal - 1 ? (
                  <button
                    type="button"
                    onClick={() => lompatKeSoal(soalAktif + 1)}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#70295F] text-white text-sm font-bold hover:bg-[#5E2250] transition cursor-pointer"
                  >
                    Selanjutnya &rarr;
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setKonfirmasiOpen(true)}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-bold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition cursor-pointer"
                  >
                    Selesai
                  </button>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Panel Navigasi Soal Desktop (kanan) */}
        <aside className="hidden lg:block w-[320px] xl:w-[340px] shrink-0">
          <div className="sticky top-[88px] bg-white rounded-2xl border border-[#F0DCE8] shadow-sm p-5 max-h-[calc(100dvh-112px)] flex flex-col">
            {renderPanelNavigasi()}
          </div>
        </aside>
      </main>

      {/* Laci (Drawer) Navigasi Soal di HP / Tablet (< lg) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex justify-end">
          <div
            onClick={() => setDrawerOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
          />
          <div className="relative z-10 w-[86%] max-w-[340px] h-full bg-white shadow-2xl p-5 flex flex-col">
            {renderPanelNavigasi()}
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Sebelum Mengumpulkan */}
      {konfirmasiOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            onClick={() => !mengumpulkan && setKonfirmasiOpen(false)}
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="konfirmasi-judul"
            className="relative z-10 w-full max-w-md bg-white rounded-2xl border border-[#F0DCE8] shadow-2xl p-6 space-y-5"
          >
            <div>
              <h2 id="konfirmasi-judul" className="text-lg font-extrabold text-[#59234F]">
                Kumpulkan Jawaban Ujian?
              </h2>
              <p className="text-xs sm:text-sm text-[#81506F] mt-1">
                Pastikan kembali seluruh jawabanmu sebelum dikirim. Setelah dikumpulkan, ujian tidak dapat diulang.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800">
                <p className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">Terjawab</p>
                <p className="text-xl font-extrabold text-[#1E3A8A] dark:text-blue-200 mt-0.5">{jumlahTerjawab}</p>
              </div>
              <div className="p-3 rounded-xl bg-[#FFF7FB] border border-[#F0DCE8]">
                <p className="text-[11px] font-semibold text-[#81506F]">Belum dijawab</p>
                <p className="text-xl font-extrabold text-[#59234F] mt-0.5">{jumlahBelumDijawab}</p>
              </div>
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800">
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300">Ragu-ragu</p>
                <p className="text-xl font-extrabold text-amber-700 dark:text-amber-200 mt-0.5">{jumlahRagu}</p>
              </div>
            </div>

            {jumlahBelumDijawab > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs sm:text-sm text-amber-900 font-semibold">
                Peringatan: Masih ada {jumlahBelumDijawab} soal yang belum dijawab!
              </div>
            )}

            {jumlahBelumDijawab === 0 && jumlahRagu > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs sm:text-sm text-amber-900">
                Masih ada {jumlahRagu} soal yang ditandai ragu-ragu. Kamu tetap dapat mengumpulkan atau memeriksanya lagi.
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={mengumpulkan}
                onClick={() => setKonfirmasiOpen(false)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl border border-[#E8C9DA] text-sm font-semibold text-[#59234F] hover:bg-[#FFF7FB] transition cursor-pointer"
              >
                Periksa Lagi
              </button>
              <button
                type="button"
                disabled={mengumpulkan}
                onClick={() => kumpulkanUjian(false)}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-bold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-60 cursor-pointer"
              >
                {mengumpulkan ? "Mengirim..." : "Ya, Kumpulkan"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
