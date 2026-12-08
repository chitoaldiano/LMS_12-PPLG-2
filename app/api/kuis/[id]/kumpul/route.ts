// app/api/kuis/[id]/kumpul/route.ts
// POST /api/kuis/ID/kumpul  body: { siswaId, jawaban?: [index,...], pelanggaran?: number, otomatis?: boolean }
// Penilaian otomatis di server berbasis poin (poinBenar dan poinSalah).
// Wajib memiliki sesi aktif. Jika melewati berakhir + 60 detik, penilaian memakai jawaban terakhir di sesi.
// RAHASIA: Hasil nilai TIDAK dikembalikan ke browser siswa.
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis, { type ISesi } from "@/models/Kuis";
import { mapDisplayToOriginalJawaban, normalizeOriginalJawaban } from "@/lib/ujianSession";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

const GRACE_PERIOD_MS = 60 * 1000;

export async function POST(request: Request, { params }: Params) {
  const auth = await requireSession(["siswa"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { jawaban, pelanggaran } = body || {};
    const siswaId = auth.session.userId;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }
    if (!siswaId || !mongoose.Types.ObjectId.isValid(String(siswaId))) {
      return Response.json({ success: false, message: "ID siswa tidak valid" }, { status: 400 });
    }

    const kuis: any = await Kuis.findById(id).lean();
    if (!kuis) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    const siswaKey = String(siswaId);
    if (kuis.attempts?.some((a: any) => String(a.siswa) === siswaKey)) {
      return Response.json(
        {
          success: false,
          sudahDikerjakan: true,
          message: "Kuis ini sudah pernah kamu kerjakan",
        },
        { status: 409 }
      );
    }

    const sesi: ISesi | undefined = kuis.sesi?.find((s: ISesi) => String(s.siswa) === siswaKey);
    if (!sesi) {
      return Response.json(
        { success: false, message: "Sesi ujian tidak ditemukan. Mulai ujian terlebih dahulu." },
        { status: 400 }
      );
    }

    const now = new Date();
    const berakhirMs = new Date(sesi.berakhir).getTime();
    const lewatBatas = now.getTime() > berakhirMs + GRACE_PERIOD_MS;

    // Jika melewati berakhir + 60 detik atau data klien tidak ada, gunakan jawaban tersimpan terakhir di sesi
    const soalList = Array.isArray(kuis.soal) ? kuis.soal : [];
    const jawabanFinal =
      lewatBatas || !Array.isArray(jawaban)
        ? normalizeOriginalJawaban(sesi.jawaban || [], soalList)
        : mapDisplayToOriginalJawaban(jawaban, soalList, sesi);

    const pelanggaranKlien =
      !lewatBatas && typeof pelanggaran === "number" && Number.isFinite(pelanggaran)
        ? Math.floor(pelanggaran)
        : 0;
    const pelanggaranFinal = Math.max(sesi.pelanggaran ?? 0, pelanggaranKlien);

    let benar = 0;
    let salah = 0;
    let kosong = 0;
    let poin = 0;
    let poinMaks = 0;

    soalList.forEach((s: any, i: number) => {
      // Kuis lama tanpa field poin dianggap poinBenar = 1 dan poinSalah = 0
      const pBenar = typeof s.poinBenar === "number" ? s.poinBenar : 1;
      const pSalah = typeof s.poinSalah === "number" ? s.poinSalah : 0;
      poinMaks += pBenar;

      const j = jawabanFinal[i];
      if (j === -1 || j === null || j === undefined) {
        kosong++;
        // Soal tidak dijawab = 0 poin
      } else if (j === s.jawabanBenar) {
        benar++;
        poin += pBenar;
      } else {
        salah++;
        poin += pSalah;
      }
    });

    const skor = poinMaks > 0 ? Math.min(100, Math.max(0, Math.round((poin / poinMaks) * 100))) : 0;

    // Update atomik untuk mencegah pengumpulan ganda dan sekaligus menghapus sesi siswa
    const updated = await Kuis.findOneAndUpdate(
      {
        _id: id,
        "attempts.siswa": { $ne: sesi.siswa },
        "sesi.siswa": sesi.siswa,
      },
      {
        $push: {
          attempts: {
            siswa: sesi.siswa,
            jawaban: jawabanFinal,
            skor,
            poin,
            poinMaks,
            benar,
            salah,
            kosong,
            pelanggaran: pelanggaranFinal,
            waktuSelesai: now,
          },
        },
        $pull: {
          sesi: { siswa: sesi.siswa },
        },
      },
      { new: true }
    );

    if (!updated) {
      return Response.json(
        {
          success: false,
          sudahDikerjakan: true,
          message: "Jawaban sudah dikumpulkan sebelumnya.",
        },
        { status: 409 }
      );
    }

    // RAHASIA: Jangan pernah kirim skor, poin, benar, atau pembahasan ke browser siswa!
    return Response.json({
      success: true,
      message: "Jawabanmu sudah terkirim. Nilai akan diberikan oleh gurumu.",
    });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}
