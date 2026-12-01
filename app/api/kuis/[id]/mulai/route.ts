// app/api/kuis/[id]/mulai/route.ts
// POST /api/kuis/ID/mulai -> Memulai atau melanjutkan sesi ujian CBT siswa di server.
// RAHASIA: jawabanBenar, poinBenar, dan poinSalah TIDAK pernah dikirim ke browser siswa.

import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis, { type ISesi } from "@/models/Kuis";
import User from "@/models/User";
import { buildClientSoalAndState, createShuffleMapping } from "@/lib/ujianSession";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json().catch(() => ({}));
    const siswaId = body?.siswaId;

    // TODO: Ganti pemeriksaan siswaId kiriman klien ini dengan verifikasi sesi / JWT di server-side
    // setelah sistem autentikasi terpusat diimplementasikan.
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }
    if (!siswaId || !mongoose.Types.ObjectId.isValid(String(siswaId))) {
      return Response.json({ success: false, message: "ID siswa tidak valid" }, { status: 400 });
    }

    const [user, kuisAwal] = await Promise.all([
      User.findById(siswaId).lean(),
      Kuis.findById(id).populate("guru", "nama").lean(),
    ]);

    if (!kuisAwal) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    if (kuisAwal.status !== "aktif") {
      return Response.json(
        { success: false, message: "Kuis ini sedang tidak aktif." },
        { status: 403 }
      );
    }

    if (!user || user.role !== "siswa") {
      return Response.json(
        { success: false, message: "Akses ditolak: hanya akun siswa yang dapat mengikuti ujian." },
        { status: 403 }
      );
    }

    if ((user.kelas || "").trim() !== (kuisAwal.kelas || "").trim()) {
      return Response.json(
        {
          success: false,
          message: `Kuis ini hanya untuk kelas ${kuisAwal.kelas}, bukan kelas ${user.kelas || "-"}.`,
        },
        { status: 403 }
      );
    }

    const siswaKey = String(user._id);
    if (kuisAwal.attempts?.some((a) => String(a.siswa) === siswaKey)) {
      return Response.json(
        {
          success: false,
          sudahDikerjakan: true,
          message: "Kuis ini sudah pernah kamu kerjakan.",
        },
        { status: 409 }
      );
    }

    let kuisDok: any = kuisAwal;
    let sesi: ISesi | undefined = kuisDok.sesi?.find((s: ISesi) => String(s.siswa) === siswaKey);

    if (!sesi) {
      const mulai = new Date();
      const deadlineMs = kuisAwal.deadline ? new Date(kuisAwal.deadline).getTime() : null;
      if (deadlineMs !== null && !Number.isNaN(deadlineMs) && mulai.getTime() > deadlineMs) {
        return Response.json(
          {
            success: false,
            lewatDeadline: true,
            message: "Batas waktu pengerjaan (deadline) kuis ini telah berakhir.",
          },
          { status: 403 }
        );
      }

      const durasiMs = Math.max(1, Number(kuisAwal.durasiMenit) || 30) * 60 * 1000;
      const berakhirDurasiMs = mulai.getTime() + durasiMs;
      const berakhirMs =
        deadlineMs !== null && !Number.isNaN(deadlineMs)
          ? Math.min(berakhirDurasiMs, deadlineMs)
          : berakhirDurasiMs;
      const berakhir = new Date(berakhirMs);
      const jumlahSoal = Array.isArray(kuisAwal.soal) ? kuisAwal.soal.length : 0;

      const newSesi: ISesi = {
        siswa: user._id as mongoose.Types.ObjectId,
        mulai,
        berakhir,
        jawaban: Array(jumlahSoal).fill(-1),
        ragu: [],
        pelanggaran: 0,
        ...(kuisAwal.acak ? createShuffleMapping(kuisAwal.soal) : {}),
      };

      const updated = await Kuis.findOneAndUpdate(
        {
          _id: id,
          status: "aktif",
          "attempts.siswa": { $ne: user._id },
          "sesi.siswa": { $ne: user._id },
        },
        { $push: { sesi: newSesi } },
        { new: true }
      )
        .populate("guru", "nama")
        .lean();

      if (updated) {
        kuisDok = updated;
        sesi = updated.sesi?.find((s: ISesi) => String(s.siswa) === siswaKey);
      } else {
        // Kemungkinan permintaan bersamaan sudah membuat sesi atau mengumpulkan attempt
        const refreshed: any = await Kuis.findById(id).populate("guru", "nama").lean();
        if (!refreshed) {
          return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
        }
        if (refreshed.attempts?.some((a: any) => String(a.siswa) === siswaKey)) {
          return Response.json(
            {
              success: false,
              sudahDikerjakan: true,
              message: "Kuis ini sudah pernah kamu kerjakan.",
            },
            { status: 409 }
          );
        }
        kuisDok = refreshed;
        sesi = refreshed.sesi?.find((s: ISesi) => String(s.siswa) === siswaKey);
      }
    }

    if (!sesi) {
      return Response.json(
        { success: false, message: "Gagal membuat sesi ujian." },
        { status: 500 }
      );
    }

    const { soal, jawaban, ragu } = buildClientSoalAndState(kuisDok.soal || [], sesi);

    return Response.json({
      success: true,
      data: {
        _id: kuisDok._id,
        judul: kuisDok.judul,
        deskripsi: kuisDok.deskripsi,
        mataPelajaran: kuisDok.mataPelajaran,
        kelas: kuisDok.kelas,
        durasiMenit: kuisDok.durasiMenit,
        deadline: kuisDok.deadline || null,
        guru: kuisDok.guru,
        soal,
        jawaban,
        ragu,
        pelanggaran: sesi.pelanggaran ?? 0,
        mulai: sesi.mulai,
        berakhir: sesi.berakhir,
        waktuServer: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    return Response.json(
      { success: false, message: error?.message || "Gagal memulai sesi ujian" },
      { status: 500 }
    );
  }
}
