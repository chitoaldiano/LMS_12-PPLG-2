"use client";

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import MapelPilih from "@/components/MapelPilih";
import ThemeToggle from "@/components/ThemeToggle";
import ImportUsersModal from "@/components/ImportUsersModal";
import PenugasanGuruPerMapel from "@/components/PenugasanGuruPerMapel";
import { verifyClientSession } from "@/lib/clientSession";
import { generateEmailFromName, generateReadablePassword } from "@/lib/adminHelpers";
import type { KelasItem, MataPelajaranItem } from "@/types/lms";

const INPUT_CLASS =
  "block w-full min-w-0 max-w-full rounded-xl border border-[#E9D5E1] bg-white px-4 py-3 text-sm text-[#4C3447] outline-none transition placeholder:text-[#B99EAF] hover:border-[#D9A9C4] focus:border-[#A53D78] focus:ring-4 focus:ring-[#D95A91]/10";

const LABEL_CLASS = "mb-2 block text-sm font-semibold text-[#5B1F4B]";

interface FormGuruState {
  nama: string;
  nip: string;
  mataPelajaran: string;
  noTelepon: string;
  jenisKelamin: string;
  alamat: string;
  email: string;
  password: string;
  status: string;
}

export default function TambahGuruPage() {
  const router = useRouter();

  const [modeInput, setModeInput] = useState<"otomatis" | "manual">("otomatis");
  const [showOpsional, setShowOpsional] = useState(false);

  const [mapelList, setMapelList] = useState<MataPelajaranItem[]>([]);
  const [daftarMapel, setDaftarMapel] = useState<string[]>([]);
  const [kelasList, setKelasList] = useState<KelasItem[]>([]);
  const [isLoadingMapel, setIsLoadingMapel] = useState(true);
  const [isSettingUpMapel, setIsSettingUpMapel] = useState(false);

  const [emailManualEdited, setEmailManualEdited] = useState(false);
  const [penugasanMap, setPenugasanMap] = useState<
    Record<string, { auto: boolean; kelas: string[] }>
  >({});
  const [waliKelasUntuk, setWaliKelasUntuk] = useState("");

  const [form, setForm] = useState<FormGuruState>(() => ({
    nama: "",
    nip: "",
    mataPelajaran: "",
    noTelepon: "",
    jenisKelamin: "",
    alamat: "",
    email: "",
    password: generateReadablePassword("GR"),
    status: "Aktif",
  }));

  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [fotoBase64, setFotoBase64] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(true);
  const [showImport, setShowImport] = useState(false);

  const [createdInfo, setCreatedInfo] = useState<{
    nama: string;
    email: string;
    password: string;
    mapel: string[];
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  async function muatDataMaster(aktifCheck = () => true) {
    try {
      const [resMapel, resKelas] = await Promise.all([
        fetch("/api/mapel"),
        fetch("/api/kelas"),
      ]);
      const [mapelJson, kelasJson] = await Promise.all([
        resMapel.json(),
        resKelas.json(),
      ]);
      if (!aktifCheck()) return;
      if (mapelJson.success && Array.isArray(mapelJson.data)) {
        setMapelList(mapelJson.data);
        setDaftarMapel(mapelJson.data.map((m: { nama: string }) => m.nama));
      }
      if (kelasJson.success && Array.isArray(kelasJson.data)) {
        setKelasList(kelasJson.data);
      }
    } catch {
      // Abaikan, form akan menampilkan info
    } finally {
      if (aktifCheck()) setIsLoadingMapel(false);
    }
  }

  useEffect(() => {
    let aktif = true;
    verifyClientSession("admin").then((u) => {
      if (aktif && !u) router.replace("/login");
    });
    muatDataMaster(() => aktif);
    return () => {
      aktif = false;
    };
  }, [router]);

  const selectedMapelArr = useMemo(
    () =>
      form.mataPelajaran
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [form.mataPelajaran]
  );

  async function setupMapelOtomatis() {
    setErrorMsg("");
    setIsSettingUpMapel(true);
    try {
      const res = await fetch("/api/admin/setup-otomatis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupKelas: false, setupMapel: true }),
      });
      const r = await res.json();
      if (!r.success) {
        setErrorMsg(r.message || "Gagal mengisi mata pelajaran otomatis");
      } else {
        await muatDataMaster();
      }
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server.");
    } finally {
      setIsSettingUpMapel(false);
    }
  }

  function handleNamaChange(val: string) {
    setForm((prev) => ({
      ...prev,
      nama: val,
      email:
        modeInput === "otomatis" && !emailManualEdited
          ? val.trim()
            ? generateEmailFromName(val)
            : ""
          : prev.email,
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
    const input = document.getElementById("foto-guru") as HTMLInputElement | null;
    if (input) input.value = "";
  }

  function resetFormTambahLagi() {
    setCreatedInfo(null);
    setCopiedCreds(false);
    setEmailManualEdited(false);
    setPenugasanMap({});
    setWaliKelasUntuk("");
    setFotoPreview(null);
    setFotoBase64("");
    setForm({
      nama: "",
      nip: "",
      mataPelajaran: "",
      noTelepon: "",
      jenisKelamin: "",
      alamat: "",
      email: "",
      password: generateReadablePassword("GR"),
      status: "Aktif",
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMsg("");

    if (!form.nama.trim()) {
      setErrorMsg("Nama lengkap guru wajib diisi.");
      return;
    }
    if (!form.mataPelajaran.trim()) {
      setErrorMsg("Pilih minimal satu mata pelajaran.");
      return;
    }
    if (modeInput === "manual" && !form.email.trim()) {
      setErrorMsg("Email login wajib diisi pada mode manual.");
      return;
    }

    setIsSubmitting(true);

    try {
      const mapelArr = form.mataPelajaran
        .split(",")
        .map((mapel) => mapel.trim())
        .filter(Boolean);

      const penugasanMapel = mapelArr.map((namaMapel) => {
        const entry = penugasanMap[namaMapel];
        return entry
          ? { mapel: namaMapel, kelas: entry.kelas, auto: entry.auto }
          : { mapel: namaMapel, kelas: [], auto: true };
      });

      const payload: Record<string, unknown> = {
        nama: form.nama.trim(),
        email: form.email.trim(),
        password: form.password.trim(),
        role: "guru",
        nip: form.nip.trim(),
        mataPelajaran: mapelArr,
        noTelepon: form.noTelepon.trim(),
        jenisKelamin: form.jenisKelamin,
        alamat: form.alamat.trim(),
        status: form.status,
        foto: fotoBase64,
        autoGenerateEmail: modeInput === "otomatis",
        autoGeneratePassword: modeInput === "otomatis",
        penugasanMapel,
      };

      if (waliKelasUntuk) {
        payload.waliKelasUntuk = waliKelasUntuk;
      }

      const response = await fetch("/api/users/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();

      if (!response.ok || !result.success) {
        setErrorMsg(result.message || "Gagal menambah guru. Periksa kembali data yang dimasukkan.");
        setIsSubmitting(false);
        return;
      }

      setCreatedInfo({
        nama: result.data?.nama || form.nama,
        email: result.meta?.loginIdentifier || result.data?.email || form.email,
        password: result.meta?.generatedPassword || form.password,
        mapel: result.data?.mataPelajaran || mapelArr,
      });
      setIsSubmitting(false);
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server. Periksa koneksi lalu coba lagi.");
      setIsSubmitting(false);
    }
  }

  const tampilkanDetailPribadi = modeInput === "manual" || showOpsional;

  return (
    <main className="min-h-screen w-full min-w-0 max-w-full overflow-x-hidden bg-[radial-gradient(circle_at_top_right,_#F8E5EF_0,_#FCF8FA_38%,_#F8F5F8_100%)] px-4 py-5 text-[#4C3447] sm:px-6 lg:px-8 lg:py-7">
      <div className="mx-auto w-full min-w-0 max-w-[1520px]">
        {/* Navigasi halaman */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => router.push("/admin#guru")}
            className="group inline-flex items-center gap-2 rounded-full border border-[#EAD7E3] bg-white px-4 py-2.5 text-sm font-semibold text-[#80516E] shadow-sm transition hover:border-[#D9A9C4] hover:bg-[#FFF9FC] hover:text-[#5B1F4B]"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 transition group-hover:-translate-x-0.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            Kembali ke Daftar Guru
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImport(true)}
              className="inline-flex items-center gap-2 rounded-full border border-[#EAD7E3] bg-white px-3.5 py-2 text-xs font-bold text-[#5B1F4B] shadow-sm transition hover:border-[#D9A9C4] hover:bg-[#FFF0F6]"
            >
              Import Excel / CSV
            </button>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#EAD7E3] bg-white/80 px-3.5 py-2 text-xs font-bold tracking-wide text-[#96527B]">
              <span className="h-2 w-2 rounded-full bg-[#D95A91]" />
              ADMINISTRASI GURU
            </div>
            <ThemeToggle />
          </div>
        </div>

        {/* Header */}
        <header className="relative mb-6 overflow-hidden rounded-3xl border border-[#EED8E5] bg-gradient-to-r from-[#FBEAF2] via-[#F8E4EE] to-[#F1D5E5] px-5 py-6 shadow-[0_8px_28px_rgba(91,31,75,0.05)] sm:px-7 lg:px-8">
          <div className="pointer-events-none absolute -right-12 -top-24 h-64 w-64 rounded-full border-[28px] border-white/30" />
          <div className="pointer-events-none absolute -bottom-28 right-44 h-56 w-56 rounded-full bg-white/25" />
          <div className="relative flex flex-col justify-between gap-4 md:flex-row md:items-center">
            <div className="min-w-0 max-w-3xl">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.2em] text-[#A84E7E]">Manajemen pengguna</p>
              <h1 className="text-2xl font-extrabold tracking-tight text-[#5B1F4B] sm:text-3xl">Tambah Guru Baru</h1>
              <p className="mt-2 max-w-2xl break-words text-sm leading-6 text-[#805D74] sm:text-base [overflow-wrap:anywhere]">
                Cukup isi nama dan mata pelajaran — email, password, serta kelas mengajar disiapkan otomatis. Mode manual tetap tersedia jika ingin mengisi lengkap.
              </p>
            </div>

            {/* Switch Mode Otomatis vs Manual */}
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
                  ? "Email, password & kelas mengajar otomatis diatur."
                  : "Semua data pribadi & akun diisi secara manual."}
              </p>
            </div>
          </div>
        </header>

        {errorMsg && (
          <div role="alert" className="mb-5 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm text-red-700 shadow-sm">
            <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4m0 4h.01" />
            </svg>
            <span>{errorMsg}</span>
          </div>
        )}

        {createdInfo ? (
          <div className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-[0_10px_32px_rgba(91,31,75,0.06)] sm:p-8">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  Berhasil Disimpan &amp; Disinkronkan
                </span>
                <h2 className="text-xl font-extrabold text-[#5B1F4B]">{createdInfo.nama}</h2>
                <p className="text-sm text-[#805D74]">
                  Akun guru sudah aktif dan terhubung ke mata pelajaran: <strong>{createdInfo.mapel.join(", ")}</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const text = `Akun LMS Guru\nNama: ${createdInfo.nama}\nEmail Login: ${createdInfo.email}\nPassword: ${createdInfo.password}`;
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
                <p className="text-xs text-[#8A7182]">Email Login</p>
                <p className="mt-0.5 font-mono text-sm font-bold text-[#5B1F4B] select-all">{createdInfo.email}</p>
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
                + Tambah Guru Lagi
              </button>
              <button
                type="button"
                onClick={() => router.push("/admin#guru")}
                className="rounded-xl border border-[#E8D3E0] bg-white px-5 py-2.5 text-sm font-semibold text-[#5B1F4B] transition hover:bg-[#FFF0F6]"
              >
                Lihat Daftar Guru &rarr;
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid w-full min-w-0 max-w-full grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(240px,280px)_minmax(0,1fr)] 2xl:grid-cols-[minmax(260px,310px)_minmax(0,1fr)]">
            {/* Panel foto profil */}
            <aside className="w-full min-w-0 max-w-full overflow-hidden rounded-3xl border border-[#F0DDE8] bg-white p-4 shadow-[0_10px_32px_rgba(91,31,75,0.06)] sm:p-5 xl:sticky xl:top-5">
              <div className="mb-4">
                <p className="mb-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#B65A89]">Profil pengajar</p>
                <h2 className="text-lg font-bold text-[#5B1F4B]">Foto Profil Guru</h2>
                <p className="mt-1 text-sm leading-5 text-[#A4879A]">Opsional — bisa diunggah nanti oleh guru.</p>
              </div>

              <label
                htmlFor="foto-guru"
                className="group relative mx-auto flex aspect-square w-full max-w-[230px] min-w-0 cursor-pointer items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed border-[#E5C6D8] bg-gradient-to-br from-[#FFF8FB] to-[#F8E8F1] transition hover:border-[#C66A98] hover:from-[#FDF0F6] hover:to-[#F4DFEA]"
              >
                {fotoPreview ? (
                  <img src={fotoPreview} alt="Preview foto guru" className="h-full w-full object-cover" />
                ) : (
                  <div className="flex flex-col items-center px-5 text-center">
                    <div className="mb-3 flex h-20 w-20 items-center justify-center rounded-full bg-white text-[#C17AA0] shadow-sm ring-8 ring-white/50">
                      <svg viewBox="0 0 24 24" className="h-11 w-11" fill="currentColor">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 21c0-4 3.5-7 8-7s8 3 8 7" />
                      </svg>
                    </div>
                    <span className="text-sm font-bold text-[#75405F]">Pilih foto guru</span>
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
              <input id="foto-guru" type="file" accept="image/jpeg,image/png" onChange={handleUploadFoto} className="sr-only" />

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
            <div className="w-full min-w-0 max-w-full space-y-5">
              {/* 01: Identitas & Akun Inti */}
              <section className="w-full min-w-0 max-w-full rounded-3xl border border-[#F0DDE8] bg-white p-4 shadow-[0_10px_32px_rgba(91,31,75,0.055)] sm:p-6 lg:p-7">
                <SectionHeading
                  number="01"
                  title="Identitas & Akun Login"
                  description={
                    modeInput === "otomatis"
                      ? "Cukup ketik nama guru, email & password otomatis disiapkan (bisa diubah manual)."
                      : "Lengkapi identitas dan kredensial login guru."
                  }
                  icon={<UserIcon />}
                />

                <div className="grid w-full min-w-0 max-w-full gap-x-6 gap-y-5 md:grid-cols-2">
                  <div className="md:col-span-2">
                    <Field label="Nama Lengkap" required>
                      <input
                        required
                        autoComplete="name"
                        placeholder="Contoh: Siti Rahma, S.Pd"
                        value={form.nama}
                        onChange={(event) => handleNamaChange(event.target.value)}
                        className={INPUT_CLASS}
                      />
                    </Field>
                  </div>

                  <Field
                    label="Email Login"
                    required={modeInput === "manual"}
                    hint={modeInput === "otomatis" ? "Otomatis dari nama" : "Wajib"}
                  >
                    <div className="flex gap-2">
                      <input
                        required={modeInput === "manual"}
                        type="email"
                        autoComplete="email"
                        placeholder="nama.guru@sekolah.sch.id"
                        value={form.email}
                        onChange={(event) => {
                          setEmailManualEdited(true);
                          setForm({ ...form, email: event.target.value });
                        }}
                        className={INPUT_CLASS}
                      />
                      {modeInput === "otomatis" && emailManualEdited && (
                        <button
                          type="button"
                          onClick={() => {
                            setEmailManualEdited(false);
                            setForm((prev) => ({
                              ...prev,
                              email: prev.nama.trim() ? generateEmailFromName(prev.nama) : "",
                            }));
                          }}
                          className="shrink-0 rounded-xl border border-[#E8D3E0] px-3 text-xs font-semibold text-[#7B285F] hover:bg-[#FFF0F6]"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                  </Field>

                  <Field
                    label="Password Awal"
                    required={modeInput === "manual"}
                    hint={modeInput === "otomatis" ? "Otomatis" : "Wajib"}
                  >
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <input
                          required={modeInput === "manual"}
                          type={showPassword ? "text" : "password"}
                          autoComplete="new-password"
                          placeholder="Password akun guru"
                          value={form.password}
                          onChange={(event) => setForm({ ...form, password: event.target.value })}
                          className={`${INPUT_CLASS} pr-12`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((value) => !value)}
                          aria-label={showPassword ? "Sembunyikan password" : "Tampilkan password"}
                          className="absolute inset-y-0 right-0 flex items-center px-4 text-[#A4879A] transition hover:text-[#7B285F]"
                        >
                          {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, password: generateReadablePassword("GR") })}
                        className="shrink-0 rounded-xl border border-[#E8D3E0] px-3 text-xs font-semibold text-[#7B285F] hover:bg-[#FFF0F6]"
                        title="Buat password otomatis baru"
                      >
                        Acak
                      </button>
                    </div>
                  </Field>
                </div>

                {/* Toggle detail pribadi opsional saat Mode Cepat */}
                {modeInput === "otomatis" && (
                  <div className="mt-5 border-t border-[#F4E7EE] pt-4">
                    <button
                      type="button"
                      onClick={() => setShowOpsional((v) => !v)}
                      className="text-xs font-bold text-[#963D70] hover:underline"
                    >
                      {showOpsional ? "− Sembunyikan data pribadi tambahan" : "+ Isi NIP, telepon, jenis kelamin & alamat secara manual (opsional)"}
                    </button>
                  </div>
                )}

                {tampilkanDetailPribadi && (
                  <div className="mt-5 grid w-full min-w-0 max-w-full gap-x-6 gap-y-5 border-t border-[#F4E7EE] pt-5 md:grid-cols-2">
                    <Field label="NIP" hint="Opsional">
                      <input inputMode="numeric" placeholder="Masukkan NIP guru (angka)" value={form.nip} onChange={(event) => setForm({ ...form, nip: event.target.value.replace(/\D/g, "") })} className={INPUT_CLASS} />
                    </Field>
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
                    <Field label="Status Akun" required>
                      <select required value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className={INPUT_CLASS}>
                        <option value="Aktif">Aktif</option>
                        <option value="Tidak Aktif">Tidak Aktif</option>
                      </select>
                    </Field>
                    <div className="md:col-span-2">
                      <Field label="Alamat Lengkap" required={modeInput === "manual"} hint={modeInput === "otomatis" ? "Opsional" : undefined}>
                        <textarea required={modeInput === "manual"} rows={2} placeholder="Masukkan alamat lengkap guru" value={form.alamat} onChange={(event) => setForm({ ...form, alamat: event.target.value })} className={`${INPUT_CLASS} min-h-[88px] resize-y`} />
                      </Field>
                    </div>
                  </div>
                )}
              </section>

              {/* 02: Akademik & Kelas Mengajar Terintegrasi */}
              <section className="w-full min-w-0 max-w-full rounded-3xl border border-[#F0DDE8] bg-white p-4 shadow-[0_10px_32px_rgba(91,31,75,0.055)] sm:p-6 lg:p-7">
                <SectionHeading
                  number="02"
                  title="Mata Pelajaran & Penugasan Kelas"
                  description="Pilih mata pelajaran — sistem otomatis menghubungkan guru ke kelas mengajar (bisa juga pilih manual)."
                  icon={<BookIcon />}
                />

                {!isLoadingMapel && daftarMapel.length === 0 && (
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-xs font-semibold text-amber-900">
                      Daftar mata pelajaran masih kosong. Isi otomatis dari katalog SMK dengan 1 klik!
                    </p>
                    <button
                      type="button"
                      disabled={isSettingUpMapel}
                      onClick={setupMapelOtomatis}
                      className="rounded-xl bg-[#5B1F4B] px-3.5 py-2 text-xs font-bold text-white transition hover:bg-[#7B285F] disabled:opacity-50"
                    >
                      {isSettingUpMapel ? "Membuat..." : "Isi Mapel Standar Otomatis"}
                    </button>
                  </div>
                )}

                <Field label="Mata Pelajaran yang Diampu" required>
                  <div className="w-full min-w-0 max-w-full rounded-xl border border-[#E9D5E1] bg-white p-2 [overflow-wrap:anywhere] transition focus-within:border-[#A53D78] focus-within:ring-4 focus-within:ring-[#D95A91]/10 [&_*]:max-w-full [&_input]:min-w-0 [&_input]:w-full [&_button]:whitespace-normal [&_button]:break-words">
                    <MapelPilih value={form.mataPelajaran} onChange={(value) => setForm({ ...form, mataPelajaran: value })} daftar={daftarMapel} items={mapelList} />
                  </div>
                </Field>

                {/* Pengaturan kelas mengajar per mata pelajaran */}
                <div className="mt-5 space-y-4">
                  <div>
                    <p className="text-sm font-bold text-[#5B1F4B]">Kelas Mengajar per Mata Pelajaran</p>
                    <p className="text-xs text-[#8A7182]">
                      Tiap mata pelajaran bisa punya kelas dan jurusan yang berbeda-beda (contoh: Matematika hanya untuk PPLG X–XII, atau Mapel A di TJKT &amp; Mapel B di PPLG).
                    </p>
                  </div>

                  <PenugasanGuruPerMapel
                    selectedMapelNames={selectedMapelArr}
                    mapelList={mapelList}
                    kelasList={kelasList}
                    value={penugasanMap}
                    onChange={setPenugasanMap}
                  />

                  {kelasList.length > 0 && (
                    <div className="pt-3 border-t border-[#F0DDE8]">
                      <Field label="Jadikan Wali Kelas" hint="Opsional">
                        <select
                          value={waliKelasUntuk}
                          onChange={(e) => setWaliKelasUntuk(e.target.value)}
                          className={INPUT_CLASS}
                        >
                          <option value="">Tidak dijadikan wali kelas</option>
                          {kelasList.map((k) => (
                            <option key={k._id} value={k._id}>
                              {k.namaKelas} ({k.jurusan})
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                  )}
                </div>
              </section>

              {/* Footer form */}
              <footer className="flex w-full min-w-0 max-w-full flex-col gap-4 overflow-hidden rounded-3xl border border-[#F0DDE8] bg-white p-4 shadow-[0_10px_32px_rgba(91,31,75,0.05)] sm:flex-row sm:items-center sm:justify-between sm:p-5 sm:px-7">
                <p className="min-w-0 break-words text-xs leading-5 text-[#A4879A] [overflow-wrap:anywhere]">
                  <span className="font-bold text-[#D95A91]">*</span>{" "}
                  {modeInput === "otomatis"
                    ? "Mode Cepat: cukup isi Nama & Mata Pelajaran, sisanya otomatis."
                    : "Kolom bertanda bintang wajib diisi."}
                </p>
                <div className="flex min-w-0 flex-col-reverse gap-3 sm:flex-row sm:shrink-0">
                  <button type="button" onClick={() => router.push("/admin#guru")} disabled={isSubmitting} className="whitespace-nowrap rounded-xl border border-[#E8D3E0] bg-white px-6 py-3 text-sm font-semibold text-[#80516E] transition hover:bg-[#FBF2F7] disabled:cursor-not-allowed disabled:opacity-50">
                    Batal
                  </button>
                  <button type="submit" disabled={isSubmitting} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-[#702653] to-[#A53D78] px-7 py-3 text-sm font-bold text-white shadow-[0_8px_18px_rgba(123,40,95,0.2)] transition hover:-translate-y-0.5 hover:from-[#61204A] hover:to-[#923267] disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0">
                    {isSubmitting ? "Menyimpan..." : "Simpan Guru"}
                    {!isSubmitting && (
                      <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14m-6-6 6 6-6 6" /></svg>
                    )}
                  </button>
                </div>
              </footer>
            </div>
          </form>
        )}
      </div>
      {showImport && (
        <ImportUsersModal
          role="guru"
          onClose={() => setShowImport(false)}
          onSuccess={() => {
            muatDataMaster();
          }}
        />
      )}
    </main>
  );
}

function SectionHeading({
  number,
  title,
  description,
  icon,
}: {
  number: string;
  title: string;
  description: string;
  icon: ReactNode;
}) {
  return (
    <div className="mb-6 flex w-full min-w-0 max-w-full items-start gap-3 border-b border-[#F4E7EE] pb-4">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FCEAF2] text-[#9C3D72]">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 break-words text-base font-bold text-[#5B1F4B] sm:text-lg [overflow-wrap:anywhere]">{title}</h2>
          <span className="rounded-full bg-[#FBF0F6] px-2.5 py-1 text-[10px] font-bold tracking-wide text-[#B45B89]">{number}</span>
        </div>
        <p className="mt-1 break-words text-sm leading-5 text-[#A4879A] [overflow-wrap:anywhere]">{description}</p>
      </div>
    </div>
  );
}

function Field({
  label,
  required = false,
  hint,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="w-full min-w-0 max-w-full">
      <label className={`${LABEL_CLASS} break-words [overflow-wrap:anywhere]`}>
        {label} {required && <span className="text-[#D95A91]">*</span>}
        {hint && <span className="ml-1.5 text-xs font-normal text-[#B99EAF]">({hint})</span>}
      </label>
      <div className="w-full min-w-0 max-w-full">{children}</div>
    </div>
  );
}

function UserIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></svg>;
}

function BookIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 5.5v16M8 7h8M8 11h8" /></svg>;
}

function EyeIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2.5 12s3.5-7 9.5-7 9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7Z" /><circle cx="12" cy="12" r="3" /></svg>;
}

function EyeOffIcon() {
  return <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c5 0 8.5 4.5 9.5 7-.4 1-1.2 2.1-2.3 3.1M6.2 6.2C3.8 7.7 2.8 10 2.5 12c.5 1.2 1.5 2.7 3.5 4a10.6 10.6 0 0 0 6 2c1 0 2-.2 2.8-.5" /></svg>;
}
