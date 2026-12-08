"use client";

import { useState, type ChangeEvent } from "react";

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
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    total: number;
    inserted: number;
    skipped: number;
    errors: string[];
  } | null>(null);

  function unduhTemplate() {
    const content =
      role === "siswa"
        ? "nama,nisn,nis,kelas,jurusan,jenisKelamin,password,noTelepon,alamat\nBudi Santoso,0081234567,2024001,X PPLG 1,PPLG,Laki-laki,123456,081234567890,Depok\n"
        : "nama,email,nip,mataPelajaran,password,noTelepon,alamat\nSiti Rahma S.Pd,siti.rahma@sekolah.sch.id,198501012010012001,Pemrograman Web;Basis Data,123456,081234567891,Depok\n";
    const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `template-import-${role}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    setError("");
    setResult(null);
  }

  async function handleImport() {
    if (!file) {
      setError("Pilih file .csv atau .xlsx terlebih dahulu.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("role", role);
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

  return (
    <div className="fixed inset-0 bg-[#32112B]/45 flex items-center justify-center px-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold text-[#5B1F4B] text-lg">
            Import Massal {role === "siswa" ? "Siswa" : "Guru"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-[#B99EAF] hover:text-[#8A7182] text-xl leading-none"
          >
            &times;
          </button>
        </div>

        <p className="text-xs text-[#8A7182] mb-3 leading-relaxed">
          Unggah file <strong>.csv</strong> atau <strong>.xlsx</strong> berisi daftar akun{" "}
          {role === "siswa"
            ? "siswa (kolom wajib: nama, nisn, kelas)"
            : "guru (kolom wajib: nama, email)"}
          . Password default adalah <code>123456</code> jika kolom password dikosongkan.
        </p>

        <button
          type="button"
          onClick={unduhTemplate}
          className="mb-4 text-xs font-semibold text-[#D94383] underline hover:text-[#5B1F4B] cursor-pointer"
        >
          Unduh Template CSV ({role})
        </button>

        <label className="block px-4 py-4 rounded-xl border border-dashed border-[#D9A9C4] bg-[#FFF9FC] text-center text-xs text-[#59234F] cursor-pointer hover:bg-[#FFF0F6] transition mb-4">
          <span className="font-bold">
            {file ? file.name : "Klik untuk pilih file .csv atau .xlsx (maks 5MB)"}
          </span>
          <input
            type="file"
            accept=".csv,.xlsx"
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
