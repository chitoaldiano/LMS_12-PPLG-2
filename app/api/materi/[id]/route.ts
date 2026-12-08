// app/api/materi/[id]/route.ts
// PUT    /api/materi/ID -> edit materi
// DELETE /api/materi/ID -> hapus materi

import connectDB from "@/lib/mongodb";
import Materi from "@/models/Materi";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const materi = await Materi.findById(id);
    if (!materi) {
      return Response.json({ success: false, message: "Materi tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(materi.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }

    const body = await request.json();
    const update: Record<string, unknown> = {};
    if (typeof body?.judul === "string" && body.judul.trim()) update.judul = body.judul.trim();
    if (typeof body?.mataPelajaran === "string" && body.mataPelajaran.trim()) {
      update.mataPelajaran = body.mataPelajaran.trim();
    }
    if (typeof body?.kelas === "string" && body.kelas.trim()) update.kelas = body.kelas.trim();
    if (body?.tipe === "link" || body?.tipe === "pdf") update.tipe = body.tipe;
    if (typeof body?.fileUrl === "string" && body.fileUrl.trim()) update.fileUrl = body.fileUrl.trim();
    if (body?.namaFile !== undefined) update.namaFile = body.namaFile || null;

    const updated = await Materi.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    return Response.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui materi";
    return Response.json({ success: false, message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const materi = await Materi.findById(id);
    if (!materi) {
      return Response.json({ success: false, message: "Materi tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(materi.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }
    await Materi.findByIdAndDelete(id);
    return Response.json({ success: true, message: "Materi berhasil dihapus" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menghapus materi";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
