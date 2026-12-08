// app/api/tugas/[id]/route.ts
// GET    /api/tugas/ID -> detail tugas + daftar submission (dengan nama siswa), buat guru review
// PUT    /api/tugas/ID -> edit tugas (guru pemilik / admin)
// DELETE /api/tugas/ID -> hapus tugas (guru pemilik / admin)

import connectDB from "@/lib/mongodb";
import Tugas from "@/models/Tugas";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function GET(request: Request, { params }: Params) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    void User;
    const { id } = await params;
    const tugas: any = await Tugas.findById(id)
      .populate("guru", "nama")
      .populate("submissions.siswa", "nama kelas")
      .lean();
    if (!tugas) {
      return Response.json({ success: false, message: "Tugas tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "siswa") {
      // Siswa hanya boleh melihat submission miliknya sendiri
      const mine = (tugas.submissions || []).filter(
        (s: any) => String(s.siswa?._id || s.siswa) === auth.session.userId
      );
      return Response.json({
        success: true,
        data: { ...tugas, submissions: mine },
      });
    }
    return Response.json({ success: true, data: tugas });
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
    const tugas = await Tugas.findById(id);
    if (!tugas) {
      return Response.json({ success: false, message: "Tugas tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(tugas.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }

    const body = await request.json();
    const deskripsi = typeof body?.deskripsi === "string" ? body.deskripsi.trim() : tugas.deskripsi || "";
    const fileUrl =
      body?.fileUrl === null
        ? null
        : typeof body?.fileUrl === "string"
        ? body.fileUrl.trim() || null
        : tugas.fileUrl;

    if (!deskripsi && !fileUrl) {
      return Response.json(
        { success: false, message: "Isi deskripsi tugas atau unggah file PDF tugas terlebih dahulu" },
        { status: 400 }
      );
    }

    if (
      fileUrl &&
      !fileUrl.startsWith("data:application/pdf") &&
      !fileUrl.startsWith("/api/files/") &&
      !/^https?:\/\//i.test(fileUrl)
    ) {
      return Response.json(
        { success: false, message: "Lampiran tugas guru harus berupa file PDF yang valid" },
        { status: 400 }
      );
    }

    const update: Record<string, unknown> = {
      deskripsi,
      fileUrl,
      namaFile: fileUrl ? body?.namaFile || tugas.namaFile || "tugas.pdf" : null,
    };
    if (typeof body?.judul === "string" && body.judul.trim()) update.judul = body.judul.trim();
    if (typeof body?.mataPelajaran === "string" && body.mataPelajaran.trim()) {
      update.mataPelajaran = body.mataPelajaran.trim();
    }
    if (typeof body?.kelas === "string" && body.kelas.trim()) update.kelas = body.kelas.trim();
    if (body?.deadline) {
      const parsed = new Date(body.deadline);
      if (Number.isNaN(parsed.getTime())) {
        return Response.json({ success: false, message: "Format deadline tidak valid" }, { status: 400 });
      }
      update.deadline = parsed;
    }

    const updated = await Tugas.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    return Response.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui tugas";
    return Response.json({ success: false, message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const tugas = await Tugas.findById(id);
    if (!tugas) {
      return Response.json({ success: false, message: "Tugas tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(tugas.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }
    await Tugas.findByIdAndDelete(id);
    return Response.json({ success: true, message: "Tugas berhasil dihapus" });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}
