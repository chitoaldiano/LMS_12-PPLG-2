// app/api/pengumuman/[id]/route.ts
// Akses: PUT    /api/pengumuman/ID -> edit pengumuman
//        DELETE /api/pengumuman/ID -> hapus pengumuman

import connectDB from "@/lib/mongodb";
import Pengumuman from "@/models/Pengumuman";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["admin", "kepsek", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const update: Record<string, unknown> = {};
    if (typeof body?.judul === "string" && body.judul.trim()) update.judul = body.judul.trim();
    if (typeof body?.isi === "string" && body.isi.trim()) update.isi = body.isi.trim();
    if (body?.target === "semua" || body?.target === "guru" || body?.target === "siswa") {
      update.target = body.target;
    }
    if (body?.prioritas === "biasa" || body?.prioritas === "penting") {
      update.prioritas = body.prioritas;
    }

    const updated = await Pengumuman.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!updated) {
      return Response.json(
        { success: false, message: "Pengumuman tidak ditemukan" },
        { status: 404 }
      );
    }

    return Response.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui pengumuman";
    return Response.json({ success: false, message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["admin", "kepsek", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;

    const dihapus = await Pengumuman.findByIdAndDelete(id);

    if (!dihapus) {
      return Response.json(
        { success: false, message: "Pengumuman tidak ditemukan" },
        { status: 404 }
      );
    }

    return Response.json({ success: true, message: "Pengumuman berhasil dihapus" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Terjadi kesalahan pada server";
    console.error(error);
    return Response.json(
      { success: false, message },
      { status: 500 }
    );
  }
}
