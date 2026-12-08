// app/api/files/[id]/route.ts
// GET /api/files/ID -> Mengambil stream file dari MongoDB GridFS

import mongoose from "mongoose";
import { requireSession } from "@/lib/auth";
import { getGridFSBucket } from "@/lib/gridfs";

export const runtime = "nodejs";

type Params = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Params) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "File tidak ditemukan" }, { status: 404 });
    }

    const objectId = new mongoose.Types.ObjectId(id);
    const bucket = await getGridFSBucket();
    const files = await bucket.find({ _id: objectId }).limit(1).toArray();
    if (!files.length) {
      return Response.json({ success: false, message: "File tidak ditemukan" }, { status: 404 });
    }

    const meta = files[0];
    const contentType =
      (meta.metadata as { contentType?: string } | undefined)?.contentType ||
      "application/octet-stream";

    const stream = bucket.openDownloadStream(objectId);
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk: Buffer) => controller.enqueue(new Uint8Array(chunk)));
        stream.on("end", () => controller.close());
        stream.on("error", (err) => controller.error(err));
      },
      cancel() {
        stream.destroy();
      },
    });

    const safeName = encodeURIComponent(meta.filename || "lampiran");
    return new Response(webStream, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename*=UTF-8''${safeName}`,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal mengunduh file";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
