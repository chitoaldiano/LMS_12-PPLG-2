// app/api/nilai/saya/route.ts
// GET /api/nilai/saya -> rekap nilai terpadu untuk siswa yang sedang login
// Menggabungkan nilai Tugas (yang sudah dinilai), Kuis / Ujian CBT (jika tampilkanNilai !== false),
// dan Nilai Manual / Ujian Online dari koleksi Nilai.
// Tidak pernah membocorkan kunci jawaban, detail soal, atau nilai siswa lain.

import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import { requireSession } from "@/lib/auth";
import MataPelajaran from "@/models/MataPelajaran";
import Tugas from "@/models/Tugas";
import Kuis from "@/models/Kuis";
import Nilai from "@/models/Nilai";
import type { NilaiSiswaItem, RingkasanMapelSiswa, RingkasanNilaiSiswa, SumberNilaiSiswa } from "@/types/lms";

const round1 = (n: number) => Math.round(n * 10) / 10;

const NILAI_MANUAL_LABEL: Record<string, string> = {
  tugas: "Tugas (Manual)",
  kuis: "Kuis (Manual)",
  ujian_online: "Ujian Online",
  penilaian_manual: "Penilaian Manual",
};

const NILAI_MANUAL_JUDUL: Record<string, string> = {
  tugas: "Penilaian Tugas",
  kuis: "Penilaian Kuis",
  ujian_online: "Ujian Online",
  penilaian_manual: "Penilaian Manual",
};

