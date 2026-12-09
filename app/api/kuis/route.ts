// app/api/kuis/route.ts
// GET /api/kuis?kelas=X&siswa=ID&guru=ID -> daftar kuis
// POST /api/kuis -> buat kuis baru (guru)
import connectDB from "@/lib/mongodb";
import Kuis from "@/models/Kuis";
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

    // Jika guru ditentukan dan pemanggil adalah guru/admin: kembalikan kuis milik guru tersebut
    if (guru && (auth.session.role === "guru" || auth.session.role === "admin")) {
      const guruId = auth.session.role === "guru" ? auth.session.userId : guru;
      const filterGuru: any = { guru: guruId };
      if (kelas) filterGuru.kelas = kelas;

      const listGuru: any[] = await Kuis.find(filterGuru)
        .populate("guru", "nama")
        .sort({ createdAt: -1 })
        .lean();

      const dataGuru = listGuru.map(({ attempts = [], soal = [], sesi: _sesi, ...k }: any) => {
        void _sesi;
        return {
          ...k,
          tampilkanNilai: k.tampilkanNilai !== false,
          jumlahSoal: soal.length,
          jumlahMengerjakan: attempts.length,
          rataRata: attempts.length
            ? Math.round(attempts.reduce((a: number, b: any) => a + (b.skor ?? 0), 0) / attempts.length)
            : null,
        };
      });

      return Response.json({ success: true, data: dataGuru });
    }

    // Jika siswa atau publik: kembalikan daftar kuis aktif tanpa membocorkan nilai
    // RAHASIA: Siswa TIDAK boleh melihat skor, poin, rataRata, jumlahMengerjakan, atau pembahasan!
    const filterSiswa: any = { status: "aktif" };
    if (kelas) filterSiswa.kelas = kelas;

    const listSiswa: any[] = await Kuis.find(filterSiswa)
      .populate("guru", "nama")
      .sort({ createdAt: -1 })
      .lean();

    const dataSiswa = listSiswa.map(({ attempts = [], soal = [], sesi = [], ...k }: any) => {
      const punyaku = siswa ? attempts.find((a: any) => String(a.siswa) === siswa) : null;
      const sesiKu = siswa ? sesi.find((s: any) => String(s.siswa) === siswa) : null;
      return {
        _id: k._id,
        judul: k.judul,
        deskripsi: k.deskripsi,
        mataPelajaran: k.mataPelajaran,
        kelas: k.kelas,
        durasiMenit: k.durasiMenit,
        deadline: k.deadline || null,
        guru: k.guru,
        status: k.status,
        createdAt: k.createdAt,
        jumlahSoal: soal.length,
        sudahDikerjakan: !!punyaku,
        sedangBerjalan: !!sesiKu,
      };
    });

    return Response.json({ success: true, data: dataSiswa });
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
    if (body?.deadline) {
      const parsedDeadline = new Date(body.deadline);
      if (Number.isNaN(parsedDeadline.getTime())) {
        return Response.json({ success: false, message: "Format deadline tidak valid" }, { status: 400 });
      }
      body.deadline = parsedDeadline;
    } else {
      body.deadline = null;
    }
    if (typeof body?.tampilkanNilai === "boolean") {
      body.tampilkanNilai = body.tampilkanNilai;
    } else {
      body.tampilkanNilai = true;
    }
    const baru = await Kuis.create(body);
    return Response.json({ success: true, data: baru }, { status: 201 });
  } catch (error: any) {
    return Response.json({ success: false, message: error.message }, { status: 400 });
  }
}
