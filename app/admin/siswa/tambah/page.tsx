"use client";

import { useEffect, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import ThemeToggle from "@/components/ThemeToggle";
import ImportUsersModal from "@/components/ImportUsersModal";
import { verifyClientSession } from "@/lib/clientSession";
import { generateReadablePassword, parseKelasMeta } from "@/lib/adminHelpers";
import type { KelasItem } from "@/types/lms";

const INPUT_CLASS =
  "box-border w-full min-w-0 max-w-full rounded-xl border border-[#E9D5E1] bg-white px-4 py-3 text-sm text-[#4C3447] outline-none transition placeholder:text-[#B99EAF] hover:border-[#D9A9C4] focus:border-[#A53D78] focus:ring-4 focus:ring-[#D95A91]/10";

const LABEL_CLASS = "mb-2 block text-sm font-semibold text-[#5B1F4B]";

interface FormSiswaState {
  nama: string;
  nis: string;
  nisn: string;
  kelas: string;
  jurusan: string;
  noTelepon: string;
  jenisKelamin: string;
  alamat: string;
  email: string;
  password: string;
  status: string;
}

export default function TambahSiswaPage() {
  const router = useRouter();

  const [modeInput, setModeInput] = useState<"otomatis" | "manual">("otomatis");
  const [showOpsional, setShowOpsional] = useState(false);
  const [nisManualEdited, setNisManualEdited] = useState(false);
  const [ketikKelasManual, setKetikKelasManual] = useState(false);

  const [form, setForm] = useState<FormSiswaState>(() => ({
    nama: "",
    nis: "",
    nisn: "",
    kelas: "",
    jurusan: "",
    noTelepon: "",
    jenisKelamin: "",
    alamat: "",
    email: "",
    password: generateReadablePassword("SW"),
    status: "Aktif",
  }));

  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [fotoBase64, setFotoBase64] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(true);
  const [showImport, setShowImport] = useState(false);
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [isLoadingKelas, setIsLoadingKelas] = useState(true);
  const [isSettingUpKelas, setIsSettingUpKelas] = useState(false);

  const [createdInfo, setCreatedInfo] = useState<{
    nama: string;
    nisn: string;
    password: string;
    kelas: string;
    jurusan: string;
    createdKelas: string | null;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  async function muatKelas(kelasParam = "", aktifCheck = () => true) {
    try {
      const res = await fetch("/api/kelas");
      const result = await res.json();
      if (!aktifCheck()) return;
      if (result.success && Array.isArray(result.data)) {
        const daftar: KelasItem[] = result.data;
        setKelasList(daftar);
        if (kelasParam) {
          const cocok = daftar.find((k) => k.namaKelas === kelasParam);
          if (cocok) {
            setForm((prev) => ({
              ...prev,
              kelas: cocok.namaKelas,
              jurusan: cocok.jurusan || prev.jurusan,
            }));
          }
        }
      }
    } catch {
      // Abaikan
    } finally {
      if (aktifCheck()) setIsLoadingKelas(false);
    }
  }

  useEffect(() => {
    let aktif = true;
    const params = new URLSearchParams(window.location.search);
    const kelasParam = params.get("kelas")?.trim() || "";

    verifyClientSession("admin").then((u) => {
      if (aktif && !u) router.replace("/login");
    });
    muatKelas(kelasParam, () => aktif);
    return () => {
      aktif = false;
    };
  }, [router]);

  async function setupKelasOtomatis() {
    setErrorMsg("");
    setIsSettingUpKelas(true);
    try {
      const res = await fetch("/api/admin/setup-otomatis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupKelas: true, setupMapel: false }),
      });
      const r = await res.json();
      if (!r.success) {
        setErrorMsg(r.message || "Gagal membuat kelas otomatis");
      } else {
        setKetikKelasManual(false);
        await muatKelas();
      }
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server.");
    } finally {
      setIsSettingUpKelas(false);
    }
  }

  function handleNisnChange(val: string) {
    setForm((prev) => ({
      ...prev,
      nisn: val,
      nis: modeInput === "otomatis" && !nisManualEdited ? val : prev.nis,
    }));
  }

  function handleKelasInput(val: string) {
    const info = kelasList.find((k) => k.namaKelas === val);
    const parsed = info ? null : parseKelasMeta(val, "");
    setForm((prev) => ({
      ...prev,
      kelas: val,
      jurusan: info
        ? info.jurusan
        : parsed && parsed.jurusan !== "UMUM"
        ? parsed.jurusan
        : prev.jurusan,
    }));
  }

  function handleUploadFoto(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    setErrorMsg("");

    if (!["image/jpeg", "image/png"].includes(file.type)) {
      setErrorMsg("Format foto harus JPG atau PNG.");
      event.target.value = "";
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg("Ukuran foto maksimal 20MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFotoPreview(reader.result);
        setFotoBase64(reader.result);
      }
    };
    reader.onerror = () => setErrorMsg("Foto tidak dapat dibaca. Silakan coba lagi.");
    reader.readAsDataURL(file);
  }

  function hapusFoto() {
    setFotoPreview(null);
    setFotoBase64("");
    const input = document.getElementById("foto-siswa") as HTMLInputElement | null;
    if (input) input.value = "";
  }

  function resetFormTambahLagi() {
    const keepKelas = createdInfo?.kelas || form.kelas;
    const keepJurusan = createdInfo?.jurusan || form.jurusan;
    setCreatedInfo(null);
    setCopiedCreds(false);
    setNisManualEdited(false);
    setFotoPreview(null);
    setFotoBase64("");
    setForm({
      nama: "",
      nis: "",
      nisn: "",
      kelas: keepKelas,
      jurusan: keepJurusan,
      noTelepon: "",
      jenisKelamin: "",
      alamat: "",
      email: "",
      password: generateReadablePassword("SW"),
      status: "Aktif",
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg("");

    if (!form.nama.trim() || !form.nisn.trim() || !form.kelas.trim()) {
      setErrorMsg("Nama lengkap, NISN, dan Kelas wajib diisi.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        nama: form.nama.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        role: "siswa",
        nis: form.nis.trim() || form.nisn.trim(),
        nisn: form.nisn.trim(),
        kelas: form.kelas.trim(),
        jurusan: form.jurusan.trim(),
        noTelepon: form.noTelepon.trim(),
        jenisKelamin: form.jenisKelamin,
        alamat: form.alamat.trim(),
        status: form.status,
        foto: fotoBase64,
        autoGeneratePassword: modeInput === "otomatis",
        autoCreateKelas: true,
      };

      const response = await fetch("/api/users/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        setErrorMsg(result.message || "Gagal menambah siswa. Periksa kembali data yang dimasukkan.");
        setIsSubmitting(false);
        return;
      }

      if (result.meta?.createdKelas) {
        muatKelas();
      }

      setCreatedInfo({
        nama: result.data?.nama || form.nama,
        nisn: result.meta?.loginIdentifier || result.data?.nisn || form.nisn,
        password: result.meta?.generatedPassword || form.password,
        kelas: result.data?.kelas || form.kelas,
        jurusan: result.data?.jurusan || form.jurusan,
        createdKelas: result.meta?.createdKelas || null,
      });
      setIsSubmitting(false);
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.");
      setIsSubmitting(false);
    }
  }

  const tampilkanDetailPribadi = modeInput === "manual" || showOpsional;

  return (
    <main className="min-h-screen w-full overflow-x-hidden bg-[radial-gradient(circle_at_top_right,_#F8E5EF_0,_#FCF8FA_38%,_#F8F5F8_100%)] px-4 py-5 text-[#4C3447] sm:px-6 lg:px-8 lg:py-7">
      <div className="mx-auto w-full max-w-[1520px]">
        {/* Navigasi halaman */}
        <div className="mb-5 flex min-w-0 flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/admin#kelas-siswa")}
            className="group inline-flex max-w-full items-center gap-2 rounded-full border border-[#EAD7E3] bg-white px-4 py-2.5 text-sm font-semibold text-[#80516E] shadow-sm transition hover:border-[#D9A9C4] hover:bg-[#FFF9FC] hover:text-[#5B1F4B]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 transition group-hover:-translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>Kembali ke Kelas &amp; Siswa</span>
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-2 rounded-full border border-[#EAD7E3] bg-white px-3.5 py-2 text-xs font-bold text-[#5B1F4B] shadow-sm transition hover:border-[#D9A9C4] hover:bg-[#FFF0F6]"
            >
              Import Excel / CSV
            </button>
            <div className="inline-flex max-w-full items-center gap-2 rounded-full border border-[#EAD7E3] bg-white/80 px-3.5 py-2 text-xs font-bold tracking-wide text-[#96527B]">
              <span className="h-2 w-2 shrink-0 rounded-full bg-[#D95A91]" />
              <span>ADMINISTRASI SISWA</span>
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Header halaman */}
        <header className="relative mb-6 min-w-0 overflow-hidden rounded-3xl border border-[#EED8E5] bg-gradient-to-r from-[#FBEAF2] via-[#F8E4EE] to-[#F1D5E5] px-5 py-6 shadow-[0_8px_28px_rgba(91,31,75,0.05)] sm:px-7 lg:px-8">
          <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border-[28px] border-white/30" />
          <div className="pointer-events-none absolute -bottom-28 right-44 h-56 w-56 rounded-full bg-white/25" />
          <div className="relative flex min-w-0 flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="min-w-0 max-w-3xl">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.2em] text-[#A84E7E]">Manajemen pengguna</p>
              <h1 className="break-words text-2xl font-extrabold tracking-tight text-[#5B1F4B] sm:text-3xl">Tambah Siswa Baru</h1>
              <p className="mt-2 max-w-2xl break-words text-sm leading-6 text-[#805D74] sm:text-base">
                Cukup isi Nama, NISN, dan Kelas — NIS, Jurusan, dan Password disiapkan otomatis. Mode manual tetap tersedia kapan saja.
              </p>
            </div>

            <div className="flex flex-col gap-1.5 rounded-2xl border border-white/80 bg-white/80 p-2 shadow-sm backdrop-blur-sm">
              <div className="flex rounded-xl bg-[#F6E8F0] p-1">
                <button
                  type="button"
                  onClick={() => setModeInput("otomatis")}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    modeInput === "otomatis"
                      ? "bg-[#5B1F4B] text-white shadow-sm"
                      : "text-[#70415F] hover:text-[#5B1F4B]"
                  }`}
                >
                  Mode Cepat (Otomatis)
                </button>
                <button
                  type="button"
                  onClick={() => setModeInput("manual")}
                  className={`rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    modeInput === "manual"
                      ? "bg-[#5B1F4B] text-white shadow-sm"
                      : "text-[#70415F] hover:text-[#5B1F4B]"
                  }`}
                >
                  Mode Lengkap (Manual)
                </button>
              </div>
              <p className="px-2 text-[11px] text-[#805D74]">
                {modeInput === "otomatis"
                  ? "NIS, jurusan & password diisi otomatis."
                  : "Semua biodata diisi lengkap secara manual."}
              </p>
            </div>
          </div>
        </header>

        {errorMsg && (
          <div role="alert" className="mb-5 flex min-w-0 items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4m0 4h.01" />
            </svg>
            <span className="min-w-0 break-words">{errorMsg}</span>
          </div>
        )}

        {createdInfo ? (
          <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-[0_10px_32px_rgba(91,31,75,0.06)] sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  Siswa Berhasil Ditambahkan
                </span>
                <h2 className="text-xl font-extrabold text-[#5B1F4B]">{createdInfo.nama}</h2>
                <p className="text-sm text-[#805D74]">
                  Terdaftar di kelas <strong>{createdInfo.kelas}</strong> ({createdInfo.jurusan || "-"}).
                  {createdInfo.createdKelas && (
                    <span className="ml-1.5 font-semibold text-emerald-700">
                      (Kelas &ldquo;{createdInfo.createdKelas}&rdquo; otomatis dibuat!)
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const text = `Akun LMS Siswa\nNama: ${createdInfo.nama}\nKelas: ${createdInfo.kelas}\nNISN (Login): ${createdInfo.nisn}\nPassword: ${createdInfo.password}`;
                  navigator.clipboard?.writeText(text);
                  setCopiedCreds(true);
                }}
                className="shrink-0 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-emerald-700"
              >
                {copiedCreds ? "Tersalin!" : "Salin Info Login"}
              </button>
            </div>

            <div className="mt-5 grid gap-3 rounded-2xl border border-[#F0DDE8] bg-[#FFF9FC] p-4 sm:grid-cols-2">
              <div>
                <p className="text-xs text-[#8A7182]">NISN (Identitas Login)</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#5B1F4B] select-all">{createdInfo.nisn}</p>
              </div>
              <div>
                <p className="text-xs text-[#8A7182]">Password Awal</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#5B1F4B] select-all">{createdInfo.password}</p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={resetFormTambahLagi}
                className="rounded-xl bg-[#5B1F4B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#7B285F]"
              >
                + Tambah Siswa Lagi ({createdInfo.kelas})
              </button>
              <button
                type="button"
                onClick={() => router.push("/admin#kelas-siswa")}
                className="rounded-xl border border-[#E8D3E0] bg-white px-5 py-2.5 text-sm font-semibold text-[#5B1F4B] transition hover:bg-[#FFF0F6]"
              >
                Lihat Kelas &amp; Siswa &rarr;
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid w-full min-w-0 grid-cols-1 items-start gap-5 xl:grid-cols-[280px_minmax(0,1fr)] 2xl:grid-cols-[310px_minmax(0,1fr)]">
            {/* Panel foto profil */}
            <aside className="min-w-0 rounded-3xl border border-[#F0DDE8] bg-white p-5 shadow-[0_10px_32px_rgba(91,31,75,0.06)] xl:sticky xl:top-5">
              <div className="mb-4 min-w-0">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#B65A89]">Profil peserta didik</p>
                <h2 className="break-words text-lg font-bold text-[#5B1F4B]">Foto Profil Siswa</h2>
                <p className="mt-1 break-words text-sm leading-5 text-[#A4879A]">Opsional — dapat dilengkapi siswa.</p>
              </div>

              <label
                htmlFor="foto-siswa"
                className="group relative mx-auto flex aspect-square w-full max-w-[230px] cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-[#E5C6D8] bg-gradient-to-br from-[#FFF8FB] to-[#F8E8F1] transition hover:border-[#C66A98] hover:from-[#FDF0F6] hover:to-[#F4DFEA]"
              >
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Preview foto siswa" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex min-w-0 flex-col items-center px-5 text-center">
                    <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#C17AA0] shadow-sm ring-8 ring-white/50">
                      <svg viewBox="0 0 24 24" className="h-11 w-11" fill="currentColor">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
                      </svg>
                    </div>
                    <span className="text-sm font-bold text-[#75405F]">Pilih foto siswa</span>
                    <span className="mt-1 text-xs text-[#B391A5]">Opsional (JPG / PNG)</span>
                  </div>
                )}
                <span className="absolute bottom-3 right-3 flex h-10 w-10 items-center justify-center rounded-2xl border-4 border-white bg-[#7B285F] text-white shadow-lg transition group-hover:scale-105 group-hover:bg-[#D95A91]">
                  {fotoPreview ? (
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z" />
                    </svg>
                  ) : (
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  )}
                </span>
              </label>
              <input id="foto-siswa" type="file" accept="image/jpeg,image/png" onChange={handleUploadFoto} className="sr-only" />

              {fotoPreview && (
                <button
                  type="button"
                  onClick={hapusFoto}
                  className="mt-3 w-full rounded-xl border border-[#EAD7E3] px-3 py-2.5 text-sm font-semibold text-[#9B4D78] transition hover:bg-[#FDF1F6]"
                >
                  Hapus foto
                </button>
              )}
            </aside>

            {/* Area formulir utama */}
            <div className="min-w-0 space-y-5">
              {/* 01: Data Inti + Akun */}
              <section className="min-w-0 overflow-hidden rounded-3xl border border-[#F0DDE8] bg-white p-5 shadow-[0_10px_32px_rgba(91,31,75,0.055)] sm:p-6 lg:p-7">
                <SectionHeading
                  number="01"
                  title="Identitas & Akun Login Siswa"
                  description={
                    modeInput === "otomatis"
                      ? "Cukup isi Nama Lengkap, NISN, dan Kelas. NIS & Password otomatis disiapkan."
                      : "Lengkapi seluruh identitas siswa dan akun login."
                  }
                  icon={<UserIcon />}
                />

                <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Field label="Nama Lengkap" required>
                      <input required autoComplete="name" placeholder="Masukkan nama lengkap siswa" value={form.nama} onChange={(event) => setForm({ ...form, nama: event.target.value })} className={INPUT_CLASS} />
                    </Field>
                  </div>

                  <Field label="NISN" required hint="Dipakai untuk login">
                    <input required inputMode="numeric" placeholder="Masukkan NISN siswa (angka)" value={form.nisn} onChange={(event) => handleNisnChange(event.target.value.replace(/\D/g, ""))} className={INPUT_CLASS} />
                  </Field>

                  <Field label="NIS" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Otomatis samakan NISN" : "Nomor Induk Siswa"}>
                    <input
                      required={modeInput === "manual"}
                      inputMode="numeric"
                      placeholder="Otomatis mengikuti NISN jika kosong"
                      value={form.nis}
                      onChange={(event) => {
                        setNisManualEdited(true);
                        setForm({ ...form, nis: event.target.value.replace(/\D/g, "") });
                      }}
                      className={INPUT_CLASS}
                    />
                  </Field>

                  <Field label="Password Awal" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Otomatis" : undefined}>
                    <div className="flex gap-2">
                      <div className="relative min-w-0 flex-1">
                        <input required={modeInput === "manual"} type={showPassword ? "text" : "password"} autoComplete="new-password" placeholder="Password akun siswa" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} className={`${INPUT_CLASS} pr-12`} />
                        <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"} className="absolute inset-y-0 right-2 flex w-9 items-center justify-center rounded-lg text-[#A87594] transition hover:bg-[#FCF1F6] hover:text-[#752454]">
                          <EyeIcon visible={showPassword} />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, password: generateReadablePassword("SW") })}
                        className="shrink-0 rounded-xl border border-[#E8D3E0] px-3 text-xs font-semibold text-[#7B285F] hover:bg-[#FFF0F6]"
                      >
                        Acak
                      </button>
                    </div>
                  </Field>

                  <Field label="Status Akun" required>
                    <select required value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className={INPUT_CLASS}>
                      <option value="Aktif">Aktif</option>
                      <option value="Tidak Aktif">Tidak Aktif</option>
                    </select>
                  </Field>
                </div>

                {modeInput === "otomatis" && (
                  <div className="mt-5 border-t border-[#F4E7EE] pt-4">
                    <button
                      type="button"
                      onClick={() => setShowOpsional((v) => !v)}
                      className="text-xs font-bold text-[#963D70] hover:underline"
                    >
                      {showOpsional ? "− Sembunyikan biodata tambahan" : "+ Isi telepon, jenis kelamin, email & alamat secara manual (opsional)"}
                    </button>
                  </div>
                )}

                {tampilkanDetailPribadi && (
                  <div className="mt-5 grid min-w-0 grid-cols-1 gap-x-6 gap-y-5 border-t border-[#F4E7EE] pt-5 md:grid-cols-2">
                    <Field label="Nomor Telepon" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Opsional" : undefined}>
                      <input required={modeInput === "manual"} type="tel" inputMode="tel" autoComplete="tel" placeholder="Contoh: 081234567890" value={form.noTelepon} onChange={(event) => setForm({ ...form, noTelepon: event.target.value.replace(/[^\d+]/g, "") })} className={INPUT_CLASS} />
                    </Field>
                    <Field label="Jenis Kelamin" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Opsional" : undefined}>
                      <select required={modeInput === "manual"} value={form.jenisKelamin} onChange={(event) => setForm({ ...form, jenisKelamin: event.target.value })} className={INPUT_CLASS}>
                        <option value="">Pilih jenis kelamin</option>
                        <option value="Laki-laki">Laki-laki</option>
                        <option value="Perempuan">Perempuan</option>
                      </select>
                    </Field>
                    <Field label="Email" hint="Opsional">
                      <input type="email" autoComplete="email" placeholder="Contoh: nama@email.com" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} className={INPUT_CLASS} />
                    </Field>
                    <div className="md:col-span-2 min-w-0">
                      <Field label="Alamat Lengkap" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Opsional" : undefined}>
                        <textarea required={modeInput === "manual"} rows={2} placeholder="Masukkan alamat lengkap siswa" value={form.alamat} onChange={(event) => setForm({ ...form, alamat: event.target.value })} className={`${INPUT_CLASS} min-h-[88px] resize-y leading-6`} />
                      </Field>
                    </div>
                  </div>
                )}
              </section>

              {/* 02: Kelas & Jurusan */}
              <section className="min-w-0 overflow-hidden rounded-3xl border border-[#F0DDE8] bg-white p-5 shadow-[0_10px_32px_rgba(91,31,75,0.055)] sm:p-6 lg:p-7">
                <SectionHeading
                  number="02"
                  title="Kelas & Jurusan"
                  description="Pilih kelas dari daftar (jurusan otomatis terisi), atau ketik nama kelas baru agar dibuat otomatis."
                  icon={<BookIcon />}
                />

                {!isLoadingKelas && kelasList.length === 0 && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-xs font-semibold text-amber-900">
                      Belum ada kelas terdaftar. Kamu bisa buat semua kelas standar SMK otomatis dalam 1 klik, atau ketik nama kelasnya di bawah (akan dibuat otomatis).
                    </p>
                    <button
                      type="button"
                      disabled={isSettingUpKelas}
                      onClick={setupKelasOtomatis}
                      className="rounded-xl bg-[#5B1F4B] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#7B285F] disabled:opacity-50"
                    >
                      {isSettingUpKelas ? "Membuat..." : "Buat Kelas Standar Otomatis"}
                    </button>
                  </div>
                )}

                <div className="grid min-w-0 grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2">
                  <Field label="Kelas" required>
                    {kelasList.length > 0 && !ketikKelasManual ? (
                      <div className="space-y-1.5">
                        <select
                          required
                          value={form.kelas}
                          onChange={(event) => handleKelasInput(event.target.value)}
                          className={INPUT_CLASS}
                        >
                          <option value="">Pilih kelas</option>
                          {kelasList.map((k) => (
                            <option key={k._id} value={k.namaKelas}>
                              {k.namaKelas} ({k.jurusan})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => setKetikKelasManual(true)}
                          className="text-[11px] font-semibold text-[#963D70] hover:underline"
                        >
                          Kelas belum ada di daftar? Ketik kelas baru (dibuat otomatis)
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <input
                          required
                          placeholder="Contoh: X PPLG 1"
                          value={form.kelas}
                          onChange={(event) => handleKelasInput(event.target.value)}
                          className={INPUT_CLASS}
                        />
                        {kelasList.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setKetikKelasManual(false)}
                            className="text-[11px] font-semibold text-[#963D70] hover:underline"
                          >
                            &larr; Pilih dari daftar kelas yang sudah ada
                          </button>
                        )}
                      </div>
                    )}
                  </Field>

                  <Field
                    label="Jurusan"
                    required={modeInput === "manual"}
                    hint={modeInput === "otomatis" ? "Otomatis dari kelas" : undefined}
                  >
                    <input
                      required={modeInput === "manual"}
                      placeholder="Contoh: PPLG (terisi otomatis)"
                      value={form.jurusan}
                      onChange={(event) => setForm({ ...form, jurusan: event.target.value.toUpperCase() })}
                      className={INPUT_CLASS}
                    />
                  </Field>
                </div>
              </section>

              <footer className="flex w-full min-w-0 max-w-full flex-col gap-4 overflow-hidden rounded-3xl border border-[#F0DDE8] bg-white p-4 shadow-[0_10px_32px_rgba(91,31,75,0.05)] sm:flex-row sm:items-center sm:justify-between sm:p-5 sm:px-7">
                <p className="min-w-0 break-words text-xs leading-5 text-[#A4879A] [overflow-wrap:anywhere]">
                  <span className="font-bold text-[#D95A91]">*</span>{" "}
                  {modeInput === "otomatis"
                    ? "Mode Cepat: cukup isi Nama, NISN, dan Kelas, sisanya otomatis."
                    : "Kolom bertanda bintang wajib diisi."}
                </p>
                <div className="flex min-w-0 flex-col-reverse gap-3 sm:flex-row sm:shrink-0">
                  <button type="button" onClick={() => router.push("/admin#kelas-siswa")} disabled={isSubmitting} className="whitespace-nowrap rounded-xl border border-[#E8D3E0] bg-white px-6 py-3 text-sm font-semibold text-[#80516E] transition hover:bg-[#FBF2F7] disabled:cursor-not-allowed disabled:opacity-50">
                    Batal
                  </button>
                  <button type="submit" disabled={isSubmitting} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#702653] to-[#A53D78] px-7 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(123,40,95,0.2)] transition hover:-translate-y-0.5 hover:from-[#61204A] hover:to-[#923267] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">
                    {isSubmitting ? "Menyimpan..." : "Simpan Siswa"}
                    {!isSubmitting && <ArrowIcon />}
                  </button>
                </div>
              </footer>
            </div>
          </form>
        )}
      </div>
      {showImport && (
        <ImportUsersModal
          role="siswa"
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            muatKelas();
          }}
        />
      )}
    </main>
  );
}

function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 max-w-full">
      <label className={LABEL_CLASS}>
        <span className="break-words">{label}</span>{required && <span className="ml-1 text-[#D45A91]">*</span>}
        {hint && <span className="ml-2 font-normal text-[#B391A5]">({hint})</span>}
      </label>
      {children}
    </div>
  );
}

function SectionHeading({ number, title, description, icon }: { number: string; title: string; description: string; icon: ReactNode }) {
  return (
    <div className="mb-6 flex min-w-0 items-start gap-3 border-b border-[#F3E4EC] pb-5">
      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FCEAF2] text-[#9E3D73]">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <h2 className="break-words text-base font-extrabold text-[#5B1F4B] sm:text-lg">{title}</h2>
          <span className="rounded-md bg-[#FBF0F6] px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-[#B65A89]">{number}</span>
        </div>
        <p className="mt-1 break-words text-xs leading-5 text-[#A4879A] sm:text-sm">{description}</p>
      </div>
    </div>
  );
}

function UserIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="3.5" /><path d="M5 20c0-3.6 3-6 7-6s7 2.4 7 6" /></svg>;
}

function BookIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22.5z" /><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20" /><path d="M8 7h8M8 10h8" /></svg>;
}

function EyeIcon({ visible }: { visible: boolean }) {
  return visible ? (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4 9.5 7-.4 1.2-1.2 2.4-2.3 3.4M6.2 6.2C4.1 7.5 2.8 9.5 2.5 12c.6 2 2.2 4 4.8 5.4A10.5 10.5 0 0 0 12 19c1 0 2-.2 2.9-.5" /></svg>
  ) : (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12s3.4-7 9.5-7 9.5 7 9.5 7-3.4 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></svg>
  );
}

function ArrowIcon() {
  return <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>;
}
