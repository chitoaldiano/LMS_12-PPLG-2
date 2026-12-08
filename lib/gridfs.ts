import mongoose from "mongoose";
import { Readable } from "stream";
import connectDB from "@/lib/mongodb";

export async function getGridFSBucket() {
  const conn = await connectDB();
  const db = conn.connection.db;
  if (!db) {
    throw new Error("Koneksi database belum siap untuk GridFS");
  }
  return new mongoose.mongo.GridFSBucket(db, { bucketName: "lms_files" });
}

export async function uploadBufferToGridFS(
  buffer: Buffer,
  filename: string,
  contentType: string,
  metadata?: Record<string, unknown>
): Promise<string> {
  const bucket = await getGridFSBucket();
  return new Promise((resolve, reject) => {
    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        contentType,
        ...(metadata || {}),
      },
    });
    const readable = Readable.from(buffer);
    readable
      .pipe(uploadStream)
      .on("error", (err) => reject(err))
      .on("finish", () => resolve(String(uploadStream.id)));
  });
}
