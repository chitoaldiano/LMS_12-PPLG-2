// app/api/tugas/[id]/kumpul/route.ts
// POST /api/tugas/ID/kumpul  body: { fileUrl, namaFile?, tipe? }
import connectDB from "@/lib/mongodb";
import Tugas from "@/models/Tugas";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params) {
  const auth = await requireSession(["siswa"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const { fileUrl, namaFile, tipe } = await request.json();
    const siswaId = auth.session.userId;

    if (!fileUrl) {
      return Response.json({ success: false, message: "Link atau file tugas wajib diisi" }, { status: 400 });
    }
    const tugas = await Tugas.findById(id);
    if (!tugas) {
      return Response.json({ success: false, message: "Tugas tidak ditemukan" }, { status: 404 });
    }
    const tipeValid: "link" | "pdf" | "foto" =
      tipe === "pdf" ? "pdf" : tipe === "foto" ? "foto" : "link";

    if (
      tipeValid === "pdf" &&
      typeof fileUrl === "string" &&
      !fileUrl.startsWith("data:application/pdf") &&
      !fileUrl.startsWith("/api/files/")
    ) {
      return Response.json({ success: false, message: "File harus berformat PDF" }, { status: 400 });
    }
    if (
      tipeValid === "foto" &&
      typeof fileUrl === "string" &&
      !fileUrl.startsWith("data:image/") &&
      !fileUrl.startsWith("/api/files/")
    ) {
      return Response.json({ success: false, message: "File foto harus berupa gambar yang valid" }, { status: 400 });
    }

    const sekarang = new Date();
    const terlambat = tugas.deadline ? sekarang.getTime() > new Date(tugas.deadline).getTime() : false;

    const data = {
      fileUrl,
      namaFile: namaFile || null,
      tipe: tipeValid,
      terlambat,
    };
    const ada = tugas.submissions.find((s: any) => String(s.siswa) === siswaId);
    if (ada) {
      ada.fileUrl = data.fileUrl;
      ada.namaFile = data.namaFile;
      ada.tipe = data.tipe;
      ada.terlambat = data.terlambat;
      ada.waktuKumpul = sekarang;
    } else {
      tugas.submissions.push({ siswa: siswaId, ...data, waktuKumpul: sekarang } as any);
    }
    await tugas.save();
    return Response.json({ success: true, terlambat });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}
