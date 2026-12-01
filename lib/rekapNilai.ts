// lib/rekapNilai.ts
// Menyusun dataset terstruktur untuk rekap nilai (hasil satu kuis & rekap per kelas/mapel)
// sekaligus menegakkan aturan akses dan kerahasiaan data (tanpa NISN).

import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis from "@/models/Kuis";
import Tugas from "@/models/Tugas";
import Nilai from "@/models/Nilai";
import MataPelajaran from "@/models/MataPelajaran";
import User from "@/models/User";

export type RekapJenis = "kuis" | "rekap";

export interface RekapColumn {
  key: string;
  label: string;
  align: "left" | "center" | "right";
  isNumeric?: boolean;
  isScore?: boolean;
}

export interface RekapRow {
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

export interface RekapRingkasan {
  jumlahSiswa: number;
  tuntas: number;
  remed: number;
  persentaseKetuntasan: number;
  rataRata: number;
  tertinggi: number;
  terendah: number;
}

export interface RekapRemedItem {
  no: number;
  nis: string;
  nama: string;
  kelas: string;
  nilai: number;
  selisihKkm: number;
}

export interface RekapDataset {
  jenis: RekapJenis;
  judulDokumen: string;
  judulKuis?: string;
  mataPelajaran: string;
  kelas: string;
  guruNama: string;
  guruInfoLabel: string;
  kepsekNama: string;
  kkm: number;
  tanggalCetak: string;
  tanggalIso: string;
  hanyaRemed: boolean;
  columns: RekapColumn[];
  rows: RekapRow[];
  allRowsCount: number;
  ringkasan: RekapRingkasan;
  daftarRemed: RekapRemedItem[];
}

export interface RekapQueryParams {
  jenis: RekapJenis;
  kuisId?: string;
  kelas?: string;
  mapel?: string;
  jurusan?: string;
  jenisNilai?: string;
  guru?: string; // ID guru peminta
  filterGuru?: string; // ID guru untuk filter di tampilan non-guru (Kurikulum/Admin)
  peminta?: string; // ID user peminta (opsional, untuk verifikasi non-guru)
  role?: string; // Role peminta (opsional)
  kkm?: number | string | null;
  hanyaRemed?: boolean;
}

export class RekapAccessError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const JENIS_LABEL: Record<string, string> = {
  tugas: "Tugas",
  kuis: "Kuis",
  ujian_online: "Ujian Online",
  penilaian_manual: "Penilaian Manual",
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function slugifySegment(s: string, fallback: string): string {
  const cleaned = s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || fallback;
}

export function buildExportFilename(
  mapel: string,
  kelas: string,
  tanggalIso: string,
  ext: "xlsx" | "docx"
): string {
  const mapelSlug = slugifySegment(mapel, "semua-mapel");
  const kelasSlug = slugifySegment(kelas, "semua-kelas");
  return `rekap-nilai-${mapelSlug}-${kelasSlug}-${tanggalIso}.${ext}`;
}

export function getLogoBuffer(): Buffer | null {
  try {
    const logoPath = path.join(process.cwd(), "public", "logo.png");
    if (fs.existsSync(logoPath)) {
      return fs.readFileSync(logoPath);
    }
  } catch {
    // Abaikan jika gagal membaca logo
  }
  return null;
}

async function resolveKkm(mapelNama: string, kkmOverride?: number | string | null): Promise<number> {
  if (kkmOverride !== undefined && kkmOverride !== null && String(kkmOverride).trim() !== "") {
    const parsed = Number(kkmOverride);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) {
      return parsed;
    }
  }

