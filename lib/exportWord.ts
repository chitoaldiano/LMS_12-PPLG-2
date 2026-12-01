// lib/exportWord.ts
// Menghasilkan dokumen Word (.docx) A4 margin 2 cm, font Calibri 11, siap cetak, dengan penanda remedial.

import {
  AlignmentType,
  BorderStyle,
  convertMillimetersToTwip,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { getLogoBuffer, type RekapDataset } from "@/lib/rekapNilai";

const FONT_NAME = "Calibri";
const SIZE_BODY = 22; // 11pt
const SIZE_SMALL = 20; // 10pt
const SIZE_TITLE = 28; // 14pt
const SIZE_SUBTITLE = 24; // 12pt

const COLOR_DARK = "0F1B33";
const COLOR_HEADER_BG = "D6E6F4"; // biru muda
const COLOR_REMED_BG = "FDE8E8"; // merah muda
const COLOR_REMED_TEXT = "DC2626";
const COLOR_TUNTAS_TEXT = "15803D";
const COLOR_BORDER = "CBD5E1";

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
};

const THIN_TABLE_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  left: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  right: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: COLOR_BORDER },
};

const CELL_MARGINS = {
  top: 70,
  bottom: 70,
  left: 100,
  right: 100,
};

function makeText(
  text: string,
  opts: { bold?: boolean; italic?: boolean; color?: string; size?: number } = {}
) {
  return new TextRun({
    text,
    font: FONT_NAME,
    size: opts.size ?? SIZE_BODY,
    bold: opts.bold,
    italics: opts.italic,
    color: opts.color ?? "1E293B",
  });
}

function makeCell(
  text: string,
  opts: {
    bold?: boolean;
    italic?: boolean;
    color?: string;
    bg?: string;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    size?: number;
  } = {}
) {
  return new TableCell({
    verticalAlign: VerticalAlign.CENTER,
    margins: CELL_MARGINS,
    shading: opts.bg
      ? { type: ShadingType.CLEAR, color: "auto", fill: opts.bg }
      : undefined,
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.LEFT,
        spacing: { before: 0, after: 0 },
        children: [
          makeText(text, {
            bold: opts.bold,
            italic: opts.italic,
            color: opts.color,
            size: opts.size,
          }),
        ],
      }),
    ],
  });
}

