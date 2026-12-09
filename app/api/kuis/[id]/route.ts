// app/api/kuis/[id]/route.ts
// GET    /api/kuis/ID?siswa=ID -> info kuis & validasi akses siswa untuk layar petunjuk ujian
// GET    /api/kuis/ID?mode=edit -> detail lengkap kuis (hanya guru pemilik / admin) untuk keperluan edit
// RAHASIA: Jawaban benar, skor, poin, dan pembahasan tidak pernah dibocorkan ke browser siswa.
// PUT    /api/kuis/ID -> edit kuis / toggle status aktif-nonaktif
// DELETE /api/kuis/ID -> hapus kuis
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import Kuis from "@/models/Kuis";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const sp = new URL(request.url).searchParams;
    const siswaParam = sp.get("siswa");
    const mode = sp.get("mode");
    const siswa = auth.session.role === "siswa" ? auth.session.userId : siswaParam;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    const kuis: any = await Kuis.findById(id).populate("guru", "nama").lean();
    if (!kuis) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    if (mode === "edit") {
      if (auth.session.role !== "guru" && auth.session.role !== "admin") {
        return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
      }
      const pemilikId = String(kuis.guru?._id || kuis.guru);
      if (auth.session.role === "guru" && pemilikId !== auth.session.userId) {
        return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
      }
      return Response.json({ success: true, data: kuis });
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

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }

    const kuis = await Kuis.findById(id);
    if (!kuis) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(kuis.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }

    const body = await request.json();
    const update: Record<string, unknown> = {};
    if (typeof body?.judul === "string" && body.judul.trim()) update.judul = body.judul.trim();
    if (typeof body?.deskripsi === "string") update.deskripsi = body.deskripsi;
    if (typeof body?.mataPelajaran === "string" && body.mataPelajaran.trim()) {
      update.mataPelajaran = body.mataPelajaran.trim();
    }
    if (typeof body?.kelas === "string" && body.kelas.trim()) update.kelas = body.kelas.trim();
    if (body?.durasiMenit !== undefined) {
      const durasi = Number(body.durasiMenit);
      if (Number.isFinite(durasi) && durasi >= 1) update.durasiMenit = durasi;
    }
    if (body?.deadline !== undefined) {
      if (!body.deadline) {
        update.deadline = null;
      } else {
        const d = new Date(body.deadline);
        if (Number.isNaN(d.getTime())) {
          return Response.json({ success: false, message: "Format deadline tidak valid" }, { status: 400 });
        }
        update.deadline = d;
      }
    }
    if (typeof body?.acak === "boolean") update.acak = body.acak;
    if (typeof body?.tampilkanNilai === "boolean") update.tampilkanNilai = body.tampilkanNilai;
    if (body?.status === "aktif" || body?.status === "nonaktif") update.status = body.status;
    if (Array.isArray(body?.soal) && body.soal.length > 0) update.soal = body.soal;

    const updated = await Kuis.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    return Response.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui kuis";
    return Response.json({ success: false, message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const kuis = await Kuis.findById(id);
    if (!kuis) {
      return Response.json({ success: false, message: "Kuis tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(kuis.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }
    await Kuis.findByIdAndDelete(id);
    return Response.json({ success: true, message: "Kuis berhasil dihapus" });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}
