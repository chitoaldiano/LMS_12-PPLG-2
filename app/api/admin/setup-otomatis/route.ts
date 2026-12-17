// app/api/admin/setup-otomatis/route.ts
// POST /api/admin/setup-otomatis -> Buat kelas standar SMK & mata pelajaran katalog secara otomatis (idempoten).

import connectDB from "@/lib/mongodb";
import Kelas from "@/models/Kelas";
import MataPelajaran from "@/models/MataPelajaran";
import { requireSession } from "@/lib/auth";
import {
  JURUSAN_SEKOLAH,
  KATALOG_MAPEL_KEJURUAN,
  KATALOG_MAPEL_UMUM,
  type JurusanSekolah,
} from "@/lib/mapelCatalog";
import type { TingkatKelas } from "@/lib/adminHelpers";

const TINGKAT_VALID: TingkatKelas[] = ["X", "XI", "XII"];

export async function POST(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const body = await request.json().catch(() => ({}));
    const setupKelas = body?.setupKelas !== false;
    const setupMapel = body?.setupMapel !== false;

    const rombelRaw = Number(body?.rombelPerJurusan);
    const rombelPerJurusan =
      Number.isFinite(rombelRaw) && rombelRaw >= 1 && rombelRaw <= 8
        ? Math.floor(rombelRaw)
        : 2;
    const sertakanPlus = body?.sertakanPlus !== false;
    const tahunAjaran = String(body?.tahunAjaran || "2026/2027").trim() || "2026/2027";
    const kapasitasRaw = Number(body?.kapasitas);
    const kapasitas =
      Number.isFinite(kapasitasRaw) && kapasitasRaw >= 1 ? Math.floor(kapasitasRaw) : 36;
    const kkmRaw = Number(body?.kkmDefault);
    const kkmDefault =
      Number.isFinite(kkmRaw) && kkmRaw >= 0 && kkmRaw <= 100 ? Math.floor(kkmRaw) : 75;

    const tingkatDipilih: TingkatKelas[] = Array.isArray(body?.tingkatList)
      ? (body.tingkatList.filter((t: unknown) =>
          TINGKAT_VALID.includes(t as TingkatKelas)
        ) as TingkatKelas[])
      : TINGKAT_VALID;
    const tingkatFinal = tingkatDipilih.length > 0 ? tingkatDipilih : TINGKAT_VALID;

    const jurusanDipilih: string[] = Array.isArray(body?.jurusanList)
      ? body.jurusanList
          .map((j: unknown) => String(j || "").trim().toUpperCase())
          .filter(Boolean)
      : [...JURUSAN_SEKOLAH];
    const jurusanFinal = jurusanDipilih.length > 0 ? jurusanDipilih : [...JURUSAN_SEKOLAH];

    let kelasCreated = 0;
    let kelasSkipped = 0;

    if (setupKelas) {
      const existingKelas = await Kelas.find({}, "namaKelas").lean();
      const existingLower = new Set(
        existingKelas.map((k) => String(k.namaKelas || "").trim().toLowerCase())
      );

      const kelasToInsert: Array<{
        namaKelas: string;
        tingkat: TingkatKelas;
        jurusan: string;
        tahunAjaran: string;
        kapasitas: number;
      }> = [];

      for (const jurusan of jurusanFinal) {
        for (const tingkat of tingkatFinal) {
          for (let r = 1; r <= rombelPerJurusan; r++) {
            const namaKelas = `${tingkat} ${jurusan} ${r}`;
            if (existingLower.has(namaKelas.toLowerCase())) {
              kelasSkipped++;
            } else {
              existingLower.add(namaKelas.toLowerCase());
              kelasToInsert.push({ namaKelas, tingkat, jurusan, tahunAjaran, kapasitas });
            }
          }
          if (sertakanPlus) {
            const namaPlus = `${tingkat} ${jurusan} Plus`;
            if (existingLower.has(namaPlus.toLowerCase())) {
              kelasSkipped++;
            } else {
              existingLower.add(namaPlus.toLowerCase());
              kelasToInsert.push({
                namaKelas: namaPlus,
                tingkat,
                jurusan,
                tahunAjaran,
                kapasitas,
              });
            }
          }
        }
      }

      if (kelasToInsert.length > 0) {
        const inserted = await Kelas.insertMany(kelasToInsert);
        kelasCreated = inserted.length;
      }
    }

    let mapelCreated = 0;
    let mapelSkipped = 0;

    if (setupMapel) {
      const existingMapel = await MataPelajaran.find({}, "nama").lean();
      const existingMapelLower = new Set(
        existingMapel.map((m) => String(m.nama || "").trim().toLowerCase())
      );

      const includeUmum = body?.includeUmum !== false;
      const includeKejuruan = body?.includeKejuruan !== false;

      const katalog: Array<{
        nama: string;
        kode?: string;
        kelompok: "Umum" | "Kejuruan";
        jurusan?: string;
        kkm: number;
      }> = [];

      if (includeUmum) {
        for (const m of KATALOG_MAPEL_UMUM) {
          katalog.push({
            nama: m.nama,
            kode: m.kode,
            kelompok: "Umum",
            kkm: kkmDefault,
          });
        }
      }

      if (includeKejuruan) {
        for (const j of jurusanFinal) {
          const list = KATALOG_MAPEL_KEJURUAN[j as JurusanSekolah];
          if (!list) continue;
          for (const m of list) {
            katalog.push({
              nama: m.nama,
              kode: m.kode,
              kelompok: "Kejuruan",
              jurusan: m.jurusan,
              kkm: kkmDefault,
            });
          }
        }
      }

      const mapelToInsert = [];
      for (const item of katalog) {
        const key = item.nama.toLowerCase();
        if (existingMapelLower.has(key)) {
          mapelSkipped++;
        } else {
          existingMapelLower.add(key);
          mapelToInsert.push(item);
        }
      }

      if (mapelToInsert.length > 0) {
        const inserted = await MataPelajaran.insertMany(mapelToInsert);
        mapelCreated = inserted.length;
      }
    }

    return Response.json({
      success: true,
      data: {
        kelasCreated,
        kelasSkipped,
        mapelCreated,
        mapelSkipped,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal melakukan setup otomatis";
    return Response.json({ success: false, message }, { status: 400 });
  }
}
