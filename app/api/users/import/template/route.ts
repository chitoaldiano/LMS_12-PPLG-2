// app/api/users/import/template/route.ts
// GET /api/users/import/template?role=siswa|guru&format=xlsx|csv
// Menghasilkan template import resmi yang rapi (Excel .xlsx berformat tabel + sheet panduan kelas/mapel, atau CSV).

import ExcelJS from "exceljs";
import connectDB from "@/lib/mongodb";
import Kelas from "@/models/Kelas";
import MataPelajaran from "@/models/MataPelajaran";
import { requireSession } from "@/lib/auth";

export const runtime = "nodejs";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF5B1F4B" },
};

const EXAMPLE_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFFF9FC" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFE8D5E1" } },
  left: { style: "thin", color: { argb: "FFE8D5E1" } },
  bottom: { style: "thin", color: { argb: "FFE8D5E1" } },
  right: { style: "thin", color: { argb: "FFE8D5E1" } },
};

export async function GET(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const role = searchParams.get("role") === "guru" ? "guru" : "siswa";
    const format = searchParams.get("format") === "csv" ? "csv" : "xlsx";

    await connectDB();
    const [kelasDocs, mapelDocs] = await Promise.all([
      Kelas.find({}, "namaKelas tingkat jurusan").sort({ tingkat: 1, namaKelas: 1 }).lean(),
      MataPelajaran.find({}, "nama kode kelompok jurusan").sort({ kelompok: 1, nama: 1 }).lean(),
    ]);

    const sampleKelas = kelasDocs[0]?.namaKelas || "X PPLG 1";
    const sampleJurusan = kelasDocs[0]?.jurusan || "PPLG";
    const sampleMapel =
      mapelDocs.length >= 2
        ? `${mapelDocs[0].nama}; ${mapelDocs[1].nama}`
        : mapelDocs[0]?.nama || "Pemrograman Web; Basis Data";

    if (format === "csv") {
      const headers =
        role === "siswa"
          ? [
              "Nama Lengkap",
              "NISN",
              "NIS",
              "Kelas",
              "Jurusan",
              "Jenis Kelamin",
              "No. Telepon",
              "Alamat",
              "Password",
            ]
          : [
              "Nama Lengkap",
              "Email Login",
              "NIP",
              "Mata Pelajaran",
              "Kelas Mengajar",
              "Jenis Kelamin",
              "No. Telepon",
              "Alamat",
              "Password",
            ];

      const sampleRow =
        role === "siswa"
          ? [
              "Budi Santoso",
              "0081234567",
              "2026001",
              sampleKelas,
              sampleJurusan,
              "Laki-laki",
              "081234567890",
              "Jl. Raya Citra Negara No. 1",
              "123456",
            ]
          : [
              "Siti Rahma, S.Pd",
              "siti.rahma@sekolah.sch.id",
              "198501012010012001",
              sampleMapel,
              sampleKelas,
              "Perempuan",
              "081234567891",
              "Jl. Raya Citra Negara No. 2",
              "123456",
            ];

      const csvEscape = (v: string) =>
        /[;"\n,]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
      const csvText =
        "\uFEFF" +
        headers.map(csvEscape).join(";") +
        "\r\n" +
        sampleRow.map(csvEscape).join(";") +
        "\r\n";

      return new Response(csvText, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="template-import-${role}.csv"`,
        },
      });
    }

    // Format Excel (.xlsx) rapi dengan 2 sheet: Data + Panduan
    const wb = new ExcelJS.Workbook();
    wb.creator = "LMS SMK Citra Negara";
    wb.created = new Date();

    const sheetTitle = role === "siswa" ? "Data Siswa" : "Data Guru";
    const ws = wb.addWorksheet(sheetTitle, {
      views: [{ state: "frozen", ySplit: 1 }],
    });

    const columns =
      role === "siswa"
        ? [
            { header: "Nama Lengkap", key: "nama", width: 28, isText: false },
            { header: "NISN", key: "nisn", width: 16, isText: true },
            { header: "NIS", key: "nis", width: 14, isText: true },
            { header: "Kelas", key: "kelas", width: 18, isText: false },
            { header: "Jurusan", key: "jurusan", width: 14, isText: false },
            { header: "Jenis Kelamin", key: "jk", width: 16, isText: false },
            { header: "No. Telepon", key: "telp", width: 18, isText: true },
            { header: "Alamat", key: "alamat", width: 32, isText: false },
            { header: "Password", key: "password", width: 16, isText: true },
          ]
        : [
            { header: "Nama Lengkap", key: "nama", width: 28, isText: false },
            { header: "Email Login", key: "email", width: 30, isText: false },
            { header: "NIP", key: "nip", width: 22, isText: true },
            { header: "Mata Pelajaran", key: "mapel", width: 34, isText: false },
            { header: "Kelas Mengajar", key: "kelas", width: 24, isText: false },
            { header: "Jenis Kelamin", key: "jk", width: 16, isText: false },
            { header: "No. Telepon", key: "telp", width: 18, isText: true },
            { header: "Alamat", key: "alamat", width: 32, isText: false },
            { header: "Password", key: "password", width: 16, isText: true },
          ];

    ws.columns = columns.map((c) => ({
      header: c.header,
      key: c.key,
      width: c.width,
      style: c.isText ? { numFmt: "@" } : undefined,
    }));

    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell) => {
      cell.fill = HEADER_FILL;
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
      cell.border = THIN_BORDER;
    });

    const sampleRows =
      role === "siswa"
        ? [
            {
              nama: "Contoh: Budi Santoso",
              nisn: "0081234567",
              nis: "2026001",
              kelas: sampleKelas,
              jurusan: sampleJurusan,
              jk: "Laki-laki",
              telp: "081234567890",
              alamat: "Depok",
              password: "",
            },
          ]
        : [
            {
              nama: "Contoh: Siti Rahma, S.Pd",
              email: "",
              nip: "198501012010012001",
              mapel: sampleMapel,
              kelas: "",
              jk: "Perempuan",
              telp: "081234567891",
              alamat: "Depok",
              password: "",
            },
          ];

    sampleRows.forEach((data) => {
      const r = ws.addRow(data);
      r.height = 22;
      r.eachCell((cell, colNumber) => {
        cell.fill = EXAMPLE_FILL;
        cell.font = { name: "Calibri", size: 10.5, color: { argb: "FF4C3447" } };
        cell.alignment = { vertical: "middle", horizontal: "left" };
        cell.border = THIN_BORDER;
        if (columns[colNumber - 1]?.isText) {
          cell.numFmt = "@";
        }
      });
    });

    // Format kolom teks untuk baris input kosong berikutnya (baris 3..100)
    for (let r = 3; r <= 100; r++) {
      const row = ws.getRow(r);
      columns.forEach((c, idx) => {
        if (c.isText) row.getCell(idx + 1).numFmt = "@";
      });
    }

    // Sheet 2: Panduan & Referensi Resmi dari Database
    const wsGuide = wb.addWorksheet("Panduan & Referensi");
    wsGuide.getColumn(1).width = 28;
    wsGuide.getColumn(2).width = 60;

    const guideTitle = wsGuide.addRow(["Panduan Pengisian Template", role === "siswa" ? "Import Siswa" : "Import Guru"]);
    guideTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF5B1F4B" } };
    guideTitle.height = 24;

    const rules: [string, string][] =
      role === "siswa"
        ? [
            ["Kolom Wajib", "Nama Lengkap, NISN, dan Kelas."],
            ["Kolom Otomatis", "NIS (ikut NISN), Jurusan (ikut Kelas), Password (ikut default jika kosong), dan Kelas baru otomatis dibuatkan jika belum ada."],
            ["Jenis Kelamin", "Isi 'Laki-laki' atau 'Perempuan' (atau L / P). Opsional."],
            ["Baris Contoh", "Hapus atau timpa baris 'Contoh: Budi Santoso' sebelum upload."],
          ]
        : [
            ["Kolom Wajib", "Nama Lengkap (dan disarankan isi Mata Pelajaran)."],
            ["Kolom Otomatis", "Email Login dibuat otomatis dari nama jika dikosongkan. Kelas Mengajar dipasangkan otomatis sesuai jurusan mapel jika dikosongkan."],
            ["Pemisah Banyak Mapel", "Gunakan titik koma (;) jika guru mengajar > 1 mapel, misal: Matematika; Pemrograman Web."],
            ["Kelas Berbeda per Mapel", "Jika kelas tiap mapel beda, tulis format Mapel: Kelas1, Kelas2; Mapel2: Kelas3 (contoh: Matematika: X PPLG 1, XI PPLG 1; Basis Data: XI TJKT 1)."],
            ["Baris Contoh", "Hapus atau timpa baris 'Contoh: Siti Rahma, S.Pd' sebelum upload."],
          ];

    rules.forEach(([k, v]) => {
      const row = wsGuide.addRow([k, v]);
      row.getCell(1).font = { bold: true, size: 10.5, color: { argb: "FF5B1F4B" } };
      row.getCell(2).font = { size: 10.5, color: { argb: "FF4C3447" } };
      row.getCell(2).alignment = { wrapText: true };
    });

    wsGuide.addRow([]);
    const refTitle = wsGuide.addRow([
      role === "siswa" ? "Daftar Kelas Terdaftar" : "Daftar Mata Pelajaran Terdaftar",
      role === "siswa" ? "Jurusan" : "Kelompok / Jurusan",
    ]);
    refTitle.eachCell((c) => {
      c.fill = HEADER_FILL;
      c.font = { bold: true, size: 10.5, color: { argb: "FFFFFFFF" } };
    });

    if (role === "siswa") {
      if (kelasDocs.length === 0) {
        wsGuide.addRow(["(Belum ada kelas)", "Contoh format: X PPLG 1 (jurusan PPLG)"]);
      } else {
        kelasDocs.forEach((k) => wsGuide.addRow([k.namaKelas, k.jurusan]));
      }
    } else {
      if (mapelDocs.length === 0) {
        wsGuide.addRow(["(Belum ada mapel)", "Bisa tulis nama mapel standar SMK"]);
      } else {
        mapelDocs.forEach((m) =>
          wsGuide.addRow([m.nama, m.jurusan ? `${m.kelompok} (${m.jurusan})` : m.kelompok])
        );
      }
    }

    const buffer = await wb.xlsx.writeBuffer();
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="template-import-${role}.xlsx"`,
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal membuat template";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
