// app/api/mapel/route.ts
// GET  /api/mapel -> daftar semua mata pelajaran
// POST /api/mapel -> tambah satu atau banyak mata pelajaran sekaligus

import connectDB from "@/lib/mongodb";
import MataPelajaran from "@/models/MataPelajaran";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

interface MapelInputItem {
  nama?: unknown;
  kode?: unknown;
  kelompok?: unknown;
  jurusan?: unknown;
  kkm?: unknown;
}

function normalizeMapelItem(raw: MapelInputItem) {
  const nama = String(raw.nama || "").trim();
  const kode = raw.kode ? String(raw.kode).trim().toUpperCase() : undefined;
  const kelompok: "Umum" | "Kejuruan" =
    raw.kelompok === "Kejuruan" ? "Kejuruan" : "Umum";
  const jurusanRaw = raw.jurusan ? String(raw.jurusan).trim().toUpperCase() : "";
  const jurusan = kelompok === "Umum" ? undefined : jurusanRaw || undefined;
  const kkmRaw =
    raw.kkm === undefined || raw.kkm === "" || raw.kkm === null
      ? 75
      : Number(raw.kkm);

  return { nama, kode, kelompok, jurusan, kkmRaw };
}

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    void User;
    const daftar = await MataPelajaran.find()
      .populate("pengajar.guru", "nama email")
      .sort({ kelompok: 1, jurusan: 1, nama: 1 });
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
    const rawItems: MapelInputItem[] | null = Array.isArray(body)
      ? body
      : Array.isArray(body?.items)
      ? body.items
      : null;

    if (rawItems) {
      if (rawItems.length === 0) {
        return Response.json(
          { success: false, message: "Pilih minimal 1 mata pelajaran untuk ditambahkan" },
          { status: 400 }
        );
      }

      const unikMap = new Map<
        string,
        {
          nama: string;
          kode?: string;
          kelompok: "Umum" | "Kejuruan";
          jurusan?: string;
          kkm: number;
        }
      >();

      for (const raw of rawItems) {
        const item = normalizeMapelItem(raw);
        if (!item.nama) {
          return Response.json(
            { success: false, message: "Setiap mata pelajaran wajib memiliki nama" },
            { status: 400 }
          );
        }
        if (!Number.isFinite(item.kkmRaw) || item.kkmRaw < 0 || item.kkmRaw > 100) {
          return Response.json(
            { success: false, message: `KKM pada "${item.nama}" harus antara 0 sampai 100` },
            { status: 400 }
          );
        }
        if (item.kelompok === "Kejuruan" && !item.jurusan) {
          return Response.json(
            { success: false, message: `Mata pelajaran kejuruan "${item.nama}" wajib memiliki jurusan` },
            { status: 400 }
          );
        }

        const key = item.nama.toLowerCase();
        if (!unikMap.has(key)) {
          unikMap.set(key, {
            nama: item.nama,
            kode: item.kode,
            kelompok: item.kelompok,
            jurusan: item.jurusan,
            kkm: item.kkmRaw,
          });
        }
      }

      const existingDocs = await MataPelajaran.find({}, "nama").lean();
      const existingLower = new Set(
        existingDocs.map((d) => String(d.nama || "").trim().toLowerCase())
      );

      const toInsert: Array<{
        nama: string;
        kode?: string;
        kelompok: "Umum" | "Kejuruan";
        jurusan?: string;
        kkm: number;
      }> = [];
      const skippedNames: string[] = [];

      for (const [key, doc] of unikMap.entries()) {
        if (existingLower.has(key)) {
          skippedNames.push(doc.nama);
        } else {
          toInsert.push(doc);
        }
      }

      if (toInsert.length === 0) {
        return Response.json(
          { success: false, message: "Semua mata pelajaran yang dipilih sudah ada" },
          { status: 409 }
        );
      }

      const inserted = await MataPelajaran.insertMany(toInsert);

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

    const item = normalizeMapelItem(body);
    if (!item.nama) {
      return Response.json({ success: false, message: "Nama mata pelajaran wajib diisi" }, { status: 400 });
    }

    const sudahAda = await MataPelajaran.findOne({ nama: new RegExp(`^${escapeRegex(item.nama)}$`, "i") });
    if (sudahAda) {
      return Response.json(
        { success: false, message: `Mata pelajaran "${sudahAda.nama}" sudah ada` },
        { status: 409 }
      );
    }

    if (!Number.isFinite(item.kkmRaw) || item.kkmRaw < 0 || item.kkmRaw > 100) {
      return Response.json({ success: false, message: "KKM harus berupa angka antara 0 sampai 100" }, { status: 400 });
    }

    const baru = await MataPelajaran.create({
      nama: item.nama,
      kode: item.kode,
      kelompok: item.kelompok,
      jurusan: item.jurusan,
      kkm: item.kkmRaw,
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