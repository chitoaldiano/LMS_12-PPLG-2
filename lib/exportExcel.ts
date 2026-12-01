// lib/exportExcel.ts
// Menghasilkan workbook Excel (.xlsx) rapi, siap cetak, dengan penanda remedial.

import ExcelJS from "exceljs";
import type { RekapDataset } from "@/lib/rekapNilai";

const HEADER_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FF0F1B33" },
};

const REMED_ROW_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFFDE8E8" },
};

const ZEBRA_FILL: ExcelJS.Fill = {
  type: "pattern",
  pattern: "solid",
  fgColor: { argb: "FFF8FAFC" },
};

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: "FFCBD5E1" } },
  left: { style: "thin", color: { argb: "FFCBD5E1" } },
  bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
  right: { style: "thin", color: { argb: "FFCBD5E1" } },
};

function fitColumnWidths(
  ws: ExcelJS.Worksheet,
  headerRowIdx: number,
  colCount: number,
  minWidths: number[] = []
) {
  for (let c = 1; c <= colCount; c++) {
    let maxLen = minWidths[c - 1] ?? 10;
    for (let r = headerRowIdx; r <= ws.rowCount; r++) {
      const cell = ws.getRow(r).getCell(c);
      const val = cell.value;
      if (val !== null && val !== undefined) {
        const text = typeof val === "object" && "richText" in val
          ? val.richText.map((t) => t.text).join("")
          : String(val);
        maxLen = Math.max(maxLen, text.length + 3);
      }
    }
    ws.getColumn(c).width = Math.min(42, Math.max(minWidths[c - 1] ?? 8, maxLen));
  }
}

