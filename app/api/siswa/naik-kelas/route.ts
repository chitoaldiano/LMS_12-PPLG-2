// app/api/siswa/naik-kelas/route.ts
// POST /api/siswa/naik-kelas
// Mendukung dua mode:
//   1. mode: "manual"   -> memindahkan daftar siswa terpilih ke kelas tujuan (otomatis menyamakan jurusan).
//   2. mode: "otomatis" -> menaikkan semua siswa dari kelas asal ke tingkat berikutnya (X->XI, XI->XII, XII->Tidak Aktif/Lulus).

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";
import { getNextTingkatKelasName } from "@/lib/adminHelpers";
import { resolveOrCreateKelas } from "@/lib/syncRelasi";

export async function POST(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const body = await request.json();
    const mode = body?.mode === "otomatis" ? "otomatis" : "manual";

    if (mode === "manual") {
      const siswaIds: string[] = Array.isArray(body?.siswaIds)
        ? body.siswaIds.map((id: unknown) => String(id || "").trim()).filter(Boolean)
        : [];
      const targetKelasRaw = String(body?.targetKelas || "").trim();
      const autoCreateKelas = body?.autoCreateKelas !== false;

      if (siswaIds.length === 0) {
        return Response.json(
          { success: false, message: "Pilih minimal 1 siswa yang akan dipindahkan." },
          { status: 400 }
        );
      }
      if (!targetKelasRaw) {
        return Response.json(
          { success: false, message: "Pilih kelas tujuan terlebih dahulu." },
          { status: 400 }
        );
      }

      const kelasObj = await resolveOrCreateKelas(targetKelasRaw, undefined, autoCreateKelas);
      if (!kelasObj) {
        return Response.json(
          { success: false, message: `Kelas "${targetKelasRaw}" tidak ditemukan.` },
          { status: 404 }
        );
      }

      const resUpdate = await User.updateMany(
        { _id: { $in: siswaIds }, role: "siswa" },
        {
          $set: {
            kelas: kelasObj.namaKelas,
            jurusan: kelasObj.jurusan,
          },
        }
      );

      return Response.json({
        success: true,
        data: {
          movedCount: resUpdate.modifiedCount,
          targetKelas: kelasObj.namaKelas,
          createdKelas: kelasObj.created ? 1 : 0,
        },
      });
    }

    // Mode Otomatis Naik Tingkat (dari kelas asal atau semua kelas aktif)
    const sourceKelas = String(body?.sourceKelas || "").trim();
    const filterSiswa: Record<string, unknown> = {
      role: "siswa",
      status: { $ne: "Tidak Aktif" },
    };
    if (sourceKelas) filterSiswa.kelas = sourceKelas;

    const siswaList = await User.find(filterSiswa, "_id kelas jurusan").lean();
    if (siswaList.length === 0) {
      return Response.json(
        { success: false, message: "Tidak ada siswa aktif yang perlu diproses." },
        { status: 400 }
      );
    }

    const bySourceKelas = new Map<string, string[]>();
    for (const s of siswaList) {
      const k = String(s.kelas || "").trim();
      if (!k) continue;
      if (!bySourceKelas.has(k)) bySourceKelas.set(k, []);
      bySourceKelas.get(k)!.push(String(s._id));
    }

    // Proses dari tingkat tertinggi dulu (XII -> XI -> X) supaya kelas X yang baru naik ke XI tidak ikut naik lagi ke XII
    const orderRank = (nama: string) => {
      const p = nama.trim().toUpperCase();
      if (p.startsWith("XII ") || p.startsWith("12 ")) return 0;
      if (p.startsWith("XI ") || p.startsWith("11 ")) return 1;
      return 2;
    };
    const kelasEntries = Array.from(bySourceKelas.entries()).sort(
      (a, b) => orderRank(a[0]) - orderRank(b[0])
    );

    let promotedCount = 0;
    let graduatedCount = 0;
    let createdClasses = 0;

    for (const [kelasAsal, ids] of kelasEntries) {
      const { nextNamaKelas, nextTingkat } = getNextTingkatKelasName(kelasAsal);
      if (nextTingkat === "LULUS" || !nextNamaKelas) {
        const resLulus = await User.updateMany(
          { _id: { $in: ids }, role: "siswa" },
          { $set: { status: "Tidak Aktif" } }
        );
        graduatedCount += resLulus.modifiedCount;
        continue;
      }

      const kelasTujuan = await resolveOrCreateKelas(nextNamaKelas, undefined, true);
      if (!kelasTujuan) continue;
      if (kelasTujuan.created) createdClasses++;

      const resNaik = await User.updateMany(
        { _id: { $in: ids }, role: "siswa" },
        {
          $set: {
            kelas: kelasTujuan.namaKelas,
            jurusan: kelasTujuan.jurusan,
          },
        }
      );
      promotedCount += resNaik.modifiedCount;
    }

    return Response.json({
      success: true,
      data: {
        promotedCount,
        graduatedCount,
        createdClasses,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memproses kenaikan kelas";
    return Response.json({ success: false, message }, { status: 400 });
  }
}
