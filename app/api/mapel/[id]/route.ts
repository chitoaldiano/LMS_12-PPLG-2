// app/api/mapel/[id]/route.ts
// PUT    /api/mapel/ID -> edit kode, kelompok, jurusan (nama tidak bisa diubah)
// DELETE /api/mapel/ID -> hapus dari daftar (data guru/materi/tugas yang sudah memakai nama ini tidak ikut terhapus)

import connectDB from "@/lib/mongodb";
import MataPelajaran from "@/models/MataPelajaran";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["admin", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const kkmRaw = body.kkm === undefined || body.kkm === "" || body.kkm === null ? 75 : Number(body.kkm);
    if (!Number.isFinite(kkmRaw) || kkmRaw < 0 || kkmRaw > 100) {
      return Response.json({ success: false, message: "KKM harus berupa angka antara 0 sampai 100" }, { status: 400 });
    }

    // Nama sengaja tidak diambil dari body: nama dipakai sebagai penghubung ke data lain
    const dataUpdate: any = {
      kode: body.kode || "",
      kelompok: body.kelompok || "Umum",
      jurusan: body.jurusan || "",
      kkm: kkmRaw,
    };

    const hasil = await MataPelajaran.findByIdAndUpdate(id, { $set: dataUpdate }, { new: true, runValidators: true });
    if (!hasil) {
      return Response.json({ success: false, message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }
    return Response.json({ success: true, data: hasil });
  } catch (error: any) {
    console.error(error);
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["admin", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const dihapus = await MataPelajaran.findByIdAndDelete(id);
    if (!dihapus) {
      return Response.json({ success: false, message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }
    return Response.json({ success: true, message: "Mata pelajaran berhasil dihapus" });
  } catch (error: any) {
    console.error(error);
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}