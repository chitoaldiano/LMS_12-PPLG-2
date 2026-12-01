// lib/ujianSession.ts
// Helper untuk pengelolaan sesi ujian CBT, normalisasi jawaban, dan pengacakan soal/pilihan per siswa.
// RAHASIA: Helper ini memastikan field jawabanBenar, poinBenar, dan poinSalah TIDAK pernah dikirim ke browser siswa.

import type { ISesi, ISoal } from "@/models/Kuis";

export interface ClientSoalItem {
  pertanyaan: string;
  pilihan: string[];
}

export function shuffleIndices(length: number): number[] {
  const arr = Array.from({ length }, (_, i) => i);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function createShuffleMapping(soal: ISoal[]): {
  urutanSoal: number[];
  urutanPilihan: number[][];
} {
  return {
    urutanSoal: shuffleIndices(soal.length),
    urutanPilihan: soal.map((s) => shuffleIndices(s.pilihan.length)),
  };
}

export function hasValidShuffle(
  sesi: Pick<ISesi, "urutanSoal" | "urutanPilihan"> | undefined,
  soal: ISoal[]
): boolean {
  if (!sesi || !Array.isArray(sesi.urutanSoal) || !Array.isArray(sesi.urutanPilihan)) {
    return false;
  }
  if (sesi.urutanSoal.length !== soal.length || sesi.urutanPilihan.length !== soal.length) {
    return false;
  }
  return soal.every((s, origIdx) => {
    const optMap = sesi.urutanPilihan?.[origIdx];
    return Array.isArray(optMap) && optMap.length === s.pilihan.length;
  });
}

/**
 * Mengubah soal & state sesi (yang disimpan berdasarkan index asli) ke urutan tampil siswa.
 * Membuang jawabanBenar, poinBenar, dan poinSalah.
 */
export function buildClientSoalAndState(
  soal: ISoal[],
  sesi: Pick<ISesi, "jawaban" | "ragu" | "urutanSoal" | "urutanPilihan">
): {
  soal: ClientSoalItem[];
  jawaban: number[];
  ragu: number[];
} {
  const shuffled = hasValidShuffle(sesi, soal);
  const urutanSoal = shuffled ? sesi.urutanSoal! : soal.map((_, i) => i);

  const clientSoal: ClientSoalItem[] = [];
  const clientJawaban: number[] = [];

  for (let displayIdx = 0; displayIdx < urutanSoal.length; displayIdx++) {
    const origQ = urutanSoal[displayIdx];
    const s = soal[origQ];
    const optOrder = shuffled ? sesi.urutanPilihan![origQ] : s.pilihan.map((_, i) => i);

    clientSoal.push({
      pertanyaan: s.pertanyaan,
      pilihan: optOrder.map((origOpt) => s.pilihan[origOpt]),
    });

    const savedOrigOpt = typeof sesi.jawaban?.[origQ] === "number" ? sesi.jawaban[origQ] : -1;
    if (savedOrigOpt < 0 || savedOrigOpt >= s.pilihan.length) {
      clientJawaban.push(-1);
    } else {
      const displayOpt = shuffled ? optOrder.indexOf(savedOrigOpt) : savedOrigOpt;
      clientJawaban.push(displayOpt >= 0 ? displayOpt : -1);
    }
  }

  const savedRagu = Array.isArray(sesi.ragu) ? sesi.ragu : [];
  const clientRagu = Array.from(
    new Set(
      savedRagu
        .map((origQ) => (shuffled ? urutanSoal.indexOf(origQ) : origQ))
        .filter((d) => Number.isInteger(d) && d >= 0 && d < soal.length)
    )
  );

  return {
    soal: clientSoal,
    jawaban: clientJawaban,
    ragu: clientRagu,
  };
}

/**
 * Mengonversi jawaban kiriman klien (urutan tampil) ke index soal & pilihan asli untuk disimpan/dinilai.
 */
export function mapDisplayToOriginalJawaban(
  clientJawaban: unknown[],
  soal: ISoal[],
  sesi: Pick<ISesi, "urutanSoal" | "urutanPilihan">
): number[] {
  const shuffled = hasValidShuffle(sesi, soal);
  const urutanSoal = shuffled ? sesi.urutanSoal! : soal.map((_, i) => i);
  const result = Array(soal.length).fill(-1);

  for (let displayIdx = 0; displayIdx < urutanSoal.length; displayIdx++) {
    const origQ = urutanSoal[displayIdx];
    const rawVal = clientJawaban[displayIdx];
    const displayOpt = typeof rawVal === "number" && Number.isInteger(rawVal) ? rawVal : -1;
    const optCount = soal[origQ].pilihan.length;

    if (displayOpt < 0 || displayOpt >= optCount) {
      result[origQ] = -1;
      continue;
    }

    const origOpt = shuffled ? sesi.urutanPilihan![origQ][displayOpt] : displayOpt;
    result[origQ] = typeof origOpt === "number" && origOpt >= 0 && origOpt < optCount ? origOpt : -1;
  }

  return result;
}

/**
 * Mengonversi daftar index ragu-ragu dari urutan tampil ke index soal asli.
 */
export function mapDisplayToOriginalRagu(
  clientRagu: unknown[],
  soal: ISoal[],
  sesi: Pick<ISesi, "urutanSoal" | "urutanPilihan">
): number[] {
  const shuffled = hasValidShuffle(sesi, soal);
  const urutanSoal = shuffled ? sesi.urutanSoal! : soal.map((_, i) => i);
  const set = new Set<number>();

  for (const item of clientRagu) {
    if (typeof item !== "number" || !Number.isInteger(item)) continue;
    if (item < 0 || item >= urutanSoal.length) continue;
    const origQ = urutanSoal[item];
    if (origQ >= 0 && origQ < soal.length) {
      set.add(origQ);
    }
  }

  return Array.from(set);
}

/**
 * Menormalkan array jawaban asli (misalnya dari sesi.jawaban) agar panjangnya tepat sama dengan jumlah soal.
 */
export function normalizeOriginalJawaban(savedJawaban: unknown[], soal: ISoal[]): number[] {
  return soal.map((s, i) => {
    const val = savedJawaban?.[i];
    if (typeof val === "number" && Number.isInteger(val) && val >= 0 && val < s.pilihan.length) {
      return val;
    }
    return -1;
  });
}
