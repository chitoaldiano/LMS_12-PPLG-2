// app/api/tugas/[id]/nilai/route.ts
// PATCH /api/tugas/ID/nilai  body: { siswaId, nilai, catatan? } -> guru kasih nilai & feedback ke submission

import connectDB from "@/lib/mongodb";
import Tugas from "@/models/Tugas";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireSession(["guru", "admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const { siswaId, nilai, catatan } = await request.json();

    if (!siswaId || nilai == null) {
      return Response.json({ success: false, message: "siswaId dan nilai wajib diisi" }, { status: 400 });
    }

    const nilaiAngka = Number(nilai);
    if (!Number.isFinite(nilaiAngka) || nilaiAngka < 0 || nilaiAngka > 100) {
      return Response.json({ success: false, message: "Nilai harus berupa angka antara 0 sampai 100" }, { status: 400 });
    }

    const tugas = await Tugas.findById(id);
    if (!tugas) {
      return Response.json({ success: false, message: "Tugas tidak ditemukan" }, { status: 404 });
    }
    if (auth.session.role === "guru" && String(tugas.guru) !== auth.session.userId) {
      return Response.json({ success: false, message: "Akses ditolak" }, { status: 403 });
    }

    const submisi = tugas.submissions.find((s: any) => String(s.siswa) === siswaId);
    if (!submisi) {
      return Response.json({ success: false, message: "Siswa ini belum mengumpulkan tugas" }, { status: 404 });
    }

    submisi.nilai = nilaiAngka;
    if (catatan !== undefined) {
      submisi.catatan = typeof catatan === "string" && catatan.trim() ? catatan.trim() : null;
    }
    await tugas.save();

    return Response.json({ success: true, message: "Nilai dan catatan berhasil disimpan" });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}
