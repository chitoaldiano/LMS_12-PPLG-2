// lib/syncRelasi.ts
// Sinkronisasi relasi otomatis antar koleksi: User (guru/siswa) <-> MataPelajaran <-> Kelas.

import type { Types } from "mongoose";
import Kelas from "@/models/Kelas";
import MataPelajaran from "@/models/MataPelajaran";
import User from "@/models/User";
import { parseKelasMeta, generateEmailFromName } from "@/lib/adminHelpers";
import { KATALOG_MAPEL_KEJURUAN, KATALOG_MAPEL_UMUM } from "@/lib/mapelCatalog";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Memastikan dokumen Kelas ada di database. Jika belum ada dan autoCreate=true,
 * otomatis membuat dokumen Kelas berdasarkan namaKelas dan jurusan.
 */
export async function resolveOrCreateKelas(
  namaKelasRaw: string,
  jurusanRaw?: string,
  autoCreate = false
): Promise<{ namaKelas: string; jurusan: string; created: boolean } | null> {
  const namaTrim = namaKelasRaw.trim();
  if (!namaTrim) return null;

  const existing = await Kelas.findOne({
    namaKelas: new RegExp(`^${escapeRegex(namaTrim)}$`, "i"),
  }).lean();

  if (existing) {
    return {
      namaKelas: existing.namaKelas,
      jurusan: existing.jurusan,
      created: false,
    };
  }

  if (!autoCreate) return null;

  const parsed = parseKelasMeta(namaTrim, jurusanRaw || "UMUM");
  const jurusanFinal = (jurusanRaw || "").trim().toUpperCase() || parsed.jurusan;

  const createdDoc = await Kelas.create({
    namaKelas: parsed.namaKelas,
    tingkat: parsed.tingkat,
    jurusan: jurusanFinal,
    tahunAjaran: "2026/2027",
    kapasitas: 36,
  });

  return {
    namaKelas: createdDoc.namaKelas,
    jurusan: createdDoc.jurusan,
    created: true,
  };
}

/**
 * Menormalkan daftar nama mapel terhadap koleksi MataPelajaran (dan opsional auto-create dari katalog).
 */
export async function resolveMapelNames(
  inputNames: string[],
  autoCreateFromCatalog = false
): Promise<string[]> {
  const cleaned = Array.from(
    new Set(inputNames.map((n) => n.trim()).filter(Boolean))
  );
  if (cleaned.length === 0) return [];

  const allMapel = await MataPelajaran.find({}, "nama").lean();
  const byLower = new Map<string, string>();
  for (const m of allMapel) {
    byLower.set(String(m.nama).trim().toLowerCase(), m.nama);
  }

  const catalogAll = [
    ...KATALOG_MAPEL_UMUM,
    ...Object.values(KATALOG_MAPEL_KEJURUAN).flat(),
  ];
  const catalogByLower = new Map(
    catalogAll.map((c) => [c.nama.trim().toLowerCase(), c])
  );

  const result: string[] = [];
  for (const rawName of cleaned) {
    const lower = rawName.toLowerCase();
    const matched = byLower.get(lower);
    if (matched) {
      result.push(matched);
      continue;
    }
    if (autoCreateFromCatalog) {
      const cat = catalogByLower.get(lower);
      const created = await MataPelajaran.create(
        cat
          ? {
              nama: cat.nama,
              kode: cat.kode,
              kelompok: cat.kelompok,
              jurusan: cat.jurusan || undefined,
              kkm: cat.kkmDefault,
            }
          : {
              nama: rawName,
              kelompok: "Umum",
              kkm: 75,
            }
      );
      byLower.set(lower, created.nama);
      result.push(created.nama);
    } else {
      result.push(rawName);
    }
  }

  return Array.from(new Set(result));
}

export interface PenugasanMapelInput {
  mapel: string;
  kelas?: string[];
  auto?: boolean;
}

/**
 * Mengurai string kolom "Kelas Mengajar" di import CSV/Excel.
 * Mendukung dua format:
 *   1. Per mapel: "Matematika: X PPLG 1, X PPLG 2; Basis Data: XI TJKT 1" (atau pakai "=")
 *   2. Daftar kelas datar: "X PPLG 1; X PPLG 2"
 */
export function parseKelasMengajarImport(raw: string): {
  perMapel: Map<string, string[]> | null;
  flatKelas: string[] | undefined;
} {
  const bersih = raw.trim();
  if (!bersih) return { perMapel: null, flatKelas: undefined };

  if (bersih.includes(":") || bersih.includes("=")) {
    const perMapel = new Map<string, string[]>();
    const segments = bersih.split(";").map((s) => s.trim()).filter(Boolean);
    for (const seg of segments) {
      const match = seg.match(/^([^:=]+)[:=](.+)$/);
      if (!match) continue;
      const mapelKey = match[1].trim().toLowerCase();
      const kelasList = match[2]
        .split(",")
        .map((k) => k.trim())
        .filter(Boolean);
      if (mapelKey && kelasList.length > 0) {
        perMapel.set(mapelKey, Array.from(new Set(kelasList)));
      }
    }
    if (perMapel.size > 0) {
      return { perMapel, flatKelas: undefined };
    }
  }

  const flat = bersih
    .split(/[;|,]/)
    .map((k) => k.trim())
    .filter(Boolean);
  return { perMapel: null, flatKelas: flat.length > 0 ? flat : undefined };
}

