// lib/adminHelpers.ts
// Utilitas bersama untuk parsing nama kelas, saran email otomatis, dan pembuatan password default.

export type TingkatKelas = "X" | "XI" | "XII";

const TINGKAT_MAP: Record<string, TingkatKelas> = {
  "10": "X",
  X: "X",
  "11": "XI",
  XI: "XI",
  "12": "XII",
  XII: "XII",
};

/**
 * Mengurai nama kelas (misal "X PPLG 1", "11 TJKT Plus", "XII MPLB 2") menjadi tingkat dan jurusan.
 */
export function parseKelasMeta(namaKelas: string, fallbackJurusan = "UMUM"): {
  namaKelas: string;
  tingkat: TingkatKelas;
  jurusan: string;
} {
  const bersih = namaKelas.trim().replace(/\s+/g, " ");
  const parts = bersih.split(" ").filter(Boolean);

  let tingkat: TingkatKelas = "X";
  let idxJurusan = 0;

  if (parts.length > 0) {
    const token0 = parts[0].toUpperCase();
    if (TINGKAT_MAP[token0]) {
      tingkat = TINGKAT_MAP[token0];
      idxJurusan = 1;
    }
  }

  let jurusan = fallbackJurusan.trim().toUpperCase() || "UMUM";
  if (parts.length > idxJurusan && parts[idxJurusan]) {
    const kandidat = parts[idxJurusan].toUpperCase();
    if (!/^\d+$/.test(kandidat)) {
      jurusan = kandidat;
    }
  }

  return { namaKelas: bersih, tingkat, jurusan };
}

/**
 * Menghasilkan saran email login dari nama lengkap guru (tanpa spasi/gelar).
 */
export function generateEmailFromName(nama: string, domain = "sekolah.sch.id"): string {
  const tanpaGelar = nama
    .split(",")[0]
    .replace(/\b(S\.?Pd\.?|M\.?Pd\.?|S\.?Kom\.?|M\.?Kom\.?|S\.?T\.?|S\.?Ag\.?|S\.?Si\.?|Drs?\.?|Ir\.?|H\.?|Hj\.?)\b/gi, "")
    .trim()
    .toLowerCase();

  const slug = tanpaGelar
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .join(".");

  const localPart = slug || "guru";
  return `${localPart}@${domain}`;
}

/**
 * Menghasilkan password awal yang mudah dibaca dan diketik ulang oleh pengguna.
 */
export function generateReadablePassword(prefix = "CN"): string {
  const angka = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}${angka}`;
}

/**
 * Menentukan nama kelas tingkat berikutnya untuk kenaikan kelas otomatis.
 */
export function getNextTingkatKelasName(namaKelas: string): {
  nextNamaKelas: string | null;
  nextTingkat: TingkatKelas | "LULUS";
} {
  const bersih = namaKelas.trim().replace(/\s+/g, " ");
  const parts = bersih.split(" ").filter(Boolean);
  if (parts.length === 0) return { nextNamaKelas: null, nextTingkat: "LULUS" };

  const first = parts[0].toUpperCase();
  if (first === "X" || first === "10") {
    return { nextNamaKelas: ["XI", ...parts.slice(1)].join(" "), nextTingkat: "XI" };
  }
  if (first === "XI" || first === "11") {
    return { nextNamaKelas: ["XII", ...parts.slice(1)].join(" "), nextTingkat: "XII" };
  }
  if (first === "XII" || first === "12") {
    return { nextNamaKelas: null, nextTingkat: "LULUS" };
  }
  return { nextNamaKelas: null, nextTingkat: "LULUS" };
}
