// app/api/tugas/route.ts
// GET /api/tugas?kelas=X&siswa=ID&guru=ID -> tugas + status pengumpulan siswa (kalau siswa diisi)
// POST /api/tugas -> buat tugas baru (guru)
import connectDB from "@/lib/mongodb";
import Tugas from "@/models/Tugas";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const sp = new URL(request.url).searchParams;
    const kelas = sp.get("kelas");
    const siswa = sp.get("siswa");
    const guru = sp.get("guru");

    const filter: any = {};
    if (kelas) filter.kelas = kelas;
    if (guru) filter.guru = guru;

    const list: any[] = await Tugas.find(filter)
      .populate("guru", "nama")
      .sort({ deadline: 1 })
      .lean();
    const data = list.map(({ submissions = [], ...t }: any) => ({
      ...t,
      jumlahKumpul: submissions.length,
      pengumpulan: siswa ? submissions.find((s: any) => String(s.siswa) === siswa) || null : null,
    }));
    return Response.json({ success: true, data });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const body = await request.json();
    if (auth.session.role === "guru") body.guru = auth.session.userId;
    const deskripsi = typeof body?.deskripsi === "string" ? body.deskripsi.trim() : "";
    const fileUrl = typeof body?.fileUrl === "string" ? body.fileUrl.trim() : "";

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

    const baru = await Tugas.create({
      ...body,
      deskripsi,
      fileUrl: fileUrl || null,
      namaFile: fileUrl ? body?.namaFile || "tugas.pdf" : null,
    });
    return Response.json({ success: true, data: baru }, { status: 201 });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}