  const trimmedMapel = mapelNama.trim();
  if (trimmedMapel) {
    const doc = await MataPelajaran.findOne({
      nama: new RegExp(`^${escapeRegex(trimmedMapel)}$`, "i"),
    })
      .select("kkm")
      .lean();
    if (doc && typeof doc.kkm === "number" && Number.isFinite(doc.kkm)) {
      return doc.kkm;
    }
  }
  return 75;
}

function buildRingkasanAndRemed(allRows: RekapRow[], kkm: number): {
  ringkasan: RekapRingkasan;
  daftarRemed: RekapRemedItem[];
} {
  const jumlahSiswa = allRows.length;
  if (jumlahSiswa === 0) {
    return {
      ringkasan: {
        jumlahSiswa: 0,
        tuntas: 0,
        remed: 0,
        persentaseKetuntasan: 0,
        rataRata: 0,
        tertinggi: 0,
        terendah: 0,
      },
      daftarRemed: [],
    };
  }

  const remedRows = allRows.filter((r) => r.isRemed);
  const remed = remedRows.length;
  const tuntas = jumlahSiswa - remed;
  const scores = allRows.map((r) => r.nilaiAkhir);
  const total = scores.reduce((acc, v) => acc + v, 0);

  const ringkasan: RekapRingkasan = {
    jumlahSiswa,
    tuntas,
    remed,
    persentaseKetuntasan: round1((tuntas / jumlahSiswa) * 100),
    rataRata: round1(total / jumlahSiswa),
    tertinggi: Math.max(...scores),
    terendah: Math.min(...scores),
  };

  const daftarRemed: RekapRemedItem[] = [...remedRows]
    .sort((a, b) => a.nilaiAkhir - b.nilaiAkhir || a.nama.localeCompare(b.nama))
    .map((r, idx) => ({
      no: idx + 1,
      nis: r.nis,
      nama: r.nama,
      kelas: r.kelas,
      nilai: r.nilaiAkhir,
      selisihKkm: round1(kkm - r.nilaiAkhir),
    }));

  return { ringkasan, daftarRemed };
}

export async function buildRekapDataset(params: RekapQueryParams): Promise<RekapDataset> {
  await connectDB();

  const now = new Date();
  const tanggalIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  const tanggalCetak = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(now);

  const roleParam = (params.role || "").trim().toLowerCase();
  const guruParam = (params.guru || "").trim();
  const pemintaParam = (params.peminta || "").trim();
  const hanyaRemed = Boolean(params.hanyaRemed);

  // TODO: Ganti pemeriksaan id guru/peminta dari request dengan verifikasi sesi / JWT di server
  // setelah autentikasi terpusat diimplementasikan.
  if (roleParam === "siswa") {
    throw new RekapAccessError("Akses ditolak: siswa tidak diperbolehkan mengakses rekap nilai.", 403);
  }

  let pemintaUser: { _id: unknown; role: string; nama: string } | null = null;
  if (pemintaParam && mongoose.Types.ObjectId.isValid(pemintaParam)) {
    pemintaUser = (await User.findById(pemintaParam).select("role nama").lean()) as
      | { _id: unknown; role: string; nama: string }
      | null;
    if (pemintaUser?.role === "siswa") {
      throw new RekapAccessError("Akses ditolak: siswa tidak diperbolehkan mengakses rekap nilai.", 403);
    }
  }

  let guruUser: { _id: unknown; role: string; nama: string } | null = null;
  if (guruParam && mongoose.Types.ObjectId.isValid(guruParam)) {
    guruUser = (await User.findById(guruParam).select("role nama").lean()) as
      | { _id: unknown; role: string; nama: string }
      | null;
    if (guruUser?.role === "siswa") {
      throw new RekapAccessError("Akses ditolak: siswa tidak diperbolehkan mengakses rekap nilai.", 403);
    }
  }

  const kepsekDoc = (await User.findOne({ role: "kepsek" }).select("nama").lean()) as { nama?: string } | null;
  const kepsekNama = kepsekDoc?.nama || "";

  // =========================================================================
  // JENIS 1: HASIL SATU KUIS (Khusus Guru Pemilik Kuis)
  // =========================================================================
  if (params.jenis === "kuis") {
    const kuisId = (params.kuisId || "").trim();
    if (!kuisId) {
      throw new RekapAccessError("Parameter kuisId wajib disertakan.", 400);
    }
    if (!mongoose.Types.ObjectId.isValid(kuisId)) {
      throw new RekapAccessError("Format kuisId tidak valid.", 400);
    }
    if (!guruParam) {
      throw new RekapAccessError("Akses ditolak: identitas guru wajib disertakan untuk mengunduh hasil kuis.", 403);
    }
    if (roleParam && roleParam !== "guru") {
      throw new RekapAccessError("Akses ditolak: hanya guru pemilik kuis yang dapat mengakses hasil kuis.", 403);
    }
    if (pemintaUser && pemintaUser.role !== "guru") {
      throw new RekapAccessError("Akses ditolak: hanya guru pemilik kuis yang dapat mengakses hasil kuis.", 403);
    }
    if (guruUser && guruUser.role !== "guru") {
      throw new RekapAccessError("Akses ditolak: hanya guru pemilik kuis yang dapat mengakses hasil kuis.", 403);
    }

    const kuis: any = await Kuis.findById(kuisId)
      .populate("guru", "nama")
      .populate("attempts.siswa", "nama nis kelas")
      .lean();

    if (!kuis) {
      throw new RekapAccessError("Kuis tidak ditemukan.", 404);
    }

    const pemilikId = String(kuis.guru?._id || kuis.guru || "");
    if (pemilikId !== guruParam) {
      throw new RekapAccessError("Akses ditolak: Anda bukan guru pemilik kuis ini.", 403);
    }

    const kkm = await resolveKkm(kuis.mataPelajaran || "", params.kkm);
    const attempts: any[] = Array.isArray(kuis.attempts) ? kuis.attempts : [];
    const jumlahSoal = Array.isArray(kuis.soal) ? kuis.soal.length : 0;

    // Cek apakah benar/salah/kosong benar-benar tersimpan
    const hasNonZeroBSK = attempts.some(
      (a) => (Number(a.benar) || 0) + (Number(a.salah) || 0) + (Number(a.kosong) || 0) > 0
    );
    const hasBenar =
      attempts.length > 0 &&
      attempts.some((a) => typeof a.benar === "number") &&
      (hasNonZeroBSK || jumlahSoal === 0);
    const hasSalah =
      attempts.length > 0 &&
      attempts.some((a) => typeof a.salah === "number") &&
      (hasNonZeroBSK || jumlahSoal === 0);
    const hasKosong =
      attempts.length > 0 &&
      attempts.some((a) => typeof a.kosong === "number") &&
      (hasNonZeroBSK || jumlahSoal === 0);

    const columns: RekapColumn[] = [
      { key: "no", label: "No", align: "center", isNumeric: true },
      { key: "nis", label: "NIS", align: "left" },
      { key: "nama", label: "Nama", align: "left" },
    ];
    if (hasBenar) columns.push({ key: "benar", label: "Benar", align: "right", isNumeric: true });
    if (hasSalah) columns.push({ key: "salah", label: "Salah", align: "right", isNumeric: true });
    if (hasKosong) columns.push({ key: "kosong", label: "Kosong", align: "right", isNumeric: true });
    columns.push({ key: "skor", label: "Skor", align: "right", isNumeric: true, isScore: true });
    columns.push({ key: "keterangan", label: "Keterangan", align: "center" });

    const sortedAttempts = [...attempts].sort((a, b) => {
      const namaA = (typeof a.siswa === "object" && a.siswa?.nama) || "Siswa";
      const namaB = (typeof b.siswa === "object" && b.siswa?.nama) || "Siswa";
      return namaA.localeCompare(namaB, "id");
    });

    const allRows: RekapRow[] = sortedAttempts.map((a, idx) => {
      const siswaObj = typeof a.siswa === "object" && a.siswa !== null ? a.siswa : {};
      const skor = Number(a.skor ?? 0);
      const isRemed = skor < kkm;
      const keterangan: "Remed" | "Tuntas" = isRemed ? "Remed" : "Tuntas";

      const values: Record<string, string | number | null> = {
        no: idx + 1,
        nis: siswaObj.nis || "-",
        nama: siswaObj.nama || "Siswa",
        skor,
        keterangan,
      };
      if (hasBenar) values.benar = typeof a.benar === "number" ? a.benar : 0;
      if (hasSalah) values.salah = typeof a.salah === "number" ? a.salah : 0;
      if (hasKosong) values.kosong = typeof a.kosong === "number" ? a.kosong : 0;

      return {
        no: idx + 1,
        siswaId: String(siswaObj._id || a.siswa || idx),
        nis: siswaObj.nis || "-",
        nama: siswaObj.nama || "Siswa",
        kelas: siswaObj.kelas || kuis.kelas || "-",
        values,
        nilaiAkhir: skor,
        isRemed,
        keterangan,
      };
    });

    const { ringkasan, daftarRemed } = buildRingkasanAndRemed(allRows, kkm);
    const filteredRows = (hanyaRemed ? allRows.filter((r) => r.isRemed) : allRows).map((r, i) => ({
      ...r,
      no: i + 1,
      values: { ...r.values, no: i + 1 },
    }));

    const guruNama = kuis.guru?.nama || guruUser?.nama || "";

    return {
      jenis: "kuis",
      judulDokumen: "Rekap Nilai",
      judulKuis: kuis.judul || "Kuis",
      mataPelajaran: kuis.mataPelajaran || "-",
      kelas: kuis.kelas || "-",
      guruNama,
      guruInfoLabel: guruNama || "-",
      kepsekNama,
      kkm,
      tanggalCetak,
      tanggalIso,
      hanyaRemed,
      columns,
      rows: filteredRows,
      allRowsCount: allRows.length,
      ringkasan,
      daftarRemed,
    };
  }

  // =========================================================================
  // JENIS 2: REKAP PER KELAS & MATA PELAJARAN
  // - Guru peminta yang terverifikasi: semua penilaian miliknya (Tugas + Kuis + Nilai Manual)
  // - Non-guru (Kurikulum/Kepsek/Admin): HANYA Tugas + Nilai Manual (baris kuis dibuang!)
  // =========================================================================
  const kelasFilter = (params.kelas || "").trim();
  const mapelFilter = (params.mapel || "").trim();
  const jurusanFilter = (params.jurusan || "").trim();
  const jenisNilaiFilter = (params.jenisNilai || "").trim();
  const filterGuruParam = (params.filterGuru || "").trim();

  const isNonGuruRole = roleParam === "kurikulum" || roleParam === "kepsek" || roleParam === "admin";
  const isGuruPeminta =
    Boolean(guruParam) &&
    mongoose.Types.ObjectId.isValid(guruParam) &&
    !isNonGuruRole &&
    (!pemintaParam || pemintaParam === guruParam) &&
    (!pemintaUser || pemintaUser.role === "guru") &&
    (!guruUser || guruUser.role === "guru");

  const includeKuis = isGuruPeminta && (!jenisNilaiFilter || jenisNilaiFilter === "kuis");
  const guruQueryId = isGuruPeminta
    ? guruParam
    : filterGuruParam && mongoose.Types.ObjectId.isValid(filterGuruParam)
      ? filterGuruParam
      : "";

  const kkm = await resolveKkm(mapelFilter, params.kkm);

  interface StudentAccumulator {
    siswaId: string;
    nis: string;
    nama: string;
    kelas: string;
    jurusan: string;
    scores: Record<string, number>;
  }

  const studentMap = new Map<string, StudentAccumulator>();
  const colDefs: { key: string; label: string }[] = [];
  const colKeysUsed = new Set<string>();
  const guruNamesSeen = new Set<string>();

  function ensureStudent(siswaObj: any, fallbackKelas: string): StudentAccumulator | null {
    if (!siswaObj) return null;
    const sid = String(siswaObj._id || siswaObj);
    const nama = siswaObj.nama || "Siswa";
    const nis = siswaObj.nis || "-";
    const kls = siswaObj.kelas || fallbackKelas || "-";
    const jur = siswaObj.jurusan || "-";
    if (jurusanFilter && jur !== jurusanFilter) return null;

    let acc = studentMap.get(sid);
    if (!acc) {
      acc = { siswaId: sid, nis, nama, kelas: kls, jurusan: jur, scores: {} };
      studentMap.set(sid, acc);
    }
    return acc;
  }

  const baseQuery: Record<string, unknown> = {};
  if (kelasFilter) baseQuery.kelas = kelasFilter;
  if (mapelFilter) baseQuery.mataPelajaran = mapelFilter;
  if (guruQueryId) baseQuery.guru = guruQueryId;

  const formatColLabel = (base: string, itemMapel: string, itemKelas: string) => {
    const parts: string[] = [];
    if (!mapelFilter && itemMapel) parts.push(itemMapel);
    if (!kelasFilter && itemKelas) parts.push(itemKelas);
    return parts.length > 0 ? `${base} (${parts.join(" - ")})` : base;
  };

  // A. Tugas (jika tidak difilter ke jenis selain tugas)
  if (!jenisNilaiFilter || jenisNilaiFilter === "tugas") {
    const tugasList: any[] = await Tugas.find({
      ...baseQuery,
      "submissions.nilai": { $ne: null },
    })
      .populate("guru", "nama")
      .populate("submissions.siswa", "nama nis kelas jurusan")
      .sort({ createdAt: 1 })
      .lean();

    for (const t of tugasList) {
      const colKey = `tugas:${t._id}`;
      let hasAnyScore = false;
      for (const s of t.submissions || []) {
        if (s.nilai == null) continue;
        const acc = ensureStudent(s.siswa, t.kelas);
        if (!acc) continue;
        acc.scores[colKey] = Number(s.nilai);
        hasAnyScore = true;
      }
      if (hasAnyScore) {
        if (t.guru?.nama) guruNamesSeen.add(t.guru.nama);
        if (!colKeysUsed.has(colKey)) {
          colKeysUsed.add(colKey);
          colDefs.push({
            key: colKey,
            label: formatColLabel(t.judul || "Tugas", t.mataPelajaran, t.kelas),
          });
        }
      }
    }
  }

  // B. Kuis (HANYA jika peminta adalah guru pemilik)
  if (includeKuis) {
    const kuisList: any[] = await Kuis.find(baseQuery)
      .populate("guru", "nama")
      .populate("attempts.siswa", "nama nis kelas jurusan")
      .sort({ createdAt: 1 })
      .lean();

    for (const k of kuisList) {
      const colKey = `kuis:${k._id}`;
      let hasAnyScore = false;
      for (const a of k.attempts || []) {
        const acc = ensureStudent(a.siswa, k.kelas);
        if (!acc) continue;
        acc.scores[colKey] = Number(a.skor ?? 0);
        hasAnyScore = true;
      }
      if (hasAnyScore) {
        if (k.guru?.nama) guruNamesSeen.add(k.guru.nama);
        if (!colKeysUsed.has(colKey)) {
          colKeysUsed.add(colKey);
          colDefs.push({
            key: colKey,
            label: formatColLabel(k.judul || "Kuis", k.mataPelajaran, k.kelas),
          });
        }
      }
    }
  }

  // C. Nilai Manual / koleksi Nilai
  // Jika peminta bukan guru, buang baris jenis "kuis"!
  const nilaiQuery: Record<string, unknown> = { ...baseQuery };
  if (jurusanFilter) nilaiQuery.jurusan = jurusanFilter;
  if (jenisNilaiFilter) {
    if (!isGuruPeminta && jenisNilaiFilter === "kuis") {
      nilaiQuery.jenis = "__blocked_kuis__";
    } else {
      nilaiQuery.jenis = jenisNilaiFilter;
    }
  } else if (!isGuruPeminta) {
    nilaiQuery.jenis = { $ne: "kuis" };
  }

  const nilaiDocs: any[] = await Nilai.find(nilaiQuery)
    .populate("guru", "nama")
    .populate("siswa", "nama nis kelas jurusan")
    .sort({ createdAt: 1 })
    .lean();

  // Hitung indeks kemunculan per (siswa, jenis, mapel, kelas) supaya tidak saling menimpa
  const studentJenisCount = new Map<string, number>();
  const nilaiSlotMeta = new Map<string, { jenis: string; mapel: string; kelas: string; occ: number }>();

  for (const n of nilaiDocs) {
    if (!isGuruPeminta && n.jenis === "kuis") continue;
    const acc = ensureStudent(n.siswa, n.kelas);
    if (!acc) continue;

    const jenisKey = n.jenis || "penilaian_manual";
    const mKey = n.mataPelajaran || "";
    const kKey = n.kelas || acc.kelas || "";
    const countKey = `${acc.siswaId}|${jenisKey}|${!mapelFilter ? mKey : ""}|${!kelasFilter ? kKey : ""}`;
    const occ = (studentJenisCount.get(countKey) || 0) + 1;
    studentJenisCount.set(countKey, occ);

    const colKey = `nilai:${jenisKey}:${!mapelFilter ? mKey : ""}:${!kelasFilter ? kKey : ""}:${occ}`;
    acc.scores[colKey] = Number(n.nilai);

    if (n.guru?.nama) guruNamesSeen.add(n.guru.nama);
    if (!nilaiSlotMeta.has(colKey)) {
      nilaiSlotMeta.set(colKey, { jenis: jenisKey, mapel: mKey, kelas: kKey, occ });
    }
  }

  // Hitung max occurrence per (jenis, mapel, kelas) untuk menentukan label kolom
  const maxOccMap = new Map<string, number>();
  for (const meta of nilaiSlotMeta.values()) {
    const groupKey = `${meta.jenis}|${!mapelFilter ? meta.mapel : ""}|${!kelasFilter ? meta.kelas : ""}`;
    maxOccMap.set(groupKey, Math.max(maxOccMap.get(groupKey) || 1, meta.occ));
  }

  for (const [colKey, meta] of nilaiSlotMeta.entries()) {
    const groupKey = `${meta.jenis}|${!mapelFilter ? meta.mapel : ""}|${!kelasFilter ? meta.kelas : ""}`;
    const maxOcc = maxOccMap.get(groupKey) || 1;
    const baseLabel = JENIS_LABEL[meta.jenis] || meta.jenis;
    const withOcc = maxOcc > 1 ? `${baseLabel} ${meta.occ}` : baseLabel;
    colDefs.push({
      key: colKey,
      label: formatColLabel(withOcc, meta.mapel, meta.kelas),
    });
  }

  const columns: RekapColumn[] = [
    { key: "no", label: "No", align: "center", isNumeric: true },
    { key: "nis", label: "NIS", align: "left" },
    { key: "nama", label: "Nama", align: "left" },
  ];
  if (!kelasFilter) {
    columns.push({ key: "kelas", label: "Kelas", align: "left" });
  }
  for (const c of colDefs) {
    columns.push({
      key: c.key,
      label: c.label,
      align: "right",
      isNumeric: true,
      isScore: true,
    });
  }
  columns.push({ key: "rataRata", label: "Rata-rata", align: "right", isNumeric: true, isScore: true });
  columns.push({ key: "keterangan", label: "Keterangan", align: "center" });

  const sortedStudents = Array.from(studentMap.values()).sort(
    (a, b) => a.kelas.localeCompare(b.kelas, "id") || a.nama.localeCompare(b.nama, "id")
  );

  const allRows: RekapRow[] = sortedStudents.map((st, idx) => {
    const scoreVals = colDefs
      .map((c) => st.scores[c.key])
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));

    const rataRata = scoreVals.length
      ? round1(scoreVals.reduce((acc, v) => acc + v, 0) / scoreVals.length)
      : 0;
    const isRemed = scoreVals.length > 0 && rataRata < kkm;
    const keterangan: "Remed" | "Tuntas" = isRemed ? "Remed" : "Tuntas";

    const values: Record<string, string | number | null> = {
      no: idx + 1,
      nis: st.nis,
      nama: st.nama,
      rataRata,
      keterangan,
    };
    if (!kelasFilter) values.kelas = st.kelas;
    for (const c of colDefs) {
      values[c.key] = typeof st.scores[c.key] === "number" ? st.scores[c.key] : null;
    }

    return {
      no: idx + 1,
      siswaId: st.siswaId,
      nis: st.nis,
      nama: st.nama,
      kelas: st.kelas,
      values,
      nilaiAkhir: rataRata,
      isRemed,
      keterangan,
    };
  });

  const { ringkasan, daftarRemed } = buildRingkasanAndRemed(allRows, kkm);
  const filteredRows = (hanyaRemed ? allRows.filter((r) => r.isRemed) : allRows).map((r, i) => ({
    ...r,
    no: i + 1,
    values: { ...r.values, no: i + 1 },
  }));

  let guruNama = "";
  if (isGuruPeminta && guruUser?.nama) {
    guruNama = guruUser.nama;
  } else if (guruQueryId && mongoose.Types.ObjectId.isValid(guruQueryId)) {
    const fg = (await User.findById(guruQueryId).select("nama").lean()) as { nama?: string } | null;
    guruNama = fg?.nama || "";
  } else if (guruNamesSeen.size === 1) {
    guruNama = Array.from(guruNamesSeen)[0];
  }

  return {
    jenis: "rekap",
    judulDokumen: "Rekap Nilai",
    mataPelajaran: mapelFilter || "Semua Mata Pelajaran",
    kelas: kelasFilter || "Semua Kelas",
    guruNama,
    guruInfoLabel: guruNama || "Semua Guru",
    kepsekNama,
    kkm,
    tanggalCetak,
    tanggalIso,
    hanyaRemed,
    columns,
    rows: filteredRows,
    allRowsCount: allRows.length,
    ringkasan,
    daftarRemed,
  };
}
