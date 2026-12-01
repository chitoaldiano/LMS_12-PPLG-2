// app/api/kuis/[id]/route.ts
// GET    /api/kuis/ID?siswa=ID -> info kuis & validasi akses siswa untuk layar petunjuk ujian
// RAHASIA: Jawaban benar, skor, poin, dan pembahasan tidak pernah dibocorkan ke browser siswa.
// DELETE /api/kuis/ID -> hapus kuis
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis from "@/models/Kuis";
import User from "@/models/User";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    await connectDB();
    const { id } = await params;
    const siswa = new URL(request.url).searchParams.get("siswa");

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    const kuis: any = await Kuis.findById(id).populate("guru", "nama").lean();
    if (!kuis) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    if (siswa) {
      // TODO: Ganti pemeriksaan siswaId dari query parameter ini dengan verifikasi sesi / JWT di server-side.
      if (!mongoose.Types.ObjectId.isValid(siswa)) {
        return Response.json({ success: false, message: "Data siswa tidak valid" }, { status: 400 });
      }

      const user: any = await User.findById(siswa).lean();
      if (!user || user.role !== "siswa") {
        return Response.json(
          { success: false, message: "Akses ditolak: hanya siswa yang dapat mengakses ujian ini." },
          { status: 403 }
        );
      }

      if ((user.kelas || "").trim() !== (kuis.kelas || "").trim()) {
        return Response.json(
          {
            success: false,
            bukanKelasnya: true,
            message: `Kuis ini khusus untuk kelas ${kuis.kelas}, bukan kelas ${user.kelas || "-"}.`,
          },
          { status: 403 }
        );
      }

      if (kuis.status !== "aktif") {
        return Response.json(
          { success: false, message: "Kuis ini sedang tidak aktif." },
          { status: 403 }
        );
      }

      const attempt = kuis.attempts?.find((a: any) => String(a.siswa) === siswa);

      // Jika siswa sudah pernah mengerjakan: kuis tidak bisa dibuka lagi, jangan bocorkan nilai/soal/kunci
      if (attempt) {
        return Response.json({
          success: true,
          data: {
            _id: kuis._id,
            judul: kuis.judul,
            deskripsi: kuis.deskripsi,
            mataPelajaran: kuis.mataPelajaran,
            kelas: kuis.kelas,
            durasiMenit: kuis.durasiMenit,
            guru: kuis.guru,
            jumlahSoal: Array.isArray(kuis.soal) ? kuis.soal.length : 0,
            sudahDikerjakan: true,
          },
        });
      }

      const sesiAktif = kuis.sesi?.find((s: any) => String(s.siswa) === siswa);
      const deadlineMs = kuis.deadline ? new Date(kuis.deadline).getTime() : null;
      const lewatDeadline = deadlineMs !== null && !Number.isNaN(deadlineMs) && Date.now() > deadlineMs;

      if (!sesiAktif && lewatDeadline) {
        return Response.json(
          {
            success: false,
            lewatDeadline: true,
            message: "Batas waktu pengerjaan (deadline) kuis ini telah berakhir.",
          },
          { status: 403 }
        );
      }

      return Response.json({
        success: true,
        data: {
          _id: kuis._id,
          judul: kuis.judul,
          deskripsi: kuis.deskripsi,
          mataPelajaran: kuis.mataPelajaran,
          kelas: kuis.kelas,
          durasiMenit: kuis.durasiMenit,
          deadline: kuis.deadline || null,
          guru: kuis.guru,
          jumlahSoal: Array.isArray(kuis.soal) ? kuis.soal.length : 0,
          sudahDikerjakan: false,
          sedangBerjalan: !!sesiAktif,
        },
      });
    }

    // Fallback tanpa parameter siswa: kembalikan daftar soal tanpa jawabanBenar/poin
    const soal = (kuis.soal || []).map((s: any) => ({
      pertanyaan: s.pertanyaan,
      pilihan: s.pilihan,
    }));

    return Response.json({
      success: true,
      data: {
        _id: kuis._id,
        judul: kuis.judul,
        deskripsi: kuis.deskripsi,
        mataPelajaran: kuis.mataPelajaran,
        kelas: kuis.kelas,
        durasiMenit: kuis.durasiMenit,
        guru: kuis.guru,
        jumlahSoal: soal.length,
        soal,
        sudahDikerjakan: false,
      },
    });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  try {
    await connectDB();
    const { id } = await params;
    const dihapus = await Kuis.findByIdAndDelete(id);
    if (!dihapus) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }
    return Response.json({ success: true, message: "Kuis berhasil dihapus" });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}
