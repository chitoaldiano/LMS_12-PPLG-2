// models/Tugas.ts
// Fitur: Guru "Buat Tugas" & "Lihat Tugas", Siswa "Upload Tugas"

import mongoose, { Schema, Document, Model, Types } from "mongoose";

export interface ITugasSubmission {
  siswa: Types.ObjectId;
  fileUrl: string;
  namaFile?: string | null;
  tipe: "link" | "pdf" | "foto";
  waktuKumpul: Date;
  terlambat?: boolean;
  nilai?: number | null;
  catatan?: string | null;
}

export interface ITugas extends Document {
  judul: string;
  deskripsi?: string;
  fileUrl?: string | null;
  namaFile?: string | null;
  mataPelajaran: string;
  kelas: string;
  guru: Types.ObjectId;
  deadline: Date;
  submissions: ITugasSubmission[];
}

const TugasSchema = new Schema<ITugas>(
  {
    judul: {
      type: String,
      required: true,
    },
    deskripsi: {
      type: String,
    },
    fileUrl: {
      type: String,
      default: null, // data URI base64 PDF lampiran tugas dari guru (opsional)
    },
    namaFile: {
      type: String,
      default: null,
    },
    mataPelajaran: {
      type: String,
      required: true,
    },
    kelas: {
      type: String,
      required: true,
    },
    guru: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    deadline: {
      type: Date,
      required: true,
    },
    // Kumpulan submission dari siswa (via upload, sesuai catatanmu)
    submissions: [
      {
        siswa: { type: Schema.Types.ObjectId, ref: "User" },
        fileUrl: { type: String, required: true }, // link, atau data URI base64 kalau upload PDF
        namaFile: { type: String, default: null }, // nama file asli kalau upload PDF
        tipe: { type: String, enum: ["link", "pdf", "foto"], default: "link" },
        waktuKumpul: { type: Date, default: Date.now },
        terlambat: { type: Boolean, default: false },
        nilai: { type: Number, default: null },
        catatan: { type: String, default: null },
      },
    ],
  },
  { timestamps: true }
);

export default (mongoose.models.Tugas as Model<ITugas>) || mongoose.model<ITugas>("Tugas", TugasSchema);