function toIsoStringOrNull(val: unknown): string | null {
  if (!val) return null;
  const d = new Date(val as string | number | Date);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function GET() {
  const auth = await requireSession(["siswa"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const siswaId = auth.session.userId;
    if (!mongoose.Types.ObjectId.isValid(siswaId)) {
      return Response.json({ success: false, message: "Identitas siswa tidak valid" }, { status: 400 });
    }

    const [mapelDocs, tugasDocs, kuisDocs, nilaiDocs] = await Promise.all([
      MataPelajaran.find().select("nama kkm").lean(),
      Tugas.find({ "submissions.siswa": siswaId }).populate("guru", "nama").lean(),
      Kuis.find({ "attempts.siswa": siswaId })
        .select("judul mataPelajaran guru tampilkanNilai createdAt attempts")
        .populate("guru", "nama")
        .lean(),
      Nilai.find({ siswa: siswaId }).populate("guru", "nama").lean(),
    ]);

    const kkmMap = new Map<string, number>();
    for (const m of mapelDocs as Array<{ nama?: string; kkm?: number }>) {
      if (m.nama && typeof m.kkm === "number" && Number.isFinite(m.kkm)) {
        kkmMap.set(m.nama.trim().toLowerCase(), m.kkm);
      }
    }
    const getKkm = (mapel: string) => kkmMap.get(mapel.trim().toLowerCase()) ?? 75;

    const items: NilaiSiswaItem[] = [];

    // 1. Nilai Tugas (dari Tugas.submissions yang sudah diberi nilai guru)
    for (const t of tugasDocs as Array<Record<string, any>>) {
      const sub = Array.isArray(t.submissions)
        ? t.submissions.find((s: any) => String(s.siswa) === siswaId)
        : null;
      if (!sub || sub.nilai == null) continue;

      const nilaiNum = Number(sub.nilai);
      if (!Number.isFinite(nilaiNum)) continue;

      const mapel = String(t.mataPelajaran || "-");
      const kkm = getKkm(mapel);
      items.push({
        id: `tugas:${t._id}`,
        sumber: "tugas",
        jenis: "tugas",
        jenisLabel: "Tugas",
        judul: String(t.judul || "Tugas"),
        mataPelajaran: mapel,
        guruNama: typeof t.guru === "object" && t.guru?.nama ? String(t.guru.nama) : "Guru",
        nilai: nilaiNum,
        catatan: sub.catatan ? String(sub.catatan) : null,
        tanggal: toIsoStringOrNull(sub.waktuKumpul || t.createdAt),
        kkm,
        isRemed: nilaiNum < kkm,
      });
    }

    // 2. Nilai Kuis / Ujian Online CBT (dari Kuis.attempts milik siswa ini saja)
    for (const k of kuisDocs as Array<Record<string, any>>) {
      const attempt = Array.isArray(k.attempts)
        ? k.attempts.find((a: any) => String(a.siswa) === siswaId)
        : null;
      if (!attempt) continue;

      const mapel = String(k.mataPelajaran || "-");
      const kkm = getKkm(mapel);
      const disembunyikan = k.tampilkanNilai === false;
      const skorNum = Number(attempt.skor ?? 0);
      const nilaiValid = !disembunyikan && Number.isFinite(skorNum) ? skorNum : null;

      items.push({
        id: `kuis:${k._id}`,
        sumber: "kuis",
        jenis: "kuis",
        jenisLabel: "Kuis / Ujian CBT",
        judul: String(k.judul || "Kuis / Ujian"),
        mataPelajaran: mapel,
        guruNama: typeof k.guru === "object" && k.guru?.nama ? String(k.guru.nama) : "Guru",
        nilai: nilaiValid,
        nilaiDisembunyikan: disembunyikan,
        catatan: null,
        tanggal: toIsoStringOrNull(attempt.waktuSelesai || k.createdAt),
        kkm,
        isRemed: nilaiValid !== null && nilaiValid < kkm,
      });
    }

    // 3. Nilai dari koleksi Nilai (input manual guru: penilaian_manual, ujian_online, tugas, kuis)
    for (const n of nilaiDocs as Array<Record<string, any>>) {
      const nilaiNum = Number(n.nilai);
      if (!Number.isFinite(nilaiNum)) continue;

      const jenis = (n.jenis || "penilaian_manual") as SumberNilaiSiswa;
      const mapel = String(n.mataPelajaran || "-");
      const kkm = getKkm(mapel);

      items.push({
        id: `nilai:${n._id}`,
        sumber: "nilai_manual",
        jenis,
        jenisLabel: NILAI_MANUAL_LABEL[jenis] || "Penilaian Manual",
        judul: NILAI_MANUAL_JUDUL[jenis] || "Penilaian",
        mataPelajaran: mapel,
        guruNama: typeof n.guru === "object" && n.guru?.nama ? String(n.guru.nama) : "Guru",
        nilai: nilaiNum,
        catatan: null,
        tanggal: toIsoStringOrNull(n.createdAt || n.updatedAt),
        kkm,
        isRemed: nilaiNum < kkm,
      });
    }

    items.sort((a, b) => {
      const ta = a.tanggal ? new Date(a.tanggal).getTime() : 0;
      const tb = b.tanggal ? new Date(b.tanggal).getTime() : 0;
      return tb - ta;
    });

    const scoredItems = items.filter((item): item is NilaiSiswaItem & { nilai: number } => item.nilai !== null);
    const totalItem = scoredItems.length;
    const totalSkor = scoredItems.reduce((acc, item) => acc + item.nilai, 0);
    const tuntas = scoredItems.filter((item) => !item.isRemed).length;
    const remed = totalItem - tuntas;

    const ringkasan: RingkasanNilaiSiswa = {
      totalItem,
      rataRata: totalItem > 0 ? round1(totalSkor / totalItem) : null,
      tertinggi: totalItem > 0 ? Math.max(...scoredItems.map((i) => i.nilai)) : null,
      terendah: totalItem > 0 ? Math.min(...scoredItems.map((i) => i.nilai)) : null,
      tuntas,
      remed,
    };

    const mapelGroup = new Map<
      string,
      { mataPelajaran: string; kkm: number; scores: number[]; tuntas: number; remed: number }
    >();

    for (const item of items) {
      const key = item.mataPelajaran.trim().toLowerCase();
      let grp = mapelGroup.get(key);
      if (!grp) {
        grp = {
          mataPelajaran: item.mataPelajaran,
          kkm: item.kkm,
          scores: [],
          tuntas: 0,
          remed: 0,
        };
        mapelGroup.set(key, grp);
      }
      if (item.nilai !== null) {
        grp.scores.push(item.nilai);
        if (item.isRemed) grp.remed += 1;
        else grp.tuntas += 1;
      }
    }

    const ringkasanMapel: RingkasanMapelSiswa[] = Array.from(mapelGroup.values())
      .map((g) => ({
        mataPelajaran: g.mataPelajaran,
        kkm: g.kkm,
        jumlahNilai: g.scores.length,
        rataRata: g.scores.length > 0 ? round1(g.scores.reduce((a, b) => a + b, 0) / g.scores.length) : null,
        tuntas: g.tuntas,
        remed: g.remed,
      }))
      .sort((a, b) => a.mataPelajaran.localeCompare(b.mataPelajaran, "id"));

    return Response.json({
      success: true,
      data: {
        items,
        ringkasan,
        ringkasanMapel,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat nilai siswa";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
