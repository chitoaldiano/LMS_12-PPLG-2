// app/api/kuis/[id]/simpan/route.ts
// PUT /api/kuis/ID/simpan -> Simpan sementara jawaban, ragu-ragu, dan jumlah pelanggaran pada sesi ujian.

import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis, { type ISesi } from "@/models/Kuis";
import { mapDisplayToOriginalJawaban, mapDisplayToOriginalRagu } from "@/lib/ujianSession";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

const GRACE_PERIOD_MS = 60 * 1000;

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["siswa"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const { jawaban, ragu, pelanggaran } = body || {};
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
        { success: false, sudahDikerjakan: true, message: "Kuis sudah dikumpulkan." },
        { status: 409 }
      );
    }

    const sesi: ISesi | undefined = kuis.sesi?.find((s: ISesi) => String(s.siswa) === siswaKey);
    if (!sesi) {
      return Response.json(
        { success: false, message: "Sesi ujian tidak ditemukan." },
        { status: 404 }
      );
    }

    const nowMs = Date.now();
    const berakhirMs = new Date(sesi.berakhir).getTime();
    if (nowMs > berakhirMs + GRACE_PERIOD_MS) {
      return Response.json(
        {
          success: false,
          waktuHabis: true,
          message: "Batas waktu penyimpanan sesi telah berakhir.",
        },
        { status: 403 }
      );
    }

    const updateSet: Record<string, unknown> = {};

    if (Array.isArray(jawaban)) {
      updateSet["sesi.$.jawaban"] = mapDisplayToOriginalJawaban(jawaban, kuis.soal || [], sesi);
    }

    if (Array.isArray(ragu)) {
      updateSet["sesi.$.ragu"] = mapDisplayToOriginalRagu(ragu, kuis.soal || [], sesi);
    }

    if (typeof pelanggaran === "number" && Number.isFinite(pelanggaran)) {
      updateSet["sesi.$.pelanggaran"] = Math.max(sesi.pelanggaran ?? 0, Math.floor(pelanggaran));
    }

    if (Object.keys(updateSet).length > 0) {
      await Kuis.updateOne(
        { _id: id, "sesi.siswa": sesi.siswa },
        { $set: updateSet }
      );
    }

    return Response.json({
      success: true,
      waktuServer: new Date().toISOString(),
    });
  } catch (error: any) {
    return Response.json(
      { success: false, message: error?.message || "Gagal menyimpan jawaban sementara" },
      { status: 500 }
    );
  }
}
