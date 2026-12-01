"use client";

import { useEffect, useState } from "react";
import { Box, Kosong, StatCard, ambilData } from "./DashboardShell";
import { unduhFileDariApi } from "@/lib/downloadFile";
import type { MataPelajaranItem } from "@/types/lms";

const selectCls =
  "w-full px-3 py-2 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] transition";

const JENIS_LABEL: Record<string, string> = {
  tugas: "Tugas",
  kuis: "Kuis",
  ujian_online: "Ujian Online",
  penilaian_manual: "Penilaian Manual",
};

const fmtTanggal = (d: any) =>
  d ? new Date(d).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) : "-";

const uniq = (arr: string[]) => Array.from(new Set(arr.filter(Boolean))).sort();
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

interface RekapMatrixColumn {
  key: string;
  label: string;
  align: "left" | "center" | "right";
  isNumeric?: boolean;
  isScore?: boolean;
}

interface RekapMatrixRow {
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

interface RekapMatrixData {
  columns: RekapMatrixColumn[];
  rows: RekapMatrixRow[];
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

// =====================================================================
// REKAP NILAI: gabungan nilai manual + nilai tugas (tanpa kuis untuk non-guru)
// =====================================================================
export function RekapNilai({ bolehUnduh = false }: { bolehUnduh?: boolean }) {
  const [rows, setRows] = useState<any[]>([]);
  const [mapelList, setMapelList] = useState<MataPelajaranItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [f, setF] = useState({ kelas: "", mapel: "", guru: "", jurusan: "", jenis: "" });
  const [kkm, setKkm] = useState<number>(75);
  const [hanyaRemed, setHanyaRemed] = useState(false);
  const [modeTampilan, setModeTampilan] = useState<"daftar" | "matriks">("daftar");
  const [matrixData, setMatrixData] = useState<RekapMatrixData | null>(null);
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [downloading, setDownloading] = useState<"xlsx" | "docx" | null>(null);
  const [exportError, setExportError] = useState("");
  const [currentUser, setCurrentUser] = useState<{ _id?: string; role?: string } | null>(null);

  useEffect(() => {
    try {
      const s = localStorage.getItem("lms_user");
      if (s) setCurrentUser(JSON.parse(s));
    } catch {
      // Abaikan jika localStorage tidak tersedia
    }
    Promise.all([
      ambilData("/api/laporan?jenis=rekap-nilai"),
      ambilData("/api/mapel"),
    ]).then(([d, m]) => {
      setRows(d);
      setMapelList(m);
      setLoading(false);
    });
  }, []);

  // Isi KKM otomatis dari daftar mapel saat filter mapel berubah
  useEffect(() => {
    if (!f.mapel) {
      setKkm(75);
      return;
    }
    const found = mapelList.find((m) => m.nama.toLowerCase() === f.mapel.toLowerCase());
    setKkm(found && typeof found.kkm === "number" ? found.kkm : 75);
  }, [f.mapel, mapelList]);

  // Muat data matriks per siswa saat mode "matriks" aktif
  useEffect(() => {
    if (modeTampilan !== "matriks") return;
    setLoadingMatrix(true);
    const qs = new URLSearchParams({
      jenis: "rekap",
      kkm: String(kkm),
      hanyaRemed: String(hanyaRemed),
    });
    if (f.kelas) qs.set("kelas", f.kelas);
    if (f.mapel) qs.set("mapel", f.mapel);
    if (f.jurusan) qs.set("jurusan", f.jurusan);
    if (f.jenis) qs.set("jenisNilai", f.jenis);
    if (f.guru) qs.set("filterGuru", f.guru);
    if (currentUser?._id) qs.set("peminta", currentUser._id);
    if (currentUser?.role) qs.set("role", currentUser.role);

    fetch(`/api/rekap?${qs.toString()}`)
      .then((r) => r.json())
      .then((res) => {
        setMatrixData(res.success && res.data ? res.data : null);
        setLoadingMatrix(false);
      })
      .catch(() => {
        setMatrixData(null);
        setLoadingMatrix(false);
      });
  }, [modeTampilan, f, kkm, hanyaRemed, currentUser]);

  const opsiKelas = uniq(rows.map((r) => r.kelas));
  const opsiMapel = uniq(rows.map((r) => r.mataPelajaran));
  const opsiJurusan = uniq(rows.map((r) => r.jurusan));
  const opsiGuru: [string, string][] = Array.from(
    new Map<string, string>(rows.filter((r) => r.guruId).map((r) => [r.guruId, r.guru] as [string, string])).entries()
  ).sort((a, b) => a[1].localeCompare(b[1]));

  const tampilSemua = rows.filter(
    (r) =>
      (!f.kelas || r.kelas === f.kelas) &&
      (!f.mapel || r.mataPelajaran === f.mapel) &&
      (!f.guru || r.guruId === f.guru) &&
      (!f.jurusan || r.jurusan === f.jurusan) &&
      (!f.jenis || r.jenis === f.jenis)
  );

  const jumlahRemedDaftar = tampilSemua.filter((r) => Number(r.nilai) < kkm).length;
  const tampil = hanyaRemed ? tampilSemua.filter((r) => Number(r.nilai) < kkm) : tampilSemua;

  const nSemua = tampilSemua.length;
  const n = tampil.length;
  const rata = nSemua ? Math.round((tampilSemua.reduce((a, r) => a + r.nilai, 0) / nSemua) * 10) / 10 : "-";
  const tertinggi = nSemua ? Math.max(...tampilSemua.map((r) => r.nilai)) : "-";
  const terendah = nSemua ? Math.min(...tampilSemua.map((r) => r.nilai)) : "-";
  const BATAS = 300;

  function unduhCsv() {
    const header = ["Siswa", "NIS", "Kelas", "Jurusan", "Mata Pelajaran", "Guru", "Jenis", "Judul", "Nilai", "Keterangan", "Tanggal"];
    const esc = (v: any) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const baris = tampil.map((r) => [
      r.siswa,
      r.nis || "-",
      r.kelas,
      r.jurusan,
      r.mataPelajaran,
      r.guru,
      JENIS_LABEL[r.jenis] || r.jenis,
      r.judul,
      r.nilai,
      Number(r.nilai) < kkm ? "Remed" : "Tuntas",
      fmtTanggal(r.tanggal),
    ]);
    // "\uFEFF" biar Excel membaca huruf dengan benar
    const csv = "\uFEFF" + [header, ...baris].map((b) => b.map(esc).join(",")).join("\r\n");

    const namaGuru = opsiGuru.find(([id]) => id === f.guru)?.[1] || "";
    const nama = ["rekap-nilai", slug(f.mapel), slug(namaGuru), slug(f.kelas)].filter(Boolean).join("-") + ".csv";

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = nama;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function unduhServer(format: "xlsx" | "docx") {
    setDownloading(format);
    setExportError("");
    try {
      const qs = new URLSearchParams({
        format,
        jenis: "rekap",
        kkm: String(kkm),
        hanyaRemed: String(hanyaRemed),
      });
      if (f.kelas) qs.set("kelas", f.kelas);
      if (f.mapel) qs.set("mapel", f.mapel);
      if (f.jurusan) qs.set("jurusan", f.jurusan);
      if (f.jenis) qs.set("jenisNilai", f.jenis);
      if (f.guru) qs.set("filterGuru", f.guru);
      if (currentUser?._id) qs.set("peminta", currentUser._id);
      if (currentUser?.role) qs.set("role", currentUser.role);

      const fallbackName = `rekap-nilai-${slug(f.mapel) || "semua-mapel"}-${slug(f.kelas) || "semua-kelas"}.${format}`;
      await unduhFileDariApi(`/api/rekap/export?${qs.toString()}`, fallbackName);
    } catch (err: unknown) {
      setExportError(err instanceof Error ? err.message : "Gagal mengunduh file rekap.");
    } finally {
      setDownloading(null);
    }
  }

  const statJumlahRemed = modeTampilan === "matriks" && matrixData ? matrixData.ringkasan.remed : jumlahRemedDaftar;
  const statRata = modeTampilan === "matriks" && matrixData ? (matrixData.ringkasan.jumlahSiswa ? matrixData.ringkasan.rataRata : "-") : rata;
  const statTertinggi = modeTampilan === "matriks" && matrixData ? (matrixData.ringkasan.jumlahSiswa ? matrixData.ringkasan.tertinggi : "-") : tertinggi;
  const statTerendah = modeTampilan === "matriks" && matrixData ? (matrixData.ringkasan.jumlahSiswa ? matrixData.ringkasan.terendah : "-") : terendah;
  const statJumlahData = modeTampilan === "matriks" && matrixData ? matrixData.ringkasan.jumlahSiswa : nSemua;

  return (
    <div className="space-y-5">
      <Box
        title="Rekap Nilai"
        action={
          bolehUnduh ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => unduhServer("xlsx")}
                disabled={nSemua === 0 || downloading !== null}
                className="px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs sm:text-sm font-semibold shadow-sm hover:bg-emerald-800 transition disabled:opacity-40 cursor-pointer"
              >
                {downloading === "xlsx" ? "Menyiapkan Excel..." : "Unduh Excel"}
              </button>
              <button
                type="button"
                onClick={() => unduhServer("docx")}
                disabled={nSemua === 0 || downloading !== null}
                className="px-3.5 py-2 rounded-xl bg-sky-700 text-white text-xs sm:text-sm font-semibold shadow-sm hover:bg-sky-800 transition disabled:opacity-40 cursor-pointer"
              >
                {downloading === "docx" ? "Menyiapkan Word..." : "Unduh Word"}
              </button>
              <button
                type="button"
                onClick={unduhCsv}
                disabled={n === 0}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-xs sm:text-sm font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-40 cursor-pointer"
              >
                Unduh CSV ({n})
              </button>
            </div>
          ) : undefined
        }
      >
        {exportError && (
          <div className="px-6 py-3 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3 text-xs font-semibold text-red-700">
            <span>{exportError}</span>
            <button type="button" onClick={() => setExportError("")} className="underline shrink-0">
              Tutup
            </button>
          </div>
        )}

        <div className="px-4 sm:px-6 py-4 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#81506F] mb-1">Kelas</label>
              <select value={f.kelas} onChange={(e) => setF({ ...f, kelas: e.target.value })} className={selectCls}>
                <option value="">Semua</option>
                {opsiKelas.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#81506F] mb-1">Mata Pelajaran</label>
              <select value={f.mapel} onChange={(e) => setF({ ...f, mapel: e.target.value })} className={selectCls}>
                <option value="">Semua</option>
                {opsiMapel.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#81506F] mb-1">Guru</label>
              <select value={f.guru} onChange={(e) => setF({ ...f, guru: e.target.value })} className={selectCls}>
                <option value="">Semua</option>
                {opsiGuru.map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#81506F] mb-1">Jurusan</label>
              <select value={f.jurusan} onChange={(e) => setF({ ...f, jurusan: e.target.value })} className={selectCls}>
                <option value="">Semua</option>
                {opsiJurusan.map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#81506F] mb-1">Jenis</label>
              <select value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value })} className={selectCls}>
                <option value="">Semua</option>
                {Object.entries(JENIS_LABEL)
                  .filter(([k]) => k !== "kuis")
                  .map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex items-center gap-2">
                <label htmlFor="rekap-kkm" className="text-xs font-semibold text-[#81506F]">
                  KKM
                </label>
                <input
                  id="rekap-kkm"
                  type="number"
                  min={0}
                  max={100}
                  value={kkm}
                  onChange={(e) => {
                    const v = e.target.value === "" ? 0 : Math.min(100, Math.max(0, Number(e.target.value)));
                    setKkm(Number.isFinite(v) ? v : 75);
                  }}
                  className="w-20 px-3 py-1.5 rounded-xl border border-[#E8D5E1] bg-white text-sm font-bold text-[#59234F] text-center focus:outline-none focus:ring-2 focus:ring-[#D94383]"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={hanyaRemed}
                  onChange={(e) => setHanyaRemed(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#D94383]"
                />
                <span className="text-xs font-semibold text-[#59234F]">Hanya tampilkan remed</span>
              </label>
            </div>

            <div className="inline-flex rounded-xl border border-[#E8D5E1] bg-white p-0.5">
              <button
                type="button"
                onClick={() => setModeTampilan("daftar")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  modeTampilan === "daftar" ? "bg-[#70295F] text-white" : "text-[#81506F] hover:text-[#59234F]"
                }`}
              >
                Daftar Nilai
              </button>
              <button
                type="button"
                onClick={() => setModeTampilan("matriks")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  modeTampilan === "matriks" ? "bg-[#70295F] text-white" : "text-[#81506F] hover:text-[#59234F]"
                }`}
              >
                Rekap per Siswa
              </button>
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-6 py-4 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 border-b border-[#F0DCE8] bg-white">
          <StatCard label={modeTampilan === "matriks" ? "Jumlah siswa" : "Jumlah data"} value={statJumlahData} icon="laporan" />
          <StatCard label="Rata-rata" value={statRata} icon="nilai" />
          <StatCard label="Tertinggi" value={statTertinggi} icon="nilai" />
          <StatCard label="Terendah" value={statTerendah} icon="nilai" />
          <div className="col-span-2 sm:col-span-1 flex min-h-[92px] sm:min-h-[116px] items-center justify-between gap-2.5 rounded-2xl border border-red-200 bg-red-50/70 px-3 sm:px-4 py-2.5 sm:py-4">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-semibold text-red-700">Jumlah remed</p>
              <p className="mt-1 text-xl sm:text-2xl lg:text-3xl font-extrabold leading-none text-red-700">{statJumlahRemed}</p>
              <p className="text-[10px] text-red-600/80 mt-1">Nilai &lt; KKM ({kkm})</p>
            </div>
          </div>
        </div>

        {modeTampilan === "matriks" ? (
          loadingMatrix ? (
            <Kosong text="Menyusun rekap per siswa..." />
          ) : !matrixData || matrixData.rows.length === 0 ? (
            <Kosong text={hanyaRemed ? "Tidak ada siswa remedial pada filter ini." : "Belum ada nilai yang cocok dengan filter ini."} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[700px]">
                <thead>
                  <tr className="text-left text-[#70295F] bg-[#FFF7FB] border-b border-[#F0DCE8]">
                    {matrixData.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3.5 font-bold text-xs uppercase tracking-wider ${
                          col.align === "right" ? "text-right" : col.align === "center" ? "text-center" : "text-left"
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixData.rows.map((r) => (
                    <tr
                      key={r.siswaId}
                      className={`border-b border-[#F9EAF2] last:border-0 transition ${
                        r.isRemed ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-[#FFF7FB]"
                      }`}
                    >
                      {matrixData.columns.map((col) => {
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
                        const v = r.values[col.key];
                        const isNum = typeof v === "number" && Number.isFinite(v);
                        const isBelow = Boolean(col.isScore && isNum && v < kkm);
                        return (
                          <td
                            key={col.key}
                            className={`px-4 py-3.5 ${
                              col.key === "nama" ? "font-semibold text-[#59234F]" : "text-[#81506F]"
                            } ${
                              col.key === "no"
                                ? "text-center"
                                : isNum || col.isNumeric
                                  ? "text-right font-bold"
                                  : "text-left"
                            } ${isBelow ? "text-red-600" : isNum ? "text-[#59234F]" : ""}`}
                          >
                            {v === null || v === undefined ? "-" : v}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : loading ? (
          <Kosong text="Memuat..." />
        ) : n === 0 ? (
          <Kosong text={hanyaRemed ? "Tidak ada nilai remedial pada filter ini." : "Belum ada nilai yang cocok dengan filter ini."} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[#70295F] bg-[#FFF7FB] border-b border-[#F0DCE8]">
                  <th className="px-6 py-3.5 font-bold text-xs uppercase tracking-wider">Siswa</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider">Kelas</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider">Mapel</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider">Guru</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider">Jenis</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider">Judul</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider text-right">Nilai</th>
                  <th className="px-4 py-3.5 font-bold text-xs uppercase tracking-wider text-center">Keterangan</th>
                  <th className="px-6 py-3.5 font-bold text-xs uppercase tracking-wider">Tanggal</th>
                </tr>
              </thead>
              <tbody>
                {tampil.slice(0, BATAS).map((r) => {
                  const isRemed = Number(r.nilai) < kkm;
                  return (
                    <tr
                      key={r.id}
                      className={`border-b border-[#F9EAF2] last:border-0 transition ${
                        isRemed ? "bg-red-50/60 hover:bg-red-50" : "hover:bg-[#FFF7FB]"
                      }`}
                    >
                      <td className="px-6 py-3.5 text-[#59234F] font-semibold">
                        <div>{r.siswa}</div>
                        {r.nis && r.nis !== "-" && (
                          <div className="text-[11px] font-normal text-[#B596AA]">NIS: {r.nis}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-[#81506F]">{r.kelas}</td>
                      <td className="px-4 py-3.5 text-[#81506F]">{r.mataPelajaran}</td>
                      <td className="px-4 py-3.5 text-[#81506F]">{r.guru}</td>
                      <td className="px-4 py-3.5 text-[#81506F]">{JENIS_LABEL[r.jenis] || r.jenis}</td>
                      <td className="px-4 py-3.5 text-[#81506F]">{r.judul || "-"}</td>
                      <td className={`px-4 py-3.5 text-right font-bold ${isRemed ? "text-red-600" : "text-[#59234F]"}`}>
                        {r.nilai}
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
                      <td className="px-6 py-3.5 text-[#B596AA] whitespace-nowrap">{fmtTanggal(r.tanggal)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {n > BATAS && (
              <p className="px-6 py-3 text-xs text-[#B596AA] border-t border-[#F0DCE8]">
                Menampilkan {BATAS} dari {n} data. Persempit dengan filter{bolehUnduh ? ", atau unduh Excel/Word/CSV untuk data lengkap" : ""}.
              </p>
            )}
          </div>
        )}
      </Box>
    </div>
  );
}

// =====================================================================
// GURU PER KELAS
// =====================================================================
export function GuruPerKelas() {
  const [data, setData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [pilih, setPilih] = useState("");

  useEffect(() => {
    ambilData("/api/laporan?jenis=guru-kelas").then((d) => {
      setData(d);
      setLoading(false);
    });
  }, []);

  const tampil = pilih ? data.filter((k) => k.kelas === pilih) : data;

  return (
    <div className="space-y-5">
      <Box
        title="Guru per Kelas"
        action={
          <select value={pilih} onChange={(e) => setPilih(e.target.value)} className={selectCls + " !w-auto"}>
            <option value="">Semua kelas</option>
            {data.map((k) => <option key={k._id} value={k.kelas}>{k.kelas}</option>)}
          </select>
        }
      >
        <p className="px-6 py-3 text-xs text-[#81506F] border-b border-[#F0DCE8] bg-[#FFF9FC]">
          Daftar guru dihitung otomatis dari guru yang pernah membuat materi, tugas, kuis, atau nilai untuk kelas tersebut.
        </p>
        {loading ? (
          <Kosong text="Memuat..." />
        ) : data.length === 0 ? (
          <Kosong text="Belum ada kelas. Admin bisa menambahkannya di menu Kelas." />
        ) : (
          tampil.map((k) => (
            <div key={k._id} className="px-6 py-5 border-b border-[#F9EAF2] last:border-0 hover:bg-[#FFF7FB]/40 transition">
              <div className="flex items-start justify-between gap-3 flex-wrap mb-3">
                <div>
                  <p className="font-bold text-[#59234F] text-base">{k.kelas}</p>
                  <p className="text-xs text-[#81506F] mt-0.5">
                    Tingkat {k.tingkat} &middot; {k.jurusan} &middot; Wali kelas: {k.waliKelas || "-"}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-full bg-[#FCE4F0] text-[#70295F] text-xs font-semibold">
                  {k.jumlahSiswa} siswa
                </span>
              </div>

              {k.guru.length === 0 ? (
                <p className="text-xs text-[#B596AA]">Belum ada guru yang tercatat mengajar di kelas ini.</p>
              ) : (
                <div className="space-y-2">
                  {k.guru.map((g: any) => (
                    <div key={g._id} className="flex items-center justify-between gap-3 flex-wrap py-1.5 px-3 rounded-xl bg-white border border-[#F5E6EE]">
                      <p className="text-sm text-[#59234F] font-semibold">{g.nama}</p>
                      <div className="flex gap-1.5 flex-wrap">
                        {g.mataPelajaran.length === 0 ? (
                          <span className="text-xs text-[#B596AA]">-</span>
                        ) : (
                          g.mataPelajaran.map((m: string) => (
                            <span key={m} className="px-2.5 py-0.5 rounded-full bg-[#FCEAF3] text-[#70295F] border border-[#F5D8E7] text-[11px] font-semibold">
                              {m}
                            </span>
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))
        )}
      </Box>
    </div>
  );
}