export async function generateRekapExcel(dataset: RekapDataset): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "LMS SMK Citra Negara";
  wb.created = new Date();

  const colCount = dataset.columns.length;
  const lastColLetter = wb.addWorksheet("_tmp").getColumn(colCount).letter;
  wb.removeWorksheet("_tmp");

  // =========================================================================
  // 1. SHEET "Rekap"
  // =========================================================================
  const wsRekap = wb.addWorksheet("Rekap", {
    pageSetup: {
      paperSize: 9, // A4
      orientation: colCount > 8 ? "landscape" : "portrait",
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: {
        left: 0.4,
        right: 0.4,
        top: 0.5,
        bottom: 0.5,
        header: 0.25,
        footer: 0.25,
      },
    },
  });

  // Blok judul
  const rowTitle1 = wsRekap.addRow(["SMK Citra Negara"]);
  wsRekap.mergeCells(`A1:${lastColLetter}1`);
  rowTitle1.font = { name: "Calibri", size: 15, bold: true, color: { argb: "FF0F1B33" } };
  rowTitle1.alignment = { horizontal: "left", vertical: "middle" };
  rowTitle1.height = 24;

  const rowTitle2 = wsRekap.addRow(["Rekap Nilai"]);
  wsRekap.mergeCells(`A2:${lastColLetter}2`);
  rowTitle2.font = { name: "Calibri", size: 12, bold: true, color: { argb: "FF334155" } };
  rowTitle2.alignment = { horizontal: "left", vertical: "middle" };
  rowTitle2.height = 20;

  const infoPairs: [string, string | number][] = [];
  if (dataset.jenis === "kuis" && dataset.judulKuis) {
    infoPairs.push(["Judul Kuis", dataset.judulKuis]);
  }
  infoPairs.push(
    ["Mata Pelajaran", dataset.mataPelajaran],
    ["Kelas", dataset.kelas],
    ["Nama Guru", dataset.guruInfoLabel],
    ["KKM", dataset.kkm],
    ["Tanggal Cetak", dataset.tanggalCetak]
  );
  if (dataset.hanyaRemed) {
    infoPairs.push(["Filter Tampilan", "Hanya siswa remedial"]);
  }

  for (const [label, val] of infoPairs) {
    const r = wsRekap.addRow([label, val]);
    r.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF475569" } };
    r.getCell(2).font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
    r.getCell(2).alignment = { horizontal: "left" };
    if (colCount > 2) {
      wsRekap.mergeCells(`B${r.number}:${lastColLetter}${r.number}`);
    }
  }

  wsRekap.addRow([]); // baris pemisah

  // Header tabel
  const headerRow = wsRekap.addRow(dataset.columns.map((c) => c.label));
  const headerRowNumber = headerRow.number;
  headerRow.height = 24;
  headerRow.eachCell((cell, colIdx) => {
    const colDef = dataset.columns[colIdx - 1];
    cell.fill = HEADER_FILL;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.border = THIN_BORDER;
    cell.alignment = {
      horizontal: colDef?.align === "right" ? "right" : colDef?.align === "center" ? "center" : "left",
      vertical: "middle",
      wrapText: true,
    };
  });

  // Baris data
  if (dataset.rows.length === 0) {
    const emptyRow = wsRekap.addRow(["Tidak ada data nilai yang sesuai."]);
    wsRekap.mergeCells(`A${emptyRow.number}:${lastColLetter}${emptyRow.number}`);
    emptyRow.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    emptyRow.getCell(1).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF64748B" } };
    emptyRow.getCell(1).border = THIN_BORDER;
  } else {
    dataset.rows.forEach((row, idx) => {
      const rowValues = dataset.columns.map((col) => {
        if (col.key === "keterangan") {
          return row.isRemed ? "REMED" : "Tuntas";
        }
        const v = row.values[col.key];
        return v === null || v === undefined ? "-" : v;
      });

      const excelRow = wsRekap.addRow(rowValues);
      excelRow.height = 20;

      excelRow.eachCell((cell, colIdx) => {
        const colDef = dataset.columns[colIdx - 1];
        const rawVal = row.values[colDef.key];
        const isNumberVal = typeof rawVal === "number" && Number.isFinite(rawVal);
        const isBelowKkm = Boolean(colDef.isScore && isNumberVal && rawVal < dataset.kkm);

        cell.border = THIN_BORDER;

        if (row.isRemed) {
          cell.fill = REMED_ROW_FILL;
        } else if (idx % 2 === 1) {
          cell.fill = ZEBRA_FILL;
        }

        if (colDef.key === "keterangan") {
          cell.font = {
            name: "Calibri",
            size: 10,
            bold: row.isRemed,
            color: { argb: row.isRemed ? "FFDC2626" : "FF15803D" },
          };
          cell.alignment = { horizontal: "center", vertical: "middle" };
        } else if (isBelowKkm) {
          cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFDC2626" } };
          cell.alignment = { horizontal: "right", vertical: "middle" };
        } else {
          cell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
          if (isNumberVal || colDef.isNumeric) {
            cell.alignment = {
              horizontal: colDef.key === "no" ? "center" : "right",
              vertical: "middle",
            };
          } else {
            cell.alignment = {
              horizontal: colDef.align === "center" ? "center" : "left",
              vertical: "middle",
            };
          }
        }
      });
    });
  }

  // Freeze header, autofilter, dan repeat header saat print
  wsRekap.views = [{ state: "frozen", ySplit: headerRowNumber }];
  wsRekap.autoFilter = {
    from: { row: headerRowNumber, column: 1 },
    to: { row: headerRowNumber, column: colCount },
  };
  wsRekap.pageSetup.printTitlesRow = `${headerRowNumber}:${headerRowNumber}`;

  const minWidths = dataset.columns.map((c) => (c.key === "no" ? 6 : c.key === "nis" ? 14 : 12));
  fitColumnWidths(wsRekap, headerRowNumber, colCount, minWidths);
  // Pastikan kolom info label di kolom A tetap terbaca rapi
  wsRekap.getColumn(1).width = Math.max(wsRekap.getColumn(1).width || 8, 16);

  // =========================================================================
  // 2. SHEET "Ringkasan"
  // =========================================================================
  const wsRingkasan = wb.addWorksheet("Ringkasan", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const rTitle = wsRingkasan.addRow(["Ringkasan Rekap Nilai"]);
  wsRingkasan.mergeCells("A1:B1");
  rTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF0F1B33" } };
  rTitle.height = 22;

  wsRingkasan.addRow(["Mata Pelajaran", dataset.mataPelajaran]);
  wsRingkasan.addRow(["Kelas", dataset.kelas]);
  wsRingkasan.addRow(["KKM", dataset.kkm]);
  wsRingkasan.addRow([]);

  const rHead = wsRingkasan.addRow(["Indikator", "Nilai"]);
  rHead.height = 22;
  rHead.eachCell((cell, i) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: i === 2 ? "right" : "left", vertical: "middle" };
  });

  const ringkasanRows: [string, number | string][] = [
    ["Jumlah Siswa", dataset.ringkasan.jumlahSiswa],
    ["Tuntas (>= KKM)", dataset.ringkasan.tuntas],
    ["Remed (< KKM)", dataset.ringkasan.remed],
    ["Persentase Ketuntasan", `${dataset.ringkasan.persentaseKetuntasan}%`],
    ["Rata-rata", dataset.ringkasan.rataRata],
    ["Nilai Tertinggi", dataset.ringkasan.tertinggi],
    ["Nilai Terendah", dataset.ringkasan.terendah],
  ];

  for (const [label, val] of ringkasanRows) {
    const row = wsRingkasan.addRow([label, val]);
    row.height = 20;
    row.getCell(1).border = THIN_BORDER;
    row.getCell(1).font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF334155" } };
    row.getCell(2).border = THIN_BORDER;
    row.getCell(2).font = {
      name: "Calibri",
      size: 10,
      bold: label.startsWith("Remed"),
      color: { argb: label.startsWith("Remed") && dataset.ringkasan.remed > 0 ? "FFDC2626" : "FF0F172A" },
    };
    row.getCell(2).alignment = { horizontal: "right", vertical: "middle" };
  }

  wsRingkasan.getColumn(1).width = 28;
  wsRingkasan.getColumn(2).width = 18;

  // =========================================================================
  // 3. SHEET "Daftar remed"
  // =========================================================================
  const wsRemed = wb.addWorksheet("Daftar remed", {
    pageSetup: { paperSize: 9, orientation: "portrait", fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  const remedTitle = wsRemed.addRow(["Daftar Siswa Remedial (Urut dari Nilai Terendah)"]);
  wsRemed.mergeCells("A1:G1");
  remedTitle.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FF991B1B" } };
  remedTitle.height = 22;

  wsRemed.addRow(["Mata Pelajaran", dataset.mataPelajaran]);
  wsRemed.addRow(["Kelas", dataset.kelas]);
  wsRemed.addRow(["KKM", dataset.kkm]);
  wsRemed.addRow([]);

  const remedHeader = wsRemed.addRow(["No", "NIS", "Nama", "Kelas", "Nilai", "KKM", "Selisih dari KKM"]);
  const remedHeaderRowNum = remedHeader.number;
  remedHeader.height = 22;
  const remedAligns: ("center" | "left" | "right")[] = ["center", "left", "left", "left", "right", "right", "right"];
  remedHeader.eachCell((cell, i) => {
    cell.fill = HEADER_FILL;
    cell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: remedAligns[i - 1], vertical: "middle" };
  });

  if (dataset.daftarRemed.length === 0) {
    const emptyRemed = wsRemed.addRow(["Tidak ada siswa remedial (semua siswa tuntas)."]);
    wsRemed.mergeCells(`A${emptyRemed.number}:G${emptyRemed.number}`);
    emptyRemed.getCell(1).alignment = { horizontal: "center", vertical: "middle" };
    emptyRemed.getCell(1).font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF15803D" } };
    emptyRemed.getCell(1).border = THIN_BORDER;
  } else {
    for (const item of dataset.daftarRemed) {
      const r = wsRemed.addRow([
        item.no,
        item.nis,
        item.nama,
        item.kelas,
        item.nilai,
        dataset.kkm,
        item.selisihKkm,
      ]);
      r.height = 20;
      r.eachCell((cell, i) => {
        cell.fill = REMED_ROW_FILL;
        cell.border = THIN_BORDER;
        const isRedBold = i === 5 || i === 7;
        cell.font = {
          name: "Calibri",
          size: 10,
          bold: isRedBold,
          color: { argb: isRedBold ? "FFDC2626" : "FF0F172A" },
        };
        cell.alignment = { horizontal: remedAligns[i - 1], vertical: "middle" };
      });
    }
  }

  wsRemed.views = [{ state: "frozen", ySplit: remedHeaderRowNum }];
  wsRemed.autoFilter = {
    from: { row: remedHeaderRowNum, column: 1 },
    to: { row: remedHeaderRowNum, column: 7 },
  };
  wsRemed.pageSetup.printTitlesRow = `${remedHeaderRowNum}:${remedHeaderRowNum}`;
  fitColumnWidths(wsRemed, remedHeaderRowNum, 7, [6, 14, 22, 14, 10, 10, 18]);
  wsRemed.getColumn(1).width = Math.max(wsRemed.getColumn(1).width || 8, 16);

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
