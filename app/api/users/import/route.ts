// app/api/users/import/route.ts
// POST /api/users/import -> Import massal akun siswa atau guru dari file .xlsx / .csv
// Mendukung otomatis:
//   - Siswa: auto-create Kelas jika belum ada, auto-isi Jurusan dari Kelas, auto-isi NIS dari NISN.
//   - Guru: auto-generate Email jika kosong, auto-normalisasi/create Mapel, dan auto-sync ke MataPelajaran.pengajar.

import ExcelJS from "exceljs";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";
import {
  generateUniqueGuruEmail,
  parseKelasMengajarImport,
  resolveMapelNames,
  resolveOrCreateKelas,
  syncGuruToMapelPengajar,
} from "@/lib/syncRelasi";

export const runtime = "nodejs";

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\*+/g, "")
    .replace(/\((wajib|opsional|otomatis)\)/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function readCellText(rawVal: unknown): string {
  if (rawVal === null || rawVal === undefined) return "";
  if (typeof rawVal === "object") {
    if ("richText" in rawVal && Array.isArray((rawVal as { richText: Array<{ text: string }> }).richText)) {
      return (rawVal as { richText: Array<{ text: string }> }).richText.map((t) => t.text).join("").trim();
    }
    if ("text" in rawVal) {
      return String((rawVal as { text: unknown }).text ?? "").trim();
    }
    if ("result" in rawVal) {
      return String((rawVal as { result: unknown }).result ?? "").trim();
    }
  }
  return String(rawVal).trim();
}

async function extractRows(buffer: Buffer, filename: string): Promise<Record<string, string>[]> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv")) {
    const text = buffer.toString("utf8").replace(/^\uFEFF/, "");
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const delimiter = lines[0].includes(";") && !lines[0].includes(",") ? ";" : ",";
    const headers = parseCsvLine(lines[0], delimiter).map(normalizeHeaderKey);
    const rows: Record<string, string>[] = [];
    for (let i = 1; i < lines.length; i++) {
      const vals = parseCsvLine(lines[i], delimiter);
      const obj: Record<string, string> = {};
      headers.forEach((h, idx) => {
        if (h) obj[h] = (vals[idx] || "").trim();
      });
      rows.push(obj);
    }
    return rows;
  }

  if (lower.endsWith(".xlsx")) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as ArrayBuffer);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const headers: string[] = [];
    const rows: Record<string, string>[] = [];
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) {
        row.eachCell((cell, colNumber) => {
          headers[colNumber] = normalizeHeaderKey(readCellText(cell.value));
        });
      } else {
        const obj: Record<string, string> = {};
        let hasValue = false;
        headers.forEach((h, colNumber) => {
          if (!h) return;
          const str = readCellText(row.getCell(colNumber).value);
          if (str) hasValue = true;
          obj[h] = str;
        });
        if (hasValue) rows.push(obj);
      }
    });
    return rows;
  }

  throw new Error("Format file tidak didukung. Gunakan file .csv atau .xlsx");
}

function pick(row: Record<string, string>, keys: string[]): string {
  for (const k of keys) {
    if (row[k]) return row[k].trim();
  }
  return "";
}

