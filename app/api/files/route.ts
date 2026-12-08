// app/api/files/route.ts
// POST /api/files -> Unggah file PDF atau gambar ke MongoDB GridFS

import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { uploadBufferToGridFS } from "@/lib/gridfs";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10MB

export async function POST(request: Request) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ success: false, message: "File wajib diunggah" }, { status: 400 });
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { success: false, message: "Ukuran file maksimal 10MB" },
        { status: 400 }
      );
    }

    const lower = file.name.toLowerCase();
    const isPdf = file.type === "application/pdf" || lower.endsWith(".pdf");
    const isImage =
      file.type.startsWith("image/") || /\.(jpe?g|png|webp|gif|bmp)$/i.test(lower);

    if (!isPdf && !isImage) {
      return NextResponse.json(
        { success: false, message: "Hanya mendukung file PDF atau gambar (JPG, PNG, WEBP)" },
        { status: 400 }
      );
    }

    const contentType = isPdf
      ? "application/pdf"
      : file.type && file.type.startsWith("image/")
      ? file.type
      : "image/jpeg";

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const fileId = await uploadBufferToGridFS(buffer, file.name, contentType, {
      uploadedBy: auth.session.userId,
      role: auth.session.role,
    });

    return NextResponse.json(
      {
        success: true,
        data: {
          id: fileId,
          url: `/api/files/${fileId}`,
          namaFile: file.name,
          contentType,
          size: file.size,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal mengunggah file";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
