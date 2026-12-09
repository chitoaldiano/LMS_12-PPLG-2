// app/api/kelas/route.ts
// Akses: GET  /api/kelas  -> daftar semua kelas
//        POST /api/kelas  -> tambah satu kelas atau banyak kelas sekaligus

import connectDB from "@/lib/mongodb";
import Kelas from "@/models/Kelas";
import User from "@/models/User"; // perlu diimpor biar populate waliKelas jalan
import { requireSession } from "@/lib/auth";

const TINGKAT_VALID = new Set(["X", "XI", "XII"]);
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface KelasInputItem {
  namaKelas?: unknown;
  tingkat?: unknown;
  jurusan?: unknown;
  waliKelas?: unknown;
  tahunAjaran?: unknown;
  kapasitas?: unknown;
}

function normalizeKelasItem(raw: KelasInputItem) {
  const namaKelas = String(raw.namaKelas || "").trim();
  const tingkat = String(raw.tingkat || "").trim();
  const jurusan = String(raw.jurusan || "").trim();
  const waliKelas = raw.waliKelas ? String(raw.waliKelas).trim() : "";
  const tahunAjaran = raw.tahunAjaran ? String(raw.tahunAjaran).trim() : "";
  const hasKapasitas =
    raw.kapasitas !== undefined && raw.kapasitas !== "" && raw.kapasitas !== null;
  const kapasitas = hasKapasitas ? Number(raw.kapasitas) : undefined;

  return { namaKelas, tingkat, jurusan, waliKelas, tahunAjaran, kapasitas };
}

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
    const rawItems: KelasInputItem[] | null = Array.isArray(body)
      ? body
      : Array.isArray(body?.items)
      ? body.items
      : null;

    // Mode tambah banyak kelas sekaligus
    if (rawItems) {
      if (rawItems.length === 0) {
        return Response.json(
          { success: false, message: "Pilih minimal 1 kelas untuk ditambahkan" },
          { status: 400 }
        );
      }

      const unikMap = new Map<
        string,
        {
          namaKelas: string;
          tingkat: "X" | "XI" | "XII";
          jurusan: string;
          waliKelas?: string;
          tahunAjaran?: string;
          kapasitas?: number;
        }
      >();

      for (const raw of rawItems) {
        const item = normalizeKelasItem(raw);
        if (!item.namaKelas || !item.tingkat || !item.jurusan) {
          return Response.json(
            {
              success: false,
              message: "Setiap kelas wajib memiliki namaKelas, tingkat, dan jurusan",
            },
            { status: 400 }
          );
        }
        if (!TINGKAT_VALID.has(item.tingkat)) {
          return Response.json(
            { success: false, message: `Tingkat tidak valid: ${item.tingkat}` },
            { status: 400 }
          );
        }
        if (
          item.kapasitas !== undefined &&
          (!Number.isFinite(item.kapasitas) || item.kapasitas < 1)
        ) {
          return Response.json(
            { success: false, message: `Kapasitas tidak valid pada ${item.namaKelas}` },
            { status: 400 }
          );
        }

        const key = item.namaKelas.toLowerCase();
        if (!unikMap.has(key)) {
          const doc: {
            namaKelas: string;
            tingkat: "X" | "XI" | "XII";
            jurusan: string;
            waliKelas?: string;
            tahunAjaran?: string;
            kapasitas?: number;
          } = {
            namaKelas: item.namaKelas,
            tingkat: item.tingkat as "X" | "XI" | "XII",
            jurusan: item.jurusan,
          };
          if (item.waliKelas) doc.waliKelas = item.waliKelas;
          if (item.tahunAjaran) doc.tahunAjaran = item.tahunAjaran;
          if (item.kapasitas !== undefined) doc.kapasitas = item.kapasitas;
          unikMap.set(key, doc);
        }
      }

      const existingDocs = await Kelas.find({}, "namaKelas").lean();
      const existingLower = new Set(
        existingDocs.map((d) => String(d.namaKelas || "").trim().toLowerCase())
      );

      const toInsert: Array<{
        namaKelas: string;
        tingkat: "X" | "XI" | "XII";
        jurusan: string;
        waliKelas?: string;
        tahunAjaran?: string;
        kapasitas?: number;
      }> = [];
      const skippedNames: string[] = [];

      for (const [key, doc] of unikMap.entries()) {
        if (existingLower.has(key)) {
          skippedNames.push(doc.namaKelas);
        } else {
          toInsert.push(doc);
        }
      }

      if (toInsert.length === 0) {
        return Response.json(
          {
            success: false,
            message: "Semua kelas yang dipilih sudah ada di database",
          },
          { status: 409 }
        );
      }

      const inserted = await Kelas.insertMany(toInsert);

      return Response.json(
        {
          success: true,
          data: inserted,
          insertedCount: inserted.length,
          skippedCount: skippedNames.length,
          skippedNames,
        },
        { status: 201 }
      );
    }

    // Mode tambah satu kelas
    const item = normalizeKelasItem(body);
    if (!item.namaKelas || !item.tingkat || !item.jurusan) {
      return Response.json(
        { success: false, message: "Nama kelas, tingkat, dan jurusan wajib diisi" },
        { status: 400 }
      );
    }

    const kelasSudahAda = await Kelas.findOne({
      namaKelas: new RegExp(`^${escapeRegex(item.namaKelas)}$`, "i"),
    });
    if (kelasSudahAda) {
      return Response.json(
        { success: false, message: "Kelas dengan nama itu sudah ada" },
        { status: 409 }
      );
    }

    const dataBaru: Record<string, unknown> = {
      namaKelas: item.namaKelas,
      tingkat: item.tingkat,
      jurusan: item.jurusan,
    };
    if (item.waliKelas) dataBaru.waliKelas = item.waliKelas;
    if (item.tahunAjaran) dataBaru.tahunAjaran = item.tahunAjaran;
    if (item.kapasitas !== undefined) dataBaru.kapasitas = item.kapasitas;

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