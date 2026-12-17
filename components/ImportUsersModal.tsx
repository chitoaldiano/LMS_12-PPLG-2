"use client";

import { useState, type ChangeEvent } from "react";

const FORMAT_KOLOM = {
  siswa: [
    { nama: "Nama Lengkap", ket: "Wajib", contoh: "Budi Santoso" },
    { nama: "NISN", ket: "Wajib", contoh: "0081234567" },
    { nama: "Kelas", ket: "Wajib", contoh: "X PPLG 1" },
    { nama: "NIS", ket: "Otomatis", contoh: "Ikut NISN jika kosong" },
    { nama: "Jurusan", ket: "Otomatis", contoh: "Ikut Kelas jika kosong" },
    { nama: "Jenis Kelamin", ket: "Opsional", contoh: "Laki-laki / Perempuan" },
    { nama: "No. Telepon", ket: "Opsional", contoh: "081234567890" },
    { nama: "Alamat", ket: "Opsional", contoh: "Depok" },
    { nama: "Password", ket: "Otomatis", contoh: "Ikut password default" },
  ],
  guru: [
    { nama: "Nama Lengkap", ket: "Wajib", contoh: "Siti Rahma, S.Pd" },
    { nama: "Email Login", ket: "Otomatis", contoh: "Dibuat dari nama jika kosong" },
    { nama: "Mata Pelajaran", ket: "Disarankan", contoh: "Matematika; Informatika" },
    { nama: "Kelas Mengajar", ket: "Otomatis", contoh: "Cocok jurusan jika kosong" },
    { nama: "NIP", ket: "Opsional", contoh: "198501012010012001" },
    { nama: "Jenis Kelamin", ket: "Opsional", contoh: "Laki-laki / Perempuan" },
    { nama: "No. Telepon", ket: "Opsional", contoh: "081234567891" },
    { nama: "Alamat", ket: "Opsional", contoh: "Depok" },
    { nama: "Password", ket: "Otomatis", contoh: "Ikut password default" },
  ],
};

