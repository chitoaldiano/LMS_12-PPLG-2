// app/api/nilai/route.ts
// GET  /api/nilai?siswa=ID&guru=ID  |  POST /api/nilai (dipakai guru buat input nilai manual)
import connectDB from "@/lib/mongodb";
import Nilai from "@/models/Nilai";
import { requireSession } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const sp = new URL(request.url).searchParams;
    const siswa = sp.get("siswa");
    const guru = sp.get("guru");

    const filter: any = {};
    if (auth.session.role === "siswa") {
      filter.siswa = auth.session.userId;
      filter.jenis = { $ne: "kuis" };
    } else {
      if (siswa) filter.siswa = siswa;
      if (guru) filter.guru = guru;
    }

    const data = await Nilai.find(filter)
      .populate("siswa", "nama kelas")
      .sort({ createdAt: -1 });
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
    const baru = await Nilai.create(body);
    return Response.json({ success: true, data: baru }, { status: 201 });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}