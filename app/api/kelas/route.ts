// app/api/kelas/route.ts
// Akses: GET  /api/kelas  -> daftar semua kelas
//        POST /api/kelas  -> tambah kelas baru

import connectDB from "@/lib/mongodb";
import Kelas from "@/models/Kelas";
import User from "@/models/User"; // perlu diimpor biar populate waliKelas jalan
import { requireSession } from "@/lib/auth";

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const daftarKelas = await Kelas.find()
      .populate("waliKelas", "nama")
      .sort({ tingkat: 1, namaKelas: 1 });

    return Response.json({ success: true, data: daftarKelas });
  } catch (error: any) {
    console.error(error);
    return Response.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(["admin", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const body = await request.json();
    const { namaKelas, tingkat, jurusan, waliKelas, tahunAjaran, kapasitas } = body;

    if (!namaKelas || !tingkat || !jurusan) {
      return Response.json(
        { success: false, message: "Nama kelas, tingkat, dan jurusan wajib diisi" },
        { status: 400 }
      );
    }

    const kelasSudahAda = await Kelas.findOne({ namaKelas });
    if (kelasSudahAda) {
      return Response.json(
        { success: false, message: "Kelas dengan nama itu sudah ada" },
        { status: 409 }
      );
    }

    const dataBaru: any = { namaKelas, tingkat, jurusan };
    if (waliKelas) dataBaru.waliKelas = waliKelas;
    if (tahunAjaran) dataBaru.tahunAjaran = tahunAjaran;
    if (kapasitas !== undefined && kapasitas !== "" && kapasitas !== null) dataBaru.kapasitas = Number(kapasitas);

    const kelasBaru = await Kelas.create(dataBaru);

    return Response.json({ success: true, data: kelasBaru }, { status: 201 });
  } catch (error: any) {
    console.error(error);
    return Response.json(
      { success: false, message: error.message },
      { status: 400 }
    );
  }
}