export async function POST(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const roleRaw = String(formData.get("role") || "").trim().toLowerCase();
    const autoCreateKelas = String(formData.get("autoCreateKelas") ?? "true") !== "false";
    const autoGenerateEmail = String(formData.get("autoGenerateEmail") ?? "true") !== "false";
    const autoAssignKelas = String(formData.get("autoAssignKelas") ?? "true") !== "false";
    const defaultPasswordInput = String(formData.get("defaultPassword") || "").trim() || "123456";

    if (roleRaw !== "siswa" && roleRaw !== "guru") {
      return Response.json(
        { success: false, message: "Role import harus 'siswa' atau 'guru'" },
        { status: 400 }
      );
    }
    if (!file) {
      return Response.json({ success: false, message: "File wajib diunggah" }, { status: 400 });
    }
    if (file.size > 5 * 1024 * 1024) {
      return Response.json({ success: false, message: "Ukuran file maksimal 5MB" }, { status: 400 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const rows = await extractRows(buffer, file.name);

    if (rows.length === 0) {
      return Response.json(
        { success: false, message: "File kosong atau tidak memiliki baris data" },
        { status: 400 }
      );
    }

    let inserted = 0;
    let skipped = 0;
    let createdClasses = 0;
    let generatedEmails = 0;
    const errors: string[] = [];

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const barisKe = idx + 2;
      const nama = pick(row, ["nama lengkap", "nama", "name"]).replace(/\s+/g, " ").trim();
      const passwordRaw = pick(row, ["password", "sandi"]) || defaultPasswordInput;

      if (!nama) {
        skipped++;
        errors.push(`Baris ${barisKe}: Nama kosong`);
        continue;
      }
      if (/^contoh:/i.test(nama)) {
        skipped++;
        continue;
      }

      if (roleRaw === "siswa") {
        const nisn = pick(row, ["nisn"]);
        const nis = pick(row, ["nis"]) || nisn;
        const kelasInput = pick(row, ["kelas"]);
        let jurusan = pick(row, ["jurusan"]);
        const jenisKelaminRaw = pick(row, ["jenis kelamin", "jeniskelamin", "jk", "gender"]);
        const jenisKelamin =
          /^p/i.test(jenisKelaminRaw)
            ? "Perempuan"
            : /^l/i.test(jenisKelaminRaw)
            ? "Laki-laki"
            : "";

        if (!nisn || !kelasInput) {
          skipped++;
          errors.push(`Baris ${barisKe} (${nama}): NISN dan Kelas wajib diisi`);
          continue;
        }

        const exists = await User.findOne({ nisn }).lean();
        if (exists) {
          skipped++;
          errors.push(`Baris ${barisKe} (${nama}): NISN ${nisn} sudah terdaftar`);
          continue;
        }

        let kelasFinal = kelasInput;
        const kelasObj = await resolveOrCreateKelas(kelasInput, jurusan, autoCreateKelas);
        if (kelasObj) {
          kelasFinal = kelasObj.namaKelas;
          if (!jurusan) jurusan = kelasObj.jurusan;
          if (kelasObj.created) createdClasses++;
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(passwordRaw, salt);

        await User.create({
          nama,
          role: "siswa",
          nisn,
          nis,
          kelas: kelasFinal,
          jurusan,
          jenisKelamin,
          noTelepon: pick(row, ["no. telepon", "no telepon", "notelepon", "telepon", "hp"]),
          alamat: pick(row, ["alamat"]),
          password: passwordHash,
          status: "Aktif",
        });
        inserted++;
      } else {
        let email = pick(row, ["email login", "email", "email guru"]).toLowerCase();
        if (!email && autoGenerateEmail) {
          email = await generateUniqueGuruEmail(nama);
          generatedEmails++;
        }

        const nip = pick(row, ["nip"]);
        const mapelRaw = pick(row, ["mata pelajaran", "matapelajaran", "mapel"]);
        const mapelSplit = mapelRaw
          ? mapelRaw
              .split(/[;|,]/)
              .map((m) => m.trim())
              .filter(Boolean)
          : [];
        const mataPelajaran = await resolveMapelNames(mapelSplit, true);

        const kelasRaw = pick(row, ["kelas mengajar", "kelas", "kelasmengajar"]);
        const parsedKelas = parseKelasMengajarImport(kelasRaw);
        const kelasMengajar = parsedKelas.flatKelas;
        const penugasanMapel = parsedKelas.perMapel
          ? mataPelajaran.map((m) => {
              const list = parsedKelas.perMapel!.get(m.toLowerCase());
              return list
                ? { mapel: m, kelas: list, auto: false }
                : { mapel: m, auto: autoAssignKelas };
            })
          : undefined;

        const jenisKelaminRaw = pick(row, ["jenis kelamin", "jeniskelamin", "jk", "gender"]);
        const jenisKelamin =
          /^p/i.test(jenisKelaminRaw)
            ? "Perempuan"
            : /^l/i.test(jenisKelaminRaw)
            ? "Laki-laki"
            : "";

        if (!email) {
          skipped++;
          errors.push(`Baris ${barisKe} (${nama}): Email wajib diisi`);
          continue;
        }

        const exists = await User.findOne({ email }).lean();
        if (exists) {
          skipped++;
          errors.push(`Baris ${barisKe} (${nama}): Email ${email} sudah terdaftar`);
          continue;
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(passwordRaw, salt);

        const doc: Record<string, unknown> = {
          nama,
          role: "guru",
          email,
          mataPelajaran,
          jenisKelamin,
          noTelepon: pick(row, ["no. telepon", "no telepon", "notelepon", "telepon", "hp"]),
          alamat: pick(row, ["alamat"]),
          password: passwordHash,
          status: "Aktif",
        };
        if (nip) doc.nip = nip;

        const createdGuru = await User.create(doc);

        if (mataPelajaran.length > 0) {
          await syncGuruToMapelPengajar(createdGuru._id, mataPelajaran, {
            kelasMengajar,
            penugasanMapel,
            autoAssignMatchingKelas:
              penugasanMapel === undefined && kelasMengajar === undefined
                ? autoAssignKelas
                : false,
          });
        }
        inserted++;
      }
    }

    return Response.json({
      success: true,
      data: {
        total: rows.length,
        inserted,
        skipped,
        createdClasses,
        generatedEmails,
        errors: errors.slice(0, 15),
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal mengimpor data pengguna";
    return Response.json({ success: false, message }, { status: 400 });
  }
}
