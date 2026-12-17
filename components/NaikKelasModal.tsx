"use client";

import { useMemo, useState } from "react";
import type { KelasItem, UserItem } from "@/types/lms";

export default function NaikKelasModal({
  kelasList,
  siswaList,
  initialKelas,
  onClose,
  onSuccess,
}: {
  kelasList: KelasItem[];
  siswaList: UserItem[];
  initialKelas?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [mode, setMode] = useState<"otomatis" | "manual">("otomatis");
  const [sourceKelas, setSourceKelas] = useState(initialKelas || "");
  const [targetKelas, setTargetKelas] = useState("");
  const [targetManualBaru, setTargetManualBaru] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [resultMsg, setResultMsg] = useState("");

  const semuaNamaKelas = useMemo(() => {
    const set = new Set<string>(kelasList.map((k) => k.namaKelas));
    for (const s of siswaList) {
      if (s.kelas) set.add(s.kelas);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  }, [kelasList, siswaList]);

  const siswaDiSumber = useMemo(() => {
    if (!sourceKelas) return siswaList;
    return siswaList.filter((s) => s.kelas === sourceKelas);
  }, [siswaList, sourceKelas]);

  function toggleSiswa(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function pilihSemuaSiswa() {
    setSelectedIds(siswaDiSumber.map((s) => s._id));
  }

  async function jalankan() {
    setError("");
    setResultMsg("");
    setLoading(true);
    try {
      const payload =
        mode === "otomatis"
          ? { mode: "otomatis", sourceKelas: sourceKelas || undefined }
          : {
              mode: "manual",
              siswaIds: selectedIds,
              targetKelas,
              autoCreateKelas: true,
            };

      const res = await fetch("/api/siswa/naik-kelas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setError(json.message || "Gagal memproses pemindahan kelas");
      } else {
        if (mode === "otomatis") {
          setResultMsg(
            `Berhasil: ${json.data.promotedCount} siswa naik kelas, ${json.data.graduatedCount} siswa kelas XII diluluskan (Nonaktif), ${json.data.createdClasses} kelas baru otomatis dibuat.`
          );
        } else {
          setResultMsg(
            `Berhasil memindahkan ${json.data.movedCount} siswa ke kelas ${json.data.targetKelas}.`
          );
          setSelectedIds([]);
        }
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
            <h3 className="font-bold text-[#5B1F4B] text-lg">Naik Kelas &amp; Pindah Kelas</h3>
            <p className="text-xs text-[#8A7182] mt-0.5">
              Bisa naik tingkat otomatis 1 klik, atau pilih siswa secara manual untuk dipindahkan.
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

        <div className="flex rounded-xl bg-[#F6E8F0] p-1 mb-4">
          <button
            type="button"
            onClick={() => {
              setMode("otomatis");
              setError("");
              setResultMsg("");
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
              mode === "otomatis" ? "bg-[#5B1F4B] text-white shadow-sm" : "text-[#70415F]"
            }`}
          >
            Naik Tingkat Otomatis
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("manual");
              setError("");
              setResultMsg("");
            }}
            className={`flex-1 rounded-lg py-2 text-xs font-bold transition ${
              mode === "manual" ? "bg-[#5B1F4B] text-white shadow-sm" : "text-[#70415F]"
            }`}
          >
            Pindah Kelas Manual
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-[#5B1F4B] mb-1">
              {mode === "otomatis" ? "Cakupan Kelas Asal" : "Filter Siswa dari Kelas"}
            </label>
            <select
              value={sourceKelas}
              onChange={(e) => {
                setSourceKelas(e.target.value);
                setSelectedIds([]);
              }}
              className="w-full rounded-lg border border-[#E8D5E1] px-3 py-2 text-xs text-[#4C3447]"
            >
              <option value="">
                {mode === "otomatis" ? "Semua Kelas Aktif (X→XI, XI→XII, XII→Lulus)" : "Semua Siswa"}
              </option>
              {semuaNamaKelas.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </div>

          {mode === "otomatis" ? (
            <div className="rounded-xl border border-[#F0DDE8] bg-[#FFF9FC] p-3.5 text-[#5B1F4B] space-y-1">
              <p className="font-bold">Cara kerja Naik Tingkat Otomatis:</p>
              <p>• Siswa kelas <strong>X</strong> otomatis dipindah ke <strong>XI</strong> (jurusan &amp; rombel sama).</p>
              <p>• Siswa kelas <strong>XI</strong> otomatis dipindah ke <strong>XII</strong>.</p>
              <p>• Siswa kelas <strong>XII</strong> otomatis ditandai <strong>Tidak Aktif (Lulus)</strong>.</p>
              <p>• Jika kelas tujuan (misal XI PPLG 1) belum ada, sistem otomatis membuatkannya.</p>
            </div>
          ) : (
            <>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#5B1F4B]">
                    Pilih Siswa ({selectedIds.length} dipilih)
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={pilihSemuaSiswa} className="text-[#D94383] font-semibold hover:underline">
                      Pilih semua
                    </button>
                    <button type="button" onClick={() => setSelectedIds([])} className="text-[#8A7182] hover:underline">
                      Reset
                    </button>
                  </div>
                </div>
                <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E8D5E1] divide-y divide-[#F8EDF3]">
                  {siswaDiSumber.length === 0 ? (
                    <p className="p-3 text-center text-[#8A7182]">Tidak ada siswa.</p>
                  ) : (
                    siswaDiSumber.map((s) => (
                      <label
                        key={s._id}
                        className="flex items-center justify-between px-3 py-2 cursor-pointer hover:bg-[#FFF9FC]"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(s._id)}
                            onChange={() => toggleSiswa(s._id)}
                            className="accent-[#5B1F4B]"
                          />
                          <span className="font-medium text-[#4C3447]">{s.nama}</span>
                        </span>
                        <span className="text-[11px] text-[#8A7182]">{s.kelas || "-"}</span>
                      </label>
                    ))
                  )}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-[#5B1F4B]">Kelas Tujuan</label>
                  <button
                    type="button"
                    onClick={() => {
                      setTargetManualBaru((v) => !v);
                      setTargetKelas("");
                    }}
                    className="text-[11px] font-semibold text-[#D94383] hover:underline"
                  >
                    {targetManualBaru ? "Pilih dari daftar" : "Ketik kelas baru"}
                  </button>
                </div>
                {targetManualBaru ? (
                  <input
                    placeholder="Contoh: XI PPLG 2 (otomatis dibuat jika belum ada)"
                    value={targetKelas}
                    onChange={(e) => setTargetKelas(e.target.value)}
                    className="w-full rounded-lg border border-[#E8D5E1] px-3 py-2 text-xs text-[#4C3447]"
                  />
                ) : (
                  <select
                    value={targetKelas}
                    onChange={(e) => setTargetKelas(e.target.value)}
                    className="w-full rounded-lg border border-[#E8D5E1] px-3 py-2 text-xs text-[#4C3447]"
                  >
                    <option value="">Pilih kelas tujuan</option>
                    {semuaNamaKelas.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </>
          )}
        </div>

        {error && (
          <div className="mt-4 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
            {error}
          </div>
        )}
        {resultMsg && (
          <div className="mt-4 px-3 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
            {resultMsg}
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
            onClick={jalankan}
            className="flex-1 py-2.5 rounded-lg bg-[#5B1F4B] text-white text-sm font-semibold hover:bg-[#D95A91] hover:text-[#5B1F4B] transition disabled:opacity-50"
          >
            {loading
              ? "Memproses..."
              : mode === "otomatis"
              ? "Jalankan Naik Kelas"
              : "Pindahkan Siswa"}
          </button>
        </div>
      </div>
    </div>
  );
}
