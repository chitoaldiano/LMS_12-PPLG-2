"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import { verifyClientSession } from "@/lib/clientSession";
import type { KelasItem } from "@/types/lms";

type Guru = {
  _id: string;
  nama: string;
};

type Tingkat = "X" | "XI" | "XII";

type SelectedKelas = {
  namaKelas: string;
  tingkat: Tingkat;
  jurusan: string;
};

type SingleFormState = {
  namaKelas: string;
  waliKelas: string;
  jurusan: string;
  tahunAjaran: string;
  tingkat: Tingkat;
  kapasitas: string;
};

const TINGKAT_LIST: Tingkat[] = ["X", "XI", "XII"];

const PRESET_JURUSAN = [
  "MPLB",
  "PPLG",
  "TJKT",
  "PERHOTELAN",
  "BDR",
  "DKV",
];

const DEFAULT_ACTIVE_JURUSAN = ["MPLB", "PPLG", "TJKT", "PERHOTELAN", "BDR", "DKV"];

export default function TambahKelasPage() {
  const router = useRouter();

  const [mode, setMode] = useState<"banyak" | "satu">("banyak");
  const [daftarGuru, setDaftarGuru] = useState<Guru[]>([]);
  const [existingKelas, setExistingKelas] = useState<KelasItem[]>([]);
  const [isLoadingInit, setIsLoadingInit] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // State Mode 1: Pilih Banyak Kelas ("Tinggal Pilih-Pilih")
  const [tahunAjaranBulk, setTahunAjaranBulk] = useState("2026/2027");
  const [kapasitasBulk, setKapasitasBulk] = useState("36");
  const [maxRombel, setMaxRombel] = useState(5);
  const [sertakanPlus, setSertakanPlus] = useState(true);
  const [labelPlus, setLabelPlus] = useState<"Plus" | "PLUS">("Plus");
  const [tingkatAktif, setTingkatAktif] = useState<Tingkat[]>(["X", "XI", "XII"]);
  const [semuaJurusan, setSemuaJurusan] = useState<string[]>(PRESET_JURUSAN);
  const [jurusanAktif, setJurusanAktif] = useState<string[]>(DEFAULT_ACTIVE_JURUSAN);
  const [jurusanBaru, setJurusanBaru] = useState("");
  const [selectedMap, setSelectedMap] = useState<Record<string, SelectedKelas>>({});
  const [customNama, setCustomNama] = useState("");
  const [customTingkat, setCustomTingkat] = useState<Tingkat>("X");
  const [customJurusan, setCustomJurusan] = useState("MPLB");

  // State Mode 2: Tambah Satu Kelas
  const [form, setForm] = useState<SingleFormState>({
    namaKelas: "",
    waliKelas: "",
    jurusan: "",
    tahunAjaran: "2026/2027",
    tingkat: "X",
    kapasitas: "36",
  });

  useEffect(() => {
    let aktif = true;

    verifyClientSession("admin").then((u) => {
      if (aktif && !u) router.replace("/login");
    });

    async function ambilDataAwal() {
      try {
        const [resGuru, resKelas] = await Promise.all([
          fetch("/api/users?role=guru"),
          fetch("/api/kelas"),
        ]);
        const [guruJson, kelasJson] = await Promise.all([
          resGuru.json(),
          resKelas.json(),
        ]);

        if (!aktif) return;

        if (resGuru.ok && guruJson.success) {
          setDaftarGuru(Array.isArray(guruJson.data) ? guruJson.data : []);
        }
        if (resKelas.ok && kelasJson.success && Array.isArray(kelasJson.data)) {
          const kelasData: KelasItem[] = kelasJson.data;
          setExistingKelas(kelasData);

          // Gabungkan jurusan yang sudah ada di database agar langsung muncul sebagai pilihan
          const jurusanDb = Array.from(
            new Set(
              kelasData
                .map((k) => String(k.jurusan || "").trim().toUpperCase())
                .filter(Boolean)
            )
          );
          if (jurusanDb.length > 0) {
            setSemuaJurusan((prev) => Array.from(new Set([...prev, ...jurusanDb])));
            setJurusanAktif((prev) => Array.from(new Set([...prev, ...jurusanDb])));
          }
        }
      } catch {
        if (aktif) {
          setErrorMsg("Data awal gagal dimuat. Muat ulang halaman atau periksa koneksi server.");
        }
      } finally {
        if (aktif) setIsLoadingInit(false);
      }
    }

    ambilDataAwal();
    return () => {
      aktif = false;
    };
  }, [router]);

  const existingNamesLower = useMemo(() => {
    return new Set(
      existingKelas.map((k) => String(k.namaKelas || "").trim().toLowerCase())
    );
  }, [existingKelas]);

  const selectedList = useMemo(() => {
    return Object.values(selectedMap).sort((a, b) => {
      const orderTingkat = TINGKAT_LIST.indexOf(a.tingkat) - TINGKAT_LIST.indexOf(b.tingkat);
      if (orderTingkat !== 0) return orderTingkat;
      return a.namaKelas.localeCompare(b.namaKelas, "id", { numeric: true });
    });
  }, [selectedMap]);

  const ringkasanTingkat = useMemo(() => {
    return {
      X: selectedList.filter((k) => k.tingkat === "X").length,
      XI: selectedList.filter((k) => k.tingkat === "XI").length,
      XII: selectedList.filter((k) => k.tingkat === "XII").length,
    };
  }, [selectedList]);

  function ubahForm<K extends keyof SingleFormState>(key: K, value: SingleFormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function toggleTingkat(t: Tingkat) {
    setTingkatAktif((prev) =>
      prev.includes(t)
        ? prev.length > 1
          ? prev.filter((item) => item !== t)
          : prev
        : TINGKAT_LIST.filter((item) => item === t || prev.includes(item))
    );
  }

  function toggleJurusan(j: string) {
    setJurusanAktif((prev) =>
      prev.includes(j) ? prev.filter((item) => item !== j) : [...prev, j]
    );
  }

  function tambahJurusanKustom() {
    const bersih = jurusanBaru.trim().toUpperCase();
    if (!bersih) return;
    setSemuaJurusan((prev) => (prev.includes(bersih) ? prev : [...prev, bersih]));
    setJurusanAktif((prev) => (prev.includes(bersih) ? prev : [...prev, bersih]));
    setCustomJurusan(bersih);
    setJurusanBaru("");
  }

  function toggleKelas(item: SelectedKelas) {
    const key = item.namaKelas.toLowerCase();
    if (existingNamesLower.has(key)) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = item;
      }
      return next;
    });
  }

  function getOpsiKelasBaris(tingkat: Tingkat, jurusan: string): string[] {
    const daftar: string[] = [];
    for (let i = 1; i <= maxRombel; i++) {
      daftar.push(`${tingkat} ${jurusan} ${i}`);
    }
    if (sertakanPlus) {
      daftar.push(`${tingkat} ${jurusan} ${labelPlus}`);
    }
    return daftar;
  }

  function pilihBaris(tingkat: Tingkat, jurusan: string) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const namaKelas of getOpsiKelasBaris(tingkat, jurusan)) {
        const key = namaKelas.toLowerCase();
        if (!existingNamesLower.has(key)) {
          next[key] = { namaKelas, tingkat, jurusan };
        }
      }
      return next;
    });
  }

  function kosongkanBaris(tingkat: Tingkat, jurusan: string) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const [key, val] of Object.entries(next)) {
        if (val.tingkat === tingkat && val.jurusan === jurusan) {
          delete next[key];
        }
      }
      return next;
    });
  }

  function pilihSemuaJurusanIni(jurusan: string) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const t of tingkatAktif) {
        for (const namaKelas of getOpsiKelasBaris(t, jurusan)) {
          const key = namaKelas.toLowerCase();
          if (!existingNamesLower.has(key)) {
            next[key] = { namaKelas, tingkat: t, jurusan };
          }
        }
      }
      return next;
    });
  }

  function kosongkanJurusanIni(jurusan: string) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const [key, val] of Object.entries(next)) {
        if (val.jurusan === jurusan) {
          delete next[key];
        }
      }
      return next;
    });
  }

  function pilihSemuaTampil() {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const jurusan of jurusanAktif) {
        for (const t of tingkatAktif) {
          for (const namaKelas of getOpsiKelasBaris(t, jurusan)) {
            const key = namaKelas.toLowerCase();
            if (!existingNamesLower.has(key)) {
              next[key] = { namaKelas, tingkat: t, jurusan };
            }
          }
        }
      }
      return next;
    });
  }

  function tambahKelasKustomKePilihan() {
    setErrorMsg("");
    const namaBersih = customNama.trim();
    const jurusanBersih = customJurusan.trim();
    if (!namaBersih || !jurusanBersih) {
      setErrorMsg("Isi nama kelas dan jurusan untuk menambah kelas kustom.");
      return;
    }
    const key = namaBersih.toLowerCase();
    if (existingNamesLower.has(key)) {
      setErrorMsg(`Kelas "${namaBersih}" sudah terdaftar di sistem.`);
      return;
    }
    setSelectedMap((prev) => ({
      ...prev,
      [key]: {
        namaKelas: namaBersih,
        tingkat: customTingkat,
        jurusan: jurusanBersih,
      },
    }));
    setCustomNama("");
  }

  async function handleSubmitBanyak() {
    setErrorMsg("");
    if (selectedList.length === 0) {
      setErrorMsg("Pilih minimal 1 kelas terlebih dahulu.");
      return;
    }

    if (kapasitasBulk && Number(kapasitasBulk) < 1) {
      setErrorMsg("Kapasitas siswa minimal 1.");
      return;
    }

    setIsSubmitting(true);
    try {
      const items = selectedList.map((k) => ({
        namaKelas: k.namaKelas,
        tingkat: k.tingkat,
        jurusan: k.jurusan,
        tahunAjaran: tahunAjaranBulk.trim() || undefined,
        kapasitas: kapasitasBulk ? Number(kapasitasBulk) : undefined,
      }));

      const res = await fetch("/api/kelas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        setErrorMsg(result.message || "Gagal menambah kelas");
        setIsSubmitting(false);
        return;
      }

      router.push("/admin#kelola-kelas");
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server");
      setIsSubmitting(false);
    }
  }

  async function handleSubmitSatu(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg("");

    if (form.kapasitas && Number(form.kapasitas) < 1) {
      setErrorMsg("Kapasitas siswa minimal 1.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: {
        namaKelas: string;
        tingkat: Tingkat;
        jurusan: string;
        tahunAjaran?: string;
        kapasitas?: number;
        waliKelas?: string;
      } = {
        namaKelas: form.namaKelas.trim(),
        tingkat: form.tingkat,
        jurusan: form.jurusan.trim(),
      };

      if (form.tahunAjaran.trim()) payload.tahunAjaran = form.tahunAjaran.trim();
      if (form.kapasitas) payload.kapasitas = Number(form.kapasitas);
      if (form.waliKelas) payload.waliKelas = form.waliKelas;

      const res = await fetch("/api/kelas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        setErrorMsg(result.message || "Gagal menambah kelas");
        setIsSubmitting(false);
        return;
      }

      router.push("/admin#kelola-kelas");
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server");
      setIsSubmitting(false);
    }
  }

  const inputClass =
    "block w-full min-w-0 max-w-full rounded-xl border border-[#E9C9D9] bg-white px-4 py-2.5 text-sm text-[#552044] outline-none transition placeholder:text-[#B78DA6] focus:border-[#B64D83] focus:ring-4 focus:ring-[#F7E3ED]";

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-[#FBF6F9] px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
      <div className="mx-auto w-full max-w-[1440px] min-w-0">
        <div className="mb-5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/admin#kelas-siswa")}
            className="inline-flex max-w-full items-center gap-2 rounded-lg text-sm font-medium text-[#8A6680] transition hover:text-[#702653]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M19 12H5M11 18l-6-6 6-6" />
            </svg>
            <span className="truncate">Kembali ke Kelas &amp; Siswa</span>
          </button>
          <ThemeToggle />
        </div>

        <header className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-[#F0D3E1] bg-white px-3 py-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#A33F76]">
              <span className="h-2 w-2 rounded-full bg-[#D85B96]" />
              Administrasi kelas
            </div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[0.2em] text-[#B65B8A]">
              Manajemen akademik
            </p>
            <h1 className="break-words text-2xl font-bold tracking-tight text-[#572044] sm:text-3xl">
              Tambah Kelas
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#96758A]">
              Pilih banyak kelas sekaligus dengan sekali klik berdasarkan tingkat, jurusan, dan rombel, atau tambahkan satu kelas secara manual.
            </p>
          </div>

          {/* Mode Tabs */}
          <div className="inline-flex shrink-0 rounded-2xl border border-[#F0D8E4] bg-white p-1.5 shadow-sm">
            <button
              type="button"
              onClick={() => {
                setMode("banyak");
                setErrorMsg("");
              }}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                mode === "banyak"
                  ? "bg-gradient-to-r from-[#702653] to-[#A23E78] text-white shadow-sm"
                  : "text-[#8A6680] hover:text-[#572044]"
              }`}
            >
              Pilih Banyak Kelas
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("satu");
                setErrorMsg("");
              }}
              className={`rounded-xl px-4 py-2 text-xs font-semibold transition sm:text-sm ${
                mode === "satu"
                  ? "bg-gradient-to-r from-[#702653] to-[#A23E78] text-white shadow-sm"
                  : "text-[#8A6680] hover:text-[#572044]"
              }`}
            >
              Tambah Satu Kelas
            </button>
          </div>
        </header>

        {errorMsg && (
          <div role="alert" className="mb-5 flex items-start gap-3 rounded-xl border border-[#F1C5CE] bg-[#FFF1F2] px-4 py-3 text-sm text-[#A8324A]">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v5m0 3h.01" />
            </svg>
            <span className="min-w-0 break-words">{errorMsg}</span>
          </div>
        )}

        {mode === "banyak" ? (
          <div className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(310px,0.85fr)]">
            <div className="min-w-0 space-y-5">
              {/* Pengaturan Default & Filter */}
              <section className="min-w-0 overflow-hidden rounded-2xl border border-[#EFD6E2] bg-white shadow-[0_8px_28px_rgba(112,38,83,0.06)]">
                <div className="flex items-center gap-3 border-b border-[#F3E4EB] bg-gradient-to-r from-[#FFF8FB] to-white px-5 py-4 sm:px-6">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBEAF2] text-[#A33F76]">
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <path d="M4 6h16M4 12h16M4 18h10" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-bold text-[#572044]">1. Atur Tingkat, Jurusan & Rombel</h2>
                    <p className="mt-0.5 text-xs text-[#A9879B]">
                      Aktifkan jurusan yang ada di sekolah Anda, lalu tinggal klik kelas-kelas yang diinginkan di bawah.
                    </p>
                  </div>
                  <span className="ml-auto shrink-0 rounded-full bg-[#FBEAF2] px-3 py-1 text-[11px] font-bold text-[#A33F76]">01</span>
                </div>

                <div className="space-y-5 p-5 sm:p-6">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <Field label="Tahun Ajaran">
                      <input
                        value={tahunAjaranBulk}
                        onChange={(e) => setTahunAjaranBulk(e.target.value)}
                        placeholder="Contoh: 2026/2027"
                        className={inputClass}
                      />
                    </Field>
                    <Field label="Kapasitas Default">
                      <div className="relative">
                        <input
                          type="number"
                          min="1"
                          value={kapasitasBulk}
                          onChange={(e) => setKapasitasBulk(e.target.value)}
                          placeholder="36"
                          className={`${inputClass} pr-16`}
                        />
                        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#A9879B]">
                          siswa
                        </span>
                      </div>
                    </Field>
                    <Field label="Jumlah Rombel per Baris">
                      <div className="flex items-center gap-1.5">
                        {[3, 4, 5, 6, 8, 10].map((num) => (
                          <button
                            key={num}
                            type="button"
                            onClick={() => setMaxRombel(num)}
                            className={`flex-1 rounded-xl border py-2.5 text-xs font-bold transition ${
                              maxRombel === num
                                ? "border-[#702653] bg-[#702653] text-white"
                                : "border-[#E9C9D9] bg-white text-[#572044] hover:border-[#B64D83]"
                            }`}
                          >
                            {num}
                          </button>
                        ))}
                      </div>
                    </Field>
                  </div>

                  <div className="flex flex-wrap items-center gap-6">
                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#572044]">Tingkat yang Ditampilkan</span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {TINGKAT_LIST.map((t) => {
                          const aktif = tingkatAktif.includes(t);
                          return (
                            <button
                              key={t}
                              type="button"
                              onClick={() => toggleTingkat(t)}
                              className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                                aktif
                                  ? "border-[#702653] bg-[#702653] text-white shadow-sm"
                                  : "border-[#E9C9D9] bg-white text-[#8A6680] hover:border-[#B64D83]"
                              }`}
                            >
                              Kelas {t}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center gap-2">
                        <span className="text-sm font-semibold text-[#572044]">Kelas Plus</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSertakanPlus((prev) => !prev)}
                          className={`rounded-full border px-4 py-1.5 text-xs font-bold transition ${
                            sertakanPlus
                              ? "border-[#702653] bg-[#702653] text-white shadow-sm"
                              : "border-[#E9C9D9] bg-white text-[#8A6680] hover:border-[#B64D83]"
                          }`}
                        >
                          {sertakanPlus ? "Aktif di Semua Tingkat" : "Nonaktif"}
                        </button>
                        {sertakanPlus && (
                          <div className="inline-flex rounded-full border border-[#E9C9D9] bg-white p-0.5">
                            {(["Plus", "PLUS"] as const).map((lbl) => (
                              <button
                                key={lbl}
                                type="button"
                                onClick={() => setLabelPlus(lbl)}
                                className={`rounded-full px-3 py-1 text-[11px] font-bold transition ${
                                  labelPlus === lbl
                                    ? "bg-[#FBEAF2] text-[#702653]"
                                    : "text-[#96758A] hover:text-[#572044]"
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#572044]">Jurusan / Konsentrasi Keahlian</span>
                      <div className="flex gap-3 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => setJurusanAktif([...semuaJurusan])}
                          className="text-[#A33F76] hover:underline"
                        >
                          Tampilkan Semua
                        </button>
                        <button
                          type="button"
                          onClick={() => setJurusanAktif([])}
                          className="text-[#96758A] hover:underline"
                        >
                          Sembunyikan Semua
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {semuaJurusan.map((j) => {
                        const aktif = jurusanAktif.includes(j);
                        return (
                          <button
                            key={j}
                            type="button"
                            onClick={() => toggleJurusan(j)}
                            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                              aktif
                                ? "border-[#702653] bg-[#702653] text-white shadow-sm"
                                : "border-[#E9C9D9] bg-white text-[#8A6680] hover:border-[#B64D83] hover:text-[#572044]"
                            }`}
                          >
                            {j}
                          </button>
                        );
                      })}
                    </div>

                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      <input
                        value={jurusanBaru}
                        onChange={(e) => setJurusanBaru(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            tambahJurusanKustom();
                          }
                        }}
                        placeholder="Jurusan lain? Ketik misal: SIJA, TBSM, OTKP..."
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={tambahJurusanKustom}
                        className="shrink-0 rounded-xl border border-[#E9C9D9] bg-[#FFF8FB] px-4 py-2.5 text-xs font-bold text-[#702653] transition hover:bg-[#FBEAF2]"
                      >
                        + Tambah Jurusan
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              {/* Grid Pilih Kelas */}
              <section className="min-w-0 overflow-hidden rounded-2xl border border-[#EFD6E2] bg-white shadow-[0_8px_28px_rgba(112,38,83,0.06)]">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F3E4EB] bg-gradient-to-r from-[#FFF8FB] to-white px-5 py-4 sm:px-6">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBEAF2] text-[#A33F76]">
                      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                        <path d="M9 11l3 3L22 4" />
                        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-[#572044]">2. Tinggal Pilih Kelas</h2>
                      <p className="mt-0.5 text-xs text-[#A9879B]">
                        Klik nama kelas untuk memilih atau membatalkan. Kelas yang sudah ada di sistem ditandai otomatis.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={pilihSemuaTampil}
                      disabled={jurusanAktif.length === 0}
                      className="rounded-xl border border-[#E9C9D9] bg-white px-3 py-1.5 text-xs font-semibold text-[#702653] transition hover:bg-[#FBEAF2] disabled:opacity-50"
                    >
                      Pilih Semua Tampil
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedMap({})}
                      disabled={selectedList.length === 0}
                      className="rounded-xl border border-[#E9C9D9] bg-white px-3 py-1.5 text-xs font-semibold text-[#96758A] transition hover:bg-[#FFF4F8] disabled:opacity-50"
                    >
                      Kosongkan
                    </button>
                  </div>
                </div>

                <div className="space-y-4 p-5 sm:p-6">
                  {isLoadingInit ? (
                    <div className="py-10 text-center text-sm text-[#A9879B]">
                      Memuat daftar kelas yang sudah terdaftar...
                    </div>
                  ) : jurusanAktif.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#E9C9D9] bg-[#FFF8FB] px-4 py-8 text-center text-sm text-[#96758A]">
                      Pilih minimal satu jurusan di bagian atas untuk menampilkan pilihan kelas.
                    </div>
                  ) : (
                    jurusanAktif.map((jurusan) => {
                      const jumlahTerpilihJurusan = selectedList.filter(
                        (k) => k.jurusan === jurusan
                      ).length;

                      return (
                        <div
                          key={jurusan}
                          className="rounded-2xl border border-[#F0D8E4] bg-[#FFF8FB]/50 p-4"
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#F3E4EB] pb-2.5">
                            <div className="flex items-center gap-2">
                              <span className="rounded-lg bg-[#FBEAF2] px-2.5 py-1 text-xs font-bold text-[#702653]">
                                {jurusan}
                              </span>
                              <span className="text-xs font-medium text-[#96758A]">
                                {jumlahTerpilihJurusan > 0
                                  ? `${jumlahTerpilihJurusan} kelas dipilih`
                                  : "Belum ada yang dipilih"}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs font-semibold">
                              <button
                                type="button"
                                onClick={() => pilihSemuaJurusanIni(jurusan)}
                                className="text-[#A33F76] hover:underline"
                              >
                                Pilih Semua {jurusan}
                              </button>
                              {jumlahTerpilihJurusan > 0 && (
                                <button
                                  type="button"
                                  onClick={() => kosongkanJurusanIni(jurusan)}
                                  className="text-[#96758A] hover:underline"
                                >
                                  Reset
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-3">
                            {tingkatAktif.map((tingkat) => (
                              <div key={tingkat} className="flex flex-col gap-2 sm:flex-row sm:items-center">
                                <div className="flex shrink-0 items-center justify-between gap-2 sm:w-36">
                                  <span className="text-xs font-bold text-[#572044]">
                                    Tingkat {tingkat}
                                  </span>
                                  <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                                    <button
                                      type="button"
                                      onClick={() => pilihBaris(tingkat, jurusan)}
                                      className="rounded-md bg-[#FBEAF2] px-2 py-0.5 text-[#A33F76] hover:brightness-95"
                                      title={`Pilih semua rombel ${tingkat} ${jurusan}`}
                                    >
                                      Semua
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => kosongkanBaris(tingkat, jurusan)}
                                      className="rounded-md px-1.5 py-0.5 text-[#A9879B] hover:text-[#572044]"
                                    >
                                      ×
                                    </button>
                                  </div>
                                </div>

                                <div className="flex flex-wrap gap-2">
                                  {getOpsiKelasBaris(tingkat, jurusan).map((namaKelas) => {
                                      const key = namaKelas.toLowerCase();
                                      const sudahAda = existingNamesLower.has(key);
                                      const terpilih = Boolean(selectedMap[key]);
                                      const isPlus = sertakanPlus && namaKelas.endsWith(` ${labelPlus}`);

                                      return (
                                        <button
                                          key={namaKelas}
                                          type="button"
                                          disabled={sudahAda}
                                          onClick={() =>
                                            toggleKelas({
                                              namaKelas,
                                              tingkat,
                                              jurusan,
                                            })
                                          }
                                          title={
                                            sudahAda
                                              ? "Kelas ini sudah terdaftar di sistem"
                                              : `Klik untuk ${terpilih ? "membatalkan" : "memilih"} ${namaKelas}`
                                          }
                                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                                            sudahAda
                                              ? "cursor-not-allowed border-emerald-200 bg-emerald-50 text-emerald-700 opacity-80"
                                              : terpilih
                                              ? "border-[#702653] bg-[#702653] text-white shadow-sm"
                                              : isPlus
                                              ? "border-[#D85B96] bg-[#FFF8FB] text-[#A33F76] hover:border-[#702653] hover:bg-[#FBEAF2]"
                                              : "border-[#E9C9D9] bg-white text-[#572044] hover:border-[#B64D83] hover:bg-[#FFF8FB]"
                                          }`}
                                        >
                                          {terpilih && (
                                            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="currentColor">
                                              <path
                                                fillRule="evenodd"
                                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                                clipRule="evenodd"
                                              />
                                            </svg>
                                          )}
                                          <span>{namaKelas}</span>
                                          {sudahAda && (
                                            <span className="text-[10px] font-bold">(Ada)</span>
                                          )}
                                        </button>
                                      );
                                    })}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  )}

                  {/* Kelas Kustom Opsional */}
                  <div className="rounded-2xl border border-dashed border-[#E5C6D8] bg-[#FFF8FB] p-4">
                    <p className="text-xs font-bold text-[#572044]">
                      Ada nama kelas khusus? (Opsional)
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#96758A]">
                      Misalnya kelas unggulan atau penamaan berbeda seperti &quot;XII PPLG Unggulan&quot;.
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[100px_130px_1fr_auto]">
                      <select
                        value={customTingkat}
                        onChange={(e) => setCustomTingkat(e.target.value as Tingkat)}
                        className={inputClass}
                      >
                        <option value="X">X</option>
                        <option value="XI">XI</option>
                        <option value="XII">XII</option>
                      </select>
                      <input
                        value={customJurusan}
                        onChange={(e) => setCustomJurusan(e.target.value)}
                        placeholder="Jurusan"
                        className={inputClass}
                      />
                      <input
                        value={customNama}
                        onChange={(e) => setCustomNama(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            tambahKelasKustomKePilihan();
                          }
                        }}
                        placeholder="Nama kelas, misal: XII PPLG Unggulan"
                        className={inputClass}
                      />
                      <button
                        type="button"
                        onClick={tambahKelasKustomKePilihan}
                        className="rounded-xl border border-[#E9C9D9] bg-white px-4 py-2.5 text-xs font-bold text-[#702653] transition hover:bg-[#FBEAF2]"
                      >
                        + Pilih
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            </div>

            {/* Sidebar Ringkasan Pilihan */}
            <aside className="min-w-0 space-y-5 xl:sticky xl:top-6">
              <section className="overflow-hidden rounded-2xl border border-[#EFD6E2] bg-white shadow-[0_8px_28px_rgba(112,38,83,0.06)]">
                <div className="border-b border-[#F3E4EB] px-5 py-4">
                  <h2 className="text-sm font-bold text-[#572044]">Ringkasan Pilihan Kelas</h2>
                  <p className="mt-1 text-xs leading-5 text-[#A9879B]">
                    Semua kelas di bawah akan langsung dibuat sekaligus.
                  </p>
                </div>
                <div className="space-y-4 p-5">
                  <div className="rounded-xl bg-gradient-to-br from-[#FCEBF3] to-[#FFF7FA] p-4">
                    <p className="text-xs font-medium text-[#A16B89]">Total akan ditambahkan</p>
                    <p className="mt-1 text-2xl font-bold text-[#702653]">
                      {selectedList.length} kelas
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-semibold text-[#8A6680]">
                      <span className="rounded-md bg-white/80 px-2 py-0.5">X: {ringkasanTingkat.X}</span>
                      <span className="rounded-md bg-white/80 px-2 py-0.5">XI: {ringkasanTingkat.XI}</span>
                      <span className="rounded-md bg-white/80 px-2 py-0.5">XII: {ringkasanTingkat.XII}</span>
                    </div>
                  </div>

                  <SummaryRow label="Sudah terdaftar" value={`${existingKelas.length} kelas`} />
                  <SummaryRow label="Tahun ajaran" value={tahunAjaranBulk || "-"} />
                  <SummaryRow
                    label="Kapasitas default"
                    value={kapasitasBulk ? `${kapasitasBulk} siswa` : "-"}
                  />

                  {selectedList.length > 0 && (
                    <div>
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#572044]">Daftar terpilih</span>
                        <button
                          type="button"
                          onClick={() => setSelectedMap({})}
                          className="text-[11px] font-semibold text-[#A33F76] hover:underline"
                        >
                          Hapus semua
                        </button>
                      </div>
                      <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto rounded-xl border border-[#F3E4EB] bg-[#FFF8FB] p-2.5">
                        {selectedList.map((k) => (
                          <button
                            key={k.namaKelas}
                            type="button"
                            onClick={() => toggleKelas(k)}
                            title="Klik untuk hapus dari pilihan"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E9C9D9] bg-white px-2 py-1 text-[11px] font-semibold text-[#572044] transition hover:border-red-300 hover:text-red-600"
                          >
                            <span>{k.namaKelas}</span>
                            <span className="text-[#B78DA6]">&times;</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-col gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={handleSubmitBanyak}
                      disabled={isSubmitting || selectedList.length === 0}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#702653] to-[#A23E78] px-5 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(112,38,83,0.2)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isSubmitting
                        ? "Menyimpan..."
                        : selectedList.length > 0
                        ? `Simpan ${selectedList.length} Kelas`
                        : "Pilih Kelas Dulu"}
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push("/admin")}
                      className="inline-flex w-full items-center justify-center rounded-xl border border-[#E8C9D9] bg-white px-5 py-2.5 text-sm font-semibold text-[#81536D] transition hover:bg-[#FFF4F8]"
                    >
                      Batal
                    </button>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-[#EFD6E2] bg-gradient-to-br from-[#702653] to-[#963D70] p-5 text-white shadow-[0_8px_28px_rgba(112,38,83,0.12)]">
                <div className="flex items-center gap-2">
                  <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 11v5m0-8h.01" />
                  </svg>
                  <h2 className="text-sm font-semibold">Tips Wali Kelas</h2>
                </div>
                <p className="mt-2 text-xs leading-5 text-white/80">
                  Anda bisa menyimpan puluhan kelas sekaligus sekarang tanpa harus mengisi wali kelas satu per satu. Wali kelas bisa diatur kapan saja lewat tombol Edit di menu Kelola Kelas.
                </p>
              </section>
            </aside>
          </div>
        ) : (
          <form onSubmit={handleSubmitSatu} className="grid min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(300px,0.85fr)]">
            <section className="min-w-0 overflow-hidden rounded-2xl border border-[#EFD6E2] bg-white shadow-[0_8px_28px_rgba(112,38,83,0.06)]">
              <div className="flex items-center gap-3 border-b border-[#F3E4EB] bg-gradient-to-r from-[#FFF8FB] to-white px-5 py-4 sm:px-6">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBEAF2] text-[#A33F76]">
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6M8 9h.01M12 9h.01M16 9h.01" />
                  </svg>
                </div>
                <div className="min-w-0">
                  <h2 className="break-words text-base font-bold text-[#572044]">Informasi Kelas</h2>
                  <p className="mt-0.5 text-xs leading-5 text-[#A9879B]">Masukkan identitas dan detail untuk satu kelas.</p>
                </div>
                <span className="ml-auto shrink-0 rounded-full bg-[#FBEAF2] px-3 py-1 text-[11px] font-bold text-[#A33F76]">01</span>
              </div>

              <div className="grid min-w-0 grid-cols-1 gap-x-5 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
                <Field label="Nama Kelas" required>
                  <input
                    required
                    value={form.namaKelas}
                    onChange={(e) => ubahForm("namaKelas", e.target.value)}
                    placeholder="Contoh: X PPLG 1"
                    className={inputClass}
                  />
                </Field>

                <Field label="Wali Kelas (Opsional)">
                  <select
                    value={form.waliKelas}
                    onChange={(e) => ubahForm("waliKelas", e.target.value)}
                    className={inputClass}
                    disabled={isLoadingInit}
                  >
                    <option value="">{isLoadingInit ? "Memuat daftar guru..." : "Belum ditentukan (opsional)"}</option>
                    {daftarGuru.map((guru) => (
                      <option key={guru._id} value={guru._id}>{guru.nama}</option>
                    ))}
                  </select>
                </Field>

                <Field label="Jurusan" required>
                  <input
                    required
                    list="jurusan-sekolah-list"
                    value={form.jurusan}
                    onChange={(e) => ubahForm("jurusan", e.target.value)}
                    placeholder="Contoh: MPLB, PPLG, TJKT, PERHOTELAN, BDR, DKV"
                    className={inputClass}
                  />
                  <datalist id="jurusan-sekolah-list">
                    {semuaJurusan.map((j) => (
                      <option key={j} value={j} />
                    ))}
                  </datalist>
                </Field>

                <Field label="Tahun Ajaran">
                  <input
                    value={form.tahunAjaran}
                    onChange={(e) => ubahForm("tahunAjaran", e.target.value)}
                    placeholder="Contoh: 2026/2027"
                    className={inputClass}
                  />
                </Field>

                <Field label="Tingkat" required>
                  <select
                    required
                    value={form.tingkat}
                    onChange={(e) => ubahForm("tingkat", e.target.value as Tingkat)}
                    className={inputClass}
                  >
                    <option value="X">X</option>
                    <option value="XI">XI</option>
                    <option value="XII">XII</option>
                  </select>
                </Field>

                <Field label="Kapasitas Siswa">
                  <div className="relative min-w-0">
                    <input
                      type="number"
                      min="1"
                      value={form.kapasitas}
                      onChange={(e) => ubahForm("kapasitas", e.target.value)}
                      placeholder="Contoh: 36"
                      className={`${inputClass} pr-20`}
                    />
                    <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-medium text-[#A9879B]">
                      siswa
                    </span>
                  </div>
                </Field>
              </div>
            </section>

            <aside className="min-w-0 space-y-5">
              <section className="overflow-hidden rounded-2xl border border-[#EFD6E2] bg-white shadow-[0_8px_28px_rgba(112,38,83,0.06)]">
                <div className="border-b border-[#F3E4EB] px-5 py-4">
                  <h2 className="text-sm font-bold text-[#572044]">Ringkasan Kelas</h2>
                  <p className="mt-1 text-xs leading-5 text-[#A9879B]">Pratinjau data yang sedang diisi.</p>
                </div>
                <div className="space-y-4 p-5">
                  <div className="rounded-xl bg-gradient-to-br from-[#FCEBF3] to-[#FFF7FA] p-4">
                    <p className="text-xs font-medium text-[#A16B89]">Nama kelas</p>
                    <p className="mt-1 break-words text-xl font-bold text-[#702653]">
                      {form.namaKelas.trim() || "Nama kelas"}
                    </p>
                    <p className="mt-1 text-xs text-[#A9879B]">
                      {form.jurusan.trim() || "Jurusan"} · Tingkat {form.tingkat}
                    </p>
                  </div>
                  <SummaryRow label="Wali kelas" value={daftarGuru.find((g) => g._id === form.waliKelas)?.nama || "Belum dipilih"} />
                  <SummaryRow label="Tahun ajaran" value={form.tahunAjaran || "Belum diisi"} />
                  <SummaryRow label="Kapasitas" value={form.kapasitas ? `${form.kapasitas} siswa` : "Belum diisi"} />
                </div>
              </section>
            </aside>

            <div className="flex min-w-0 flex-col-reverse gap-3 border-t border-[#EFD6E2] pt-5 sm:flex-row sm:justify-end xl:col-span-2">
              <button
                type="button"
                onClick={() => router.push("/admin")}
                className="inline-flex items-center justify-center rounded-xl border border-[#E8C9D9] bg-white px-6 py-3 text-sm font-semibold text-[#81536D] transition hover:bg-[#FFF4F8]"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#702653] to-[#A23E78] px-7 py-3 text-sm font-semibold text-white shadow-[0_6px_16px_rgba(112,38,83,0.2)] transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "Menyimpan..." : "Simpan Kelas"}
                {!isSubmitting && (
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M5 12h14m-6-6 6 6-6 6" />
                  </svg>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

function Field({
  label,
  required = false,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label className="mb-2 block break-words text-sm font-semibold text-[#572044]">
        {label} {required && <span className="text-[#D45A91]">*</span>}
      </label>
      {children}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-start justify-between gap-4 border-b border-[#F4E8EE] pb-3 last:border-0 last:pb-0">
      <span className="shrink-0 text-xs text-[#A9879B]">{label}</span>
      <span className="min-w-0 break-words text-right text-xs font-semibold text-[#572044]">{value}</span>
    </div>
  );
}