export async function generateRekapWord(dataset: RekapDataset): Promise<Buffer> {
  const logoBuffer = getLogoBuffer();
  const isLandscape = dataset.columns.length > 8;
  const margin2Cm = convertMillimetersToTwip(20);

  // =========================================================================
  // 1. KOP SURAT (Logo opsional + SMK Citra Negara + REKAP NILAI)
  // =========================================================================
  const kopChildren: (Paragraph | Table)[] = [];

  if (logoBuffer) {
    const kopTable = new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.LEFT,
                  spacing: { before: 0, after: 0 },
                  children: [
                    new ImageRun({
                      type: "png",
                      data: logoBuffer,
                      transformation: { width: 52, height: 52 },
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 70, type: WidthType.PERCENTAGE },
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 40 },
                  children: [makeText("SMK Citra Negara", { bold: true, size: SIZE_TITLE, color: COLOR_DARK })],
                }),
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { before: 0, after: 0 },
                  children: [makeText("REKAP NILAI", { bold: true, size: SIZE_SUBTITLE, color: COLOR_DARK })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 15, type: WidthType.PERCENTAGE },
              children: [new Paragraph({ spacing: { before: 0, after: 0 } })],
            }),
          ],
        }),
      ],
    });
    kopChildren.push(kopTable);
  } else {
    kopChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 40 },
        children: [makeText("SMK Citra Negara", { bold: true, size: SIZE_TITLE, color: COLOR_DARK })],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 0, after: 80 },
        children: [makeText("REKAP NILAI", { bold: true, size: SIZE_SUBTITLE, color: COLOR_DARK })],
      })
    );
  }

  // Garis pemisah kop
  kopChildren.push(
    new Paragraph({
      spacing: { before: 80, after: 140 },
      border: {
        bottom: { style: BorderStyle.DOUBLE, size: 8, color: COLOR_DARK },
      },
      children: [],
    })
  );

  // Blok info
  const infoPairs: [string, string][] = [];
  if (dataset.jenis === "kuis" && dataset.judulKuis) {
    infoPairs.push(["Judul Kuis", dataset.judulKuis]);
  }
  infoPairs.push(
    ["Mata Pelajaran", dataset.mataPelajaran],
    ["Kelas", dataset.kelas],
    ["Guru", dataset.guruInfoLabel],
    ["KKM", String(dataset.kkm)],
    ["Tanggal Cetak", dataset.tanggalCetak]
  );
  if (dataset.hanyaRemed) {
    infoPairs.push(["Filter", "Hanya siswa remedial"]);
  }

  const infoTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: infoPairs.map(
      ([label, val]) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 22, type: WidthType.PERCENTAGE },
              margins: { top: 25, bottom: 25, left: 0, right: 60 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [makeText(label, { bold: true, size: SIZE_BODY })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 3, type: WidthType.PERCENTAGE },
              margins: { top: 25, bottom: 25, left: 0, right: 40 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [makeText(":", { size: SIZE_BODY })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 75, type: WidthType.PERCENTAGE },
              margins: { top: 25, bottom: 25, left: 0, right: 0 },
              children: [
                new Paragraph({
                  spacing: { before: 0, after: 0 },
                  children: [makeText(val, { size: SIZE_BODY })],
                }),
              ],
            }),
          ],
        })
    ),
  });

  // =========================================================================
  // 2. TABEL NILAI UTAMA
  // =========================================================================
  const tableSize = dataset.columns.length > 7 ? SIZE_SMALL : SIZE_BODY;

  const mainHeaderRow = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: dataset.columns.map((col) =>
      makeCell(col.label, {
        bold: true,
        color: COLOR_DARK,
        bg: COLOR_HEADER_BG,
        size: tableSize,
        align:
          col.align === "right"
            ? AlignmentType.RIGHT
            : col.align === "center"
              ? AlignmentType.CENTER
              : AlignmentType.LEFT,
      })
    ),
  });

  const mainDataRows: TableRow[] =
    dataset.rows.length === 0
      ? [
          new TableRow({
            children: [
              new TableCell({
                columnSpan: dataset.columns.length,
                margins: CELL_MARGINS,
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [makeText("Tidak ada data nilai yang sesuai.", { italic: true, size: tableSize })],
                  }),
                ],
              }),
            ],
          }),
        ]
      : dataset.rows.map((row) => {
          const rowBg = row.isRemed ? COLOR_REMED_BG : undefined;
          return new TableRow({
            cantSplit: true,
            children: dataset.columns.map((col) => {
              if (col.key === "keterangan") {
                return makeCell(row.isRemed ? "Remed" : "Tuntas", {
                  bold: row.isRemed,
                  color: row.isRemed ? COLOR_REMED_TEXT : COLOR_TUNTAS_TEXT,
                  bg: rowBg,
                  align: AlignmentType.CENTER,
                  size: tableSize,
                });
              }

              const rawVal = row.values[col.key];
              const isNum = typeof rawVal === "number" && Number.isFinite(rawVal);
              const isBelowKkm = Boolean(col.isScore && isNum && rawVal < dataset.kkm);
              const text = rawVal === null || rawVal === undefined ? "-" : String(rawVal);

              return makeCell(text, {
                bold: isBelowKkm,
                color: isBelowKkm ? COLOR_REMED_TEXT : "1E293B",
                bg: rowBg,
                size: tableSize,
                align:
                  col.key === "no"
                    ? AlignmentType.CENTER
                    : isNum || col.isNumeric
                      ? AlignmentType.RIGHT
                      : AlignmentType.LEFT,
              });
            }),
          });
        });

  const mainTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: THIN_TABLE_BORDERS,
    rows: [mainHeaderRow, ...mainDataRows],
  });

  // =========================================================================
  // 3. RINGKASAN
  // =========================================================================
  const summaryHeader = new Paragraph({
    spacing: { before: 220, after: 80 },
    children: [makeText("Ringkasan", { bold: true, size: SIZE_SUBTITLE, color: COLOR_DARK })],
  });

  const summaryTable = new Table({
    width: { size: 55, type: WidthType.PERCENTAGE },
    borders: THIN_TABLE_BORDERS,
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          makeCell("Keterangan", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, size: SIZE_SMALL }),
          makeCell("Jumlah / Nilai", {
            bold: true,
            bg: COLOR_HEADER_BG,
            color: COLOR_DARK,
            align: AlignmentType.RIGHT,
            size: SIZE_SMALL,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Jumlah Siswa", { size: SIZE_SMALL }),
          makeCell(String(dataset.ringkasan.jumlahSiswa), { align: AlignmentType.RIGHT, size: SIZE_SMALL }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Tuntas", { size: SIZE_SMALL }),
          makeCell(String(dataset.ringkasan.tuntas), { align: AlignmentType.RIGHT, size: SIZE_SMALL }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Remed", { size: SIZE_SMALL }),
          makeCell(String(dataset.ringkasan.remed), {
            bold: dataset.ringkasan.remed > 0,
            color: dataset.ringkasan.remed > 0 ? COLOR_REMED_TEXT : "1E293B",
            align: AlignmentType.RIGHT,
            size: SIZE_SMALL,
          }),
        ],
      }),
      new TableRow({
        children: [
          makeCell("Rata-rata", { size: SIZE_SMALL }),
          makeCell(String(dataset.ringkasan.rataRata), { align: AlignmentType.RIGHT, size: SIZE_SMALL }),
        ],
      }),
    ],
  });

  // =========================================================================
  // 4. DAFTAR SISWA REMEDIAL (Tabel kecil)
  // =========================================================================
  const remedTitle = new Paragraph({
    spacing: { before: 220, after: 80 },
    children: [makeText("Daftar siswa remedial", { bold: true, size: SIZE_SUBTITLE, color: COLOR_DARK })],
  });

  const remedSectionElement: Paragraph | Table =
    dataset.daftarRemed.length === 0
      ? new Paragraph({
          spacing: { before: 0, after: 120 },
          children: [makeText("Tidak ada siswa remedial (semua siswa tuntas).", { italic: true, size: SIZE_BODY })],
        })
      : new Table({
          width: { size: 85, type: WidthType.PERCENTAGE },
          borders: THIN_TABLE_BORDERS,
          rows: [
            new TableRow({
              tableHeader: true,
              cantSplit: true,
              children: [
                makeCell("No", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, align: AlignmentType.CENTER, size: SIZE_SMALL }),
                makeCell("NIS", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, size: SIZE_SMALL }),
                makeCell("Nama", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, size: SIZE_SMALL }),
                makeCell("Nilai", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, align: AlignmentType.RIGHT, size: SIZE_SMALL }),
                makeCell("Selisih dari KKM", { bold: true, bg: COLOR_HEADER_BG, color: COLOR_DARK, align: AlignmentType.RIGHT, size: SIZE_SMALL }),
              ],
            }),
            ...dataset.daftarRemed.map(
              (item) =>
                new TableRow({
                  cantSplit: true,
                  children: [
                    makeCell(String(item.no), { bg: COLOR_REMED_BG, align: AlignmentType.CENTER, size: SIZE_SMALL }),
                    makeCell(item.nis, { bg: COLOR_REMED_BG, size: SIZE_SMALL }),
                    makeCell(item.nama, { bg: COLOR_REMED_BG, size: SIZE_SMALL }),
                    makeCell(String(item.nilai), {
                      bold: true,
                      color: COLOR_REMED_TEXT,
                      bg: COLOR_REMED_BG,
                      align: AlignmentType.RIGHT,
                      size: SIZE_SMALL,
                    }),
                    makeCell(String(item.selisihKkm), {
                      bold: true,
                      color: COLOR_REMED_TEXT,
                      bg: COLOR_REMED_BG,
                      align: AlignmentType.RIGHT,
                      size: SIZE_SMALL,
                    }),
                  ],
                })
            ),
          ],
        });

  // =========================================================================
  // 5. BLOK TANDA TANGAN
  // =========================================================================
  const spacerBeforeSign = new Paragraph({ spacing: { before: 280, after: 0 }, children: [] });

  const kepsekLine = dataset.kepsekNama || "__________________________";
  const guruLine = dataset.guruNama || "__________________________";

  const signatureTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: NO_BORDERS,
    rows: [
      new TableRow({
        cantSplit: true,
        children: [
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [makeText("Mengetahui,", { size: SIZE_BODY })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 720 },
                children: [makeText("Kepala Sekolah", { bold: true, size: SIZE_BODY })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [makeText(kepsekLine, { bold: Boolean(dataset.kepsekNama), size: SIZE_BODY })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 50, type: WidthType.PERCENTAGE },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 20 },
                children: [makeText(`Depok, ${dataset.tanggalCetak}`, { size: SIZE_BODY })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 720 },
                children: [makeText("Guru Mata Pelajaran", { bold: true, size: SIZE_BODY })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { before: 0, after: 0 },
                children: [makeText(guruLine, { bold: Boolean(dataset.guruNama), size: SIZE_BODY })],
              }),
            ],
          }),
        ],
      }),
    ],
  });

  // =========================================================================
  // 6. DOCUMENT + FOOTER NOMOR HALAMAN ("Halaman X dari Y")
  // =========================================================================
  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: FONT_NAME,
            size: SIZE_BODY,
          },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: {
              width: convertMillimetersToTwip(210),
              height: convertMillimetersToTwip(297),
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: margin2Cm,
              right: margin2Cm,
              bottom: margin2Cm,
              left: margin2Cm,
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    children: ["Halaman ", PageNumber.CURRENT, " dari ", PageNumber.TOTAL_PAGES],
                    font: FONT_NAME,
                    size: 18,
                    color: "64748B",
                  }),
                ],
              }),
            ],
          }),
        },
        children: [
          ...kopChildren,
          infoTable,
          new Paragraph({ spacing: { before: 120, after: 0 }, children: [] }),
          mainTable,
          summaryHeader,
          summaryTable,
          remedTitle,
          remedSectionElement,
          spacerBeforeSign,
          signatureTable,
        ],
      },
    ],
  });

  return await Packer.toBuffer(doc);
}
