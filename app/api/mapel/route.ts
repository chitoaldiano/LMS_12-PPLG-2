// app/api/mapel/route.ts
// GET  /api/mapel -> daftar semua mata pelajaran
// POST /api/mapel -> tambah mata pelajaran baru

import connectDB from "@/lib/mongodb";
import MataPelajaran from "@/models/MataPelajaran";
import { requireSession } from "@/lib/auth";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const daftar = await MataPelajaran.find().sort({ nama: 1 });
    return Response.json({ success: true, data: daftar });
  } catch (error: any) {
    console.error(error);
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(["admin", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const body = await request.json();
    const nama = String(body.nama || "").trim();

    if (!nama) {
      return Response.json({ success: false, message: "Nama mata pelajaran wajib diisi" }, { status: 400 });
    }

    // Cek nama kembar tanpa peduli huruf besar/kecil
    const sudahAda = await MataPelajaran.findOne({ nama: new RegExp(`^${escapeRegex(nama)}$`, "i") });
    if (sudahAda) {
      return Response.json(
        { success: false, message: `Mata pelajaran "${sudahAda.nama}" sudah ada` },
        { status: 409 }
      );
    }

    const kkmRaw = body.kkm === undefined || body.kkm === "" || body.kkm === null ? 75 : Number(body.kkm);
    if (!Number.isFinite(kkmRaw) || kkmRaw < 0 || kkmRaw > 100) {
      return Response.json({ success: false, message: "KKM harus berupa angka antara 0 sampai 100" }, { status: 400 });
    }

    const baru = await MataPelajaran.create({
      nama,
      kode: body.kode || undefined,
      kelompok: body.kelompok || "Umum",
      jurusan: body.jurusan || undefined,
      kkm: kkmRaw,
    });

    return Response.json({ success: true, data: baru }, { status: 201 });
  } catch (error: any) {
    console.error(error);
    if (error.code === 11000) {
      return Response.json({ success: false, message: "Mata pelajaran sudah ada" }, { status: 409 });
    }
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}