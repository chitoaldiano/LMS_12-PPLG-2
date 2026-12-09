// app/api/mapel/[id]/route.ts
// PUT    /api/mapel/ID -> edit kode, kelompok, jurusan, kkm, dan daftar pengajar (guru + kelas mengajar)
// DELETE /api/mapel/ID -> hapus dari daftar (data guru/materi/tugas yang sudah memakai nama ini tidak ikut terhapus)

import connectDB from "@/lib/mongodb";
import MataPelajaran from "@/models/MataPelajaran";
import User from "@/models/User";
import Kelas from "@/models/Kelas";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession(["admin", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const body = await request.json();

    const existing = await MataPelajaran.findById(id);
    if (!existing) {
      return Response.json({ success: false, message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }

    const dataUpdate: Record<string, unknown> = {};

    if (body.kkm !== undefined) {
      const kkmRaw = body.kkm === "" || body.kkm === null ? 75 : Number(body.kkm);
      if (!Number.isFinite(kkmRaw) || kkmRaw < 0 || kkmRaw > 100) {
        return Response.json({ success: false, message: "KKM harus berupa angka antara 0 sampai 100" }, { status: 400 });
      }
      dataUpdate.kkm = kkmRaw;
    }

    if (body.kode !== undefined) {
      dataUpdate.kode = String(body.kode || "").trim().toUpperCase();
    }

    if (body.kelompok !== undefined) {
      dataUpdate.kelompok = body.kelompok === "Kejuruan" ? "Kejuruan" : "Umum";
    }

    if (body.jurusan !== undefined) {
      const kelompokFinal = (dataUpdate.kelompok as string | undefined) || existing.kelompok;
      dataUpdate.jurusan =
        kelompokFinal === "Umum" ? "" : String(body.jurusan || "").trim().toUpperCase();
    }

    const oldGuruIds = new Set(
      (existing.pengajar || []).map((p) => String(p.guru))
    );
    let newPengajarNormalized: Array<{ guru: string; kelas: string[] }> | null = null;

    if (Array.isArray(body.pengajar)) {
      const jurMapel = (
        (dataUpdate.jurusan as string | undefined) ?? existing.jurusan ?? ""
      )
        .trim()
        .toUpperCase();

      const allKelasRequested = Array.from(
        new Set(
          body.pengajar.flatMap((p: { kelas?: unknown }) =>
            Array.isArray(p?.kelas)
              ? p.kelas.map((k) => String(k || "").trim()).filter(Boolean)
              : []
          )
        )
      ) as string[];

      // Validasi kesesuaian jurusan kelas jika mapel khusus jurusan tertentu
      if (jurMapel && allKelasRequested.length > 0) {
        const kelasDocs = await Kelas.find(
          { namaKelas: { $in: allKelasRequested } },
          "namaKelas jurusan"
        ).lean();
        const mismatch = kelasDocs.find(
          (k) => String(k.jurusan || "").trim().toUpperCase() !== jurMapel
        );
        if (mismatch) {
          return Response.json(
            {
              success: false,
              message: `Kelas "${mismatch.namaKelas}" (${mismatch.jurusan}) tidak sesuai jurusan mapel (${jurMapel})`,
            },
            { status: 400 }
          );
        }
      }

      const byGuru = new Map<string, Set<string>>();
      for (const raw of body.pengajar) {
        const guruId = String(raw?.guru?._id || raw?.guru || "").trim();
        if (!guruId) continue;
        if (!byGuru.has(guruId)) byGuru.set(guruId, new Set<string>());
        const setKelas = byGuru.get(guruId)!;
        if (Array.isArray(raw?.kelas)) {
          for (const k of raw.kelas) {
            const kTrim = String(k || "").trim();
            if (kTrim) setKelas.add(kTrim);
          }
        }
      }

      newPengajarNormalized = Array.from(byGuru.entries()).map(([guru, setK]) => ({
        guru,
        kelas: Array.from(setK),
      }));
      dataUpdate.pengajar = newPengajarNormalized;
    }

    const hasil = await MataPelajaran.findByIdAndUpdate(
      id,
      { $set: dataUpdate },
      { new: true, runValidators: true }
    ).populate("pengajar.guru", "nama email");

    if (!hasil) {
      return Response.json({ success: false, message: "Mata pelajaran tidak ditemukan" }, { status: 404 });
    }

    // Sinkronkan User.mataPelajaran agar data pengampu guru selalu selaras
    if (newPengajarNormalized) {
      const newGuruIds = new Set(newPengajarNormalized.map((p) => p.guru));
      const addedGuruIds = Array.from(newGuruIds).filter((gid) => !oldGuruIds.has(gid));
      const removedGuruIds = Array.from(oldGuruIds).filter((gid) => !newGuruIds.has(gid));

      if (addedGuruIds.length > 0) {
        await User.updateMany(
          { _id: { $in: addedGuruIds }, role: "guru" },
          { $addToSet: { mataPelajaran: hasil.nama } }
        );
      }
      if (removedGuruIds.length > 0) {
        await User.updateMany(
          { _id: { $in: removedGuruIds }, role: "guru" },
          { $pull: { mataPelajaran: hasil.nama } }
        );
      }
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