export default function ImportUsersModal({
  role,
  onClose,
  onSuccess,
}: {
  role: "siswa" | "guru";
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState<"xlsx" | "csv" | null>(null);
  const [error, setError] = useState("");
  const [defaultPassword, setDefaultPassword] = useState("123456");
  const [autoCreateKelas, setAutoCreateKelas] = useState(true);
  const [autoGenerateEmail, setAutoGenerateEmail] = useState(true);
  const [autoAssignKelas, setAutoAssignKelas] = useState(true);

  const [result, setResult] = useState<{
    total: number;
    inserted: number;
    skipped: number;
    createdClasses?: number;
    generatedEmails?: number;
    errors: string[];
  } | null>(null);

  async function unduhTemplate(format: "xlsx" | "csv") {
    setError("");
    setDownloadingTpl(format);
    try {
      const res = await fetch(`/api/users/import/template?role=${role}&format=${format}`);
      if (!res.ok) {
        setError("Gagal mengunduh template.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `template-import-${role}.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      setError("Tidak bisa mengunduh template dari server.");
    } finally {
      setDownloadingTpl(null);
    }
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setError("");
    setResult(null);
  }

  async function handleImport() {
    if (!file) {
      setError("Pilih file .xlsx atau .csv terlebih dahulu.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("role", role);
      fd.append("defaultPassword", defaultPassword.trim() || "123456");
      fd.append("autoCreateKelas", String(autoCreateKelas));
      fd.append("autoGenerateEmail", String(autoGenerateEmail));
      fd.append("autoAssignKelas", String(autoAssignKelas));

      const res = await fetch("/api/users/import", {
        method: "POST",
        body: fd,
      });
      const r = await res.json();
      if (!r.success) {
        setError(r.message || "Gagal mengimpor data.");
      } else {
        setResult(r.data);
        if (r.data?.inserted > 0) onSuccess();
      }
    } catch {
      setError("Tidak bisa terhubung ke server.");
    } finally {
      setUploading(false);
    }
  }

  const kolomList = FORMAT_KOLOM[role];

  return (
    <div className="fixed inset-0 bg-[#32112B]/45 flex items-center justify-center px-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-2xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-[#F0DDE8]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-[#5B1F4B] text-lg">
              Import Massal {role === "siswa" ? "Siswa" : "Guru"}
            </h3>
            <p className="text-xs text-[#8A7182] mt-0.5">
              Gunakan template Excel (.xlsx) resmi agar tabel rapi dan angka 0 di awal NISN/NIP/HP tidak hilang.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#B99EAF] hover:text-[#8A7182] text-2xl leading-none"
          >
            &times;
          </button>
        </div>

        {/* Tombol Unduh Template Resmi */}
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={downloadingTpl !== null}
            onClick={() => unduhTemplate("xlsx")}
            className="px-3.5 py-2 rounded-xl bg-[#5B1F4B] text-white text-xs font-bold hover:bg-[#7B285F] transition disabled:opacity-50 cursor-pointer"
          >
            {downloadingTpl === "xlsx" ? "Menyiapkan..." : `Unduh Template Excel (.xlsx) — Rapi`}
          </button>
          <button
            type="button"
            disabled={downloadingTpl !== null}
            onClick={() => unduhTemplate("csv")}
            className="px-3.5 py-2 rounded-xl border border-[#E8D5E1] text-[#5B1F4B] text-xs font-semibold hover:bg-[#FFF0F6] transition disabled:opacity-50 cursor-pointer"
          >
            {downloadingTpl === "csv" ? "Menyiapkan..." : `Unduh Template CSV`}
          </button>
        </div>

        {/* Tabel Format Kolom */}
        <div className="mb-4 rounded-xl border border-[#F0DDE8] overflow-hidden">
          <div className="bg-[#FFF9FC] px-3.5 py-2 border-b border-[#F0DDE8] flex items-center justify-between">
            <span className="text-xs font-bold text-[#5B1F4B]">Format Kolom Resmi ({role === "siswa" ? "Siswa" : "Guru"})</span>
            <span className="text-[11px] text-[#8A7182]">Header rapi &amp; otomatis dikenali</span>
          </div>
          <div className="max-h-40 overflow-y-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-[#8A7182] border-b border-[#F4E7EE] bg-white">
                  <th className="px-3 py-1.5 font-semibold">Nama Kolom</th>
                  <th className="px-3 py-1.5 font-semibold">Sifat</th>
                  <th className="px-3 py-1.5 font-semibold">Contoh / Keterangan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F8EDF3]">
                {kolomList.map((k) => (
                  <tr key={k.nama}>
                    <td className="px-3 py-1.5 font-semibold text-[#5B1F4B]">{k.nama}</td>
                    <td className="px-3 py-1.5">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          k.ket === "Wajib"
                            ? "bg-[#FCEAF2] text-[#963D70]"
                            : k.ket === "Otomatis"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-gray-100 text-gray-600"
                        }`}
                      >
                        {k.ket}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 text-[#8A7182]">{k.contoh}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Pengaturan Otomatis */}
        <div className="mb-4 rounded-xl border border-[#F0DDE8] bg-[#FFF9FC] p-3.5 space-y-2 text-xs">
          <p className="font-bold text-[#5B1F4B]">Otomatisasi saat Import</p>
          {role === "siswa" ? (
            <label className="flex items-start gap-2 cursor-pointer text-[#4C3447]">
              <input
                type="checkbox"
                checked={autoCreateKelas}
                onChange={(e) => setAutoCreateKelas(e.target.checked)}
                className="mt-0.5 accent-[#5B1F4B]"
              />
              <span>
                Otomatis buatkan data <strong>Kelas</strong> &amp; deteksi jurusan jika nama kelas di file belum ada di sistem
              </span>
            </label>
          ) : (
            <>
              <label className="flex items-start gap-2 cursor-pointer text-[#4C3447]">
                <input
                  type="checkbox"
                  checked={autoGenerateEmail}
                  onChange={(e) => setAutoGenerateEmail(e.target.checked)}
                  className="mt-0.5 accent-[#5B1F4B]"
                />
                <span>
                  Otomatis buatkan <strong>Email login</strong> dari nama guru jika kolom email kosong
                </span>
              </label>
              <label className="flex items-start gap-2 cursor-pointer text-[#4C3447]">
                <input
                  type="checkbox"
                  checked={autoAssignKelas}
                  onChange={(e) => setAutoAssignKelas(e.target.checked)}
                  className="mt-0.5 accent-[#5B1F4B]"
                />
                <span>
                  Otomatis pasangkan guru ke <strong>kelas yang sesuai jurusan mapelnya</strong> (jika kolom kelas kosong)
                </span>
              </label>
            </>
          )}
          <div className="pt-1 flex items-center justify-between gap-3">
            <span className="text-[#8A7182]">Password default jika kosong:</span>
            <input
              type="text"
              value={defaultPassword}
              onChange={(e) => setDefaultPassword(e.target.value)}
              className="w-32 rounded-lg border border-[#E8D5E1] bg-white px-2.5 py-1 text-xs font-semibold text-[#5B1F4B]"
            />
          </div>
        </div>

        <label className="block px-4 py-4 rounded-xl border border-dashed border-[#D9A9C4] bg-[#FFF9FC] text-center text-xs text-[#59234F] cursor-pointer hover:bg-[#FFF0F6] transition mb-4">
          <span className="font-bold">
            {file ? file.name : "Klik untuk pilih file .xlsx atau .csv (maks 5MB)"}
          </span>
          <input
            type="file"
            accept=".xlsx,.csv"
            onChange={handleFileChange}
            className="hidden"
          />
        </label>

        {error && (
          <div className="mb-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}

        {result && (
          <div className="mb-4 p-3.5 rounded-xl border border-[#F0DDE8] bg-[#FFF9FC] text-xs space-y-1.5">
            <p className="font-bold text-[#5B1F4B]">
              Hasil Import: {result.inserted} berhasil, {result.skipped} dilewati (dari {result.total} baris)
            </p>
            {(result.createdClasses ?? 0) > 0 && (
              <p className="text-emerald-700 font-semibold">
                {result.createdClasses} kelas baru otomatis dibuatkan.
              </p>
            )}
            {(result.generatedEmails ?? 0) > 0 && (
              <p className="text-emerald-700 font-semibold">
                {result.generatedEmails} email login guru otomatis dibuatkan.
              </p>
            )}
            {result.errors.length > 0 && (
              <ul className="list-disc list-inside text-red-600 space-y-0.5 max-h-28 overflow-y-auto">
                {result.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-[#E8D5E1] text-sm font-medium text-[#4C3447]"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={uploading || !file}
            className="flex-1 py-2.5 rounded-lg bg-[#5B1F4B] text-white text-sm font-semibold hover:bg-[#D95A91] hover:text-[#5B1F4B] transition disabled:opacity-50"
          >
            {uploading ? "Mengimpor..." : "Mulai Import"}
          </button>
        </div>
      </div>
    </div>
  );
}