/**
 * Menyinkronkan User.mataPelajaran guru ke MataPelajaran.pengajar secara dua arah.
 * - Menghapus guru dari mapel yang sudah tidak diampu.
 * - Mendukung penugasan kelas berbeda-beda per mapel (penugasanMapel) maupun global (kelasMengajar).
 */
export async function syncGuruToMapelPengajar(
  guruId: string | Types.ObjectId,
  mapelNames: string[],
  options?: {
    kelasMengajar?: string[];
    autoAssignMatchingKelas?: boolean;
    penugasanMapel?: PenugasanMapelInput[];
  }
): Promise<void> {
  const guruIdStr = String(guruId);
  const targetNames = Array.from(
    new Set(mapelNames.map((m) => m.trim()).filter(Boolean))
  );
  const targetLower = new Set(targetNames.map((m) => m.toLowerCase()));

  const perMapelRule = new Map<string, PenugasanMapelInput>();
  if (Array.isArray(options?.penugasanMapel)) {
    for (const item of options.penugasanMapel) {
      const key = String(item?.mapel || "").trim().toLowerCase();
      if (key) {
        perMapelRule.set(key, item);
        targetLower.add(key);
      }
    }
  }

  const needKelasData =
    options?.autoAssignMatchingKelas ||
    (options?.kelasMengajar && options.kelasMengajar.length > 0) ||
    perMapelRule.size > 0;

  const semuaMapel = await MataPelajaran.find({});
  const semuaKelas = needKelasData
    ? await Kelas.find({}, "namaKelas jurusan").lean()
    : [];

  const kelasExplicitGlobal = Array.isArray(options?.kelasMengajar)
    ? options.kelasMengajar.map((k) => k.trim()).filter(Boolean)
    : null;

  for (const mapel of semuaMapel) {
    const mapelLower = String(mapel.nama).trim().toLowerCase();
    const isTarget = targetLower.has(mapelLower);
    const pengajarArr = Array.isArray(mapel.pengajar) ? mapel.pengajar : [];
    const existingIdx = pengajarArr.findIndex((p) => String(p.guru) === guruIdStr);

    if (!isTarget) {
      if (existingIdx >= 0) {
        mapel.pengajar = pengajarArr.filter((p) => String(p.guru) !== guruIdStr);
        await mapel.save();
      }
      continue;
    }

    const jurMapel = String(mapel.jurusan || "").trim().toUpperCase();
    const kelasCocokJurusan = semuaKelas.filter(
      (k) => !jurMapel || String(k.jurusan || "").trim().toUpperCase() === jurMapel
    );
    const validSet = new Set(kelasCocokJurusan.map((k) => k.namaKelas));

    const ruleMapel = perMapelRule.get(mapelLower);
    let kelasFinal: string[];

    if (ruleMapel) {
      if (ruleMapel.auto) {
        kelasFinal = kelasCocokJurusan.map((k) => k.namaKelas);
      } else {
        const requested = Array.isArray(ruleMapel.kelas)
          ? ruleMapel.kelas.map((k) => k.trim()).filter(Boolean)
          : [];
        kelasFinal =
          semuaKelas.length > 0
            ? requested.filter((k) => validSet.has(k))
            : requested;
      }
    } else if (kelasExplicitGlobal !== null) {
      kelasFinal =
        semuaKelas.length > 0
          ? kelasExplicitGlobal.filter((k) => validSet.has(k))
          : kelasExplicitGlobal;
    } else if (options?.autoAssignMatchingKelas) {
      kelasFinal = kelasCocokJurusan.map((k) => k.namaKelas);
    } else if (existingIdx >= 0) {
      kelasFinal = Array.isArray(pengajarArr[existingIdx].kelas)
        ? pengajarArr[existingIdx].kelas
        : [];
    } else {
      kelasFinal = [];
    }

    if (existingIdx >= 0) {
      pengajarArr[existingIdx].kelas = kelasFinal;
    } else {
      pengajarArr.push({ guru: guruId as Types.ObjectId, kelas: kelasFinal });
    }
    mapel.pengajar = pengajarArr;
    await mapel.save();
  }
}

/**
 * Membersihkan referensi guru saat user guru dihapus (pengajar mapel & wali kelas).
 */
export async function cleanupDeletedGuruRelations(guruId: string): Promise<void> {
  await Promise.all([
    MataPelajaran.updateMany(
      { "pengajar.guru": guruId },
      { $pull: { pengajar: { guru: guruId } } }
    ),
    Kelas.updateMany({ waliKelas: guruId }, { $unset: { waliKelas: "" } }),
  ]);
}

/**
 * Menghasilkan email guru yang dijamin unik di koleksi User.
 */
export async function generateUniqueGuruEmail(nama: string): Promise<string> {
  const baseEmail = generateEmailFromName(nama);
  const [local, domain] = baseEmail.split("@");
  let candidate = baseEmail;
  let counter = 1;

  while (await User.exists({ email: candidate })) {
    counter++;
    candidate = `${local}${counter}@${domain}`;
  }
  return candidate;
}
