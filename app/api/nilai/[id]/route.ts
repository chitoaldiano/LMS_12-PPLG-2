// app/api/nilai/[id]/route.ts
// PUT    /api/nilai/ID -> edit nilai manual
// DELETE /api/nilai/ID -> hapus nilai manual

import connectDB from "@/lib/mongodb";
import Nilai from "@/models/Nilai";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const item = await Nilai.findById(id);
    if (!item) {
      return Response.json({ success: false, message: "Data nilai tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(item.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }

    const body = await request.json();
    const update: Record<string, unknown> = {};
    if (body?.nilai !== undefined) {
      const nilaiAngka = Number(body.nilai);
      if (!Number.isFinite(nilaiAngka) || nilaiAngka < 0 || nilaiAngka > 100) {
        return Response.json({ success: false, message: "Nilai harus angka antara 0 sampai 100" }, { status: 400 });
      }
      update.nilai = nilaiAngka;
    }
    if (typeof body?.mataPelajaran === "string" && body.mataPelajaran.trim()) {
      update.mataPelajaran = body.mataPelajaran.trim();
    }
    if (typeof body?.jenis === "string" && body.jenis.trim()) {
      update.jenis = body.jenis.trim();
    }

    const updated = await Nilai.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true })
      .populate("siswa", "nama kelas");
    return Response.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui nilai";
    return Response.json({ success: false, message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const item = await Nilai.findById(id);
    if (!item) {
      return Response.json({ success: false, message: "Data nilai tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(item.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }
    await Nilai.findByIdAndDelete(id);
    return Response.json({ success: true, message: "Data nilai berhasil dihapus" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menghapus nilai";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
