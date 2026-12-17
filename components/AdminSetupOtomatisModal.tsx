"use client";

import { useState } from "react";
import { JURUSAN_SEKOLAH } from "@/lib/mapelCatalog";

export default function AdminSetupOtomatisModal({
  kelasCount,
  mapelCount,
  onClose,
  onSuccess,
}: {
  kelasCount: number;
  mapelCount: number;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [setupKelas, setSetupKelas] = useState(true);
  const [setupMapel, setSetupMapel] = useState(true);
  const [rombelPerJurusan, setRombelPerJurusan] = useState(2);
  const [sertakanPlus, setSertakanPlus] = useState(true);
  const [tahunAjaran, setTahunAjaran] = useState("2026/2027");
  const [kkmDefault, setKkmDefault] = useState(75);
  const [jurusanList, setJurusanList] = useState<string[]>([...JURUSAN_SEKOLAH]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{
    kelasCreated: number;
    kelasSkipped: number;
    mapelCreated: number;
    mapelSkipped: number;
  } | null>(null);

  function toggleJurusan(j: string) {
    setJurusanList((prev) =>
      prev.includes(j) ? (prev.length > 1 ? prev.filter((x) => x !== j) : prev) : [...prev, j]
    );
  }

  async function jalankanSetup() {
    if (!setupKelas && !setupMapel) {
      setError("Pilih minimal Kelas atau Mata Pelajaran untuk disiapkan.");
      return;
    }
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/setup-otomatis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          setupKelas,
          setupMapel,
          rombelPerJurusan,
          sertakanPlus,
          tahunAjaran,
          kkmDefault,
          jurusanList,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Gagal menjalankan setup otomatis");
      } else {
        setResult(json.data);
        onSuccess();
      }
    } catch {
      setError("Tidak bisa terhubung ke server.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-[#32112B]/45 flex items-center justify-center px-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-xl p-6 max-h-[90vh] overflow-y-auto shadow-2xl border border-[#F0DDE8]">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="font-bold text-[#5B1F4B] text-lg">Setup Otomatis Sekolah</h3>
            <p className="text-xs text-[#8A7182] mt-0.5">
              Buat struktur kelas &amp; katalog mata pelajaran otomatis tanpa input satu-satu. Data yang sudah ada aman (tidak didobel).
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

        <div className="mb-4 grid grid-cols-2 gap-3 rounded-xl border border-[#F0DDE8] bg-[#FFF9FC] p-3 text-xs">
          <div>
            <span className="text-[#8A7182]">Kelas saat ini:</span>{" "}
            <strong className="text-[#5B1F4B]">{kelasCount} kelas</strong>
          </div>
          <div>
            <span className="text-[#8A7182]">Mapel saat ini:</span>{" "}
            <strong className="text-[#5B1F4B]">{mapelCount} mapel</strong>
          </div>
        </div>

        <div className="space-y-4 text-sm">
          <div className="space-y-2">
            <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-[#5B1F4B]">
              <input
                type="checkbox"
                checked={setupKelas}
                onChange={(e) => setSetupKelas(e.target.checked)}
                className="accent-[#5B1F4B]"
              />
              <span>Buat Daftar Kelas Standar (Tingkat X, XI, XII)</span>
            </label>
            {setupKelas && (
              <div className="pl-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div>
                  <label className="block text-[#8A7182] mb-1">Rombel / Jurusan</label>
                  <select
                    value={rombelPerJurusan}
                    onChange={(e) => setRombelPerJurusan(Number(e.target.value))}
                    className="w-full rounded-lg border border-[#E8D5E1] px-2.5 py-1.5 text-[#4C3447]"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <option key={n} value={n}>{n} rombel</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[#8A7182] mb-1">Tahun Ajaran</label>
                  <input
                    value={tahunAjaran}
                    onChange={(e) => setTahunAjaran(e.target.value)}
                    className="w-full rounded-lg border border-[#E8D5E1] px-2.5 py-1.5 text-[#4C3447]"
                  />
                </div>
                <label className="flex items-center gap-2 pt-5 cursor-pointer text-[#4C3447]">
                  <input
                    type="checkbox"
                    checked={sertakanPlus}
                    onChange={(e) => setSertakanPlus(e.target.checked)}
                    className="accent-[#5B1F4B]"
                  />
                  <span>Sertakan kelas Plus</span>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2 border-t border-[#F4E7EE] pt-3">
            <label className="flex items-center gap-2.5 cursor-pointer font-semibold text-[#5B1F4B]">
              <input
                type="checkbox"
                checked={setupMapel}
                onChange={(e) => setSetupMapel(e.target.checked)}
                className="accent-[#5B1F4B]"
              />
              <span>Isi Mata Pelajaran Resmi (Umum &amp; Kejuruan)</span>
            </label>
            {setupMapel && (
              <div className="pl-6 flex items-center gap-3 text-xs">
                <span className="text-[#8A7182]">KKM Default:</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={kkmDefault}
                  onChange={(e) => setKkmDefault(Number(e.target.value))}
                  className="w-20 rounded-lg border border-[#E8D5E1] px-2.5 py-1 text-[#4C3447]"
                />
              </div>
            )}
          </div>

          <div className="border-t border-[#F4E7EE] pt-3">
            <p className="text-xs font-bold text-[#5B1F4B] mb-2">Jurusan yang Diaktifkan</p>
            <div className="flex flex-wrap gap-1.5">
              {JURUSAN_SEKOLAH.map((j) => {
                const aktif = jurusanList.includes(j);
                return (
                  <button
                    key={j}
                    type="button"
                    onClick={() => toggleJurusan(j)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                      aktif
                        ? "bg-[#5B1F4B] text-white border-[#5B1F4B]"
                        : "bg-white text-[#8A7182] border-[#E8D5E1]"
                    }`}
                  >
                    {j}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div className="mt-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}

        {result && (
          <div className="mt-4 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 space-y-1">
            <p className="font-bold">Setup Otomatis Selesai!</p>
            <p>
              Kelas: <strong>{result.kelasCreated}</strong> baru dibuat ({result.kelasSkipped} sudah ada)
            </p>
            <p>
              Mata Pelajaran: <strong>{result.mapelCreated}</strong> baru dibuat ({result.mapelSkipped} sudah ada)
            </p>
          </div>
        )}

        <div className="flex gap-3 mt-5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-lg border border-[#E8D5E1] text-sm font-medium text-[#4C3447]"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={jalankanSetup}
            className="flex-1 py-2.5 rounded-lg bg-[#5B1F4B] text-white text-sm font-semibold hover:bg-[#D95A91] hover:text-[#5B1F4B] transition disabled:opacity-50"
          >
            {loading ? "Memproses..." : "Jalankan Setup Otomatis"}
          </button>
        </div>
      </div>
    </div>
  );
}
