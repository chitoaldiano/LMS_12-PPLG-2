// app/api/rekap/export/route.ts
// GET /api/rekap/export?format=xlsx|docx&jenis=kuis|rekap&kuisId=...&kelas=...&mapel=...&guru=...&kkm=...&hanyaRemed=...

import {
  buildExportFilename,
  buildRekapDataset,
  RekapAccessError,
  type RekapJenis,
} from "@/lib/rekapNilai";
import { generateRekapExcel } from "@/lib/exportExcel";
import { generateRekapWord } from "@/lib/exportWord";
import { requireSession } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSession(["admin", "guru", "kepsek", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    const sp = new URL(request.url).searchParams;
    const format = (sp.get("format") || "").trim().toLowerCase();
    const jenisRaw = (sp.get("jenis") || "").trim().toLowerCase();

    if (format !== "xlsx" && format !== "docx") {
      return Response.json(
        { success: false, message: "Parameter format harus 'xlsx' atau 'docx'." },
        { status: 400 }
      );
    }

    if (jenisRaw !== "kuis" && jenisRaw !== "rekap") {
      return Response.json(
        { success: false, message: "Parameter jenis harus 'kuis' atau 'rekap'." },
        { status: 400 }
      );
    }

    const jenis: RekapJenis = jenisRaw;
    const hanyaRemedVal = (sp.get("hanyaRemed") || "").trim().toLowerCase();
    const hanyaRemed = hanyaRemedVal === "true" || hanyaRemedVal === "1";

    const dataset = await buildRekapDataset({
      jenis,
      kuisId: sp.get("kuisId") || undefined,
      kelas: sp.get("kelas") || undefined,
      mapel: sp.get("mapel") || undefined,
      jurusan: sp.get("jurusan") || undefined,
      jenisNilai: sp.get("jenisNilai") || undefined,
      guru: sp.get("guru") || undefined,
      filterGuru: sp.get("filterGuru") || undefined,
      peminta: sp.get("peminta") || undefined,
      role: sp.get("role") || undefined,
      kkm: sp.get("kkm"),
      hanyaRemed,
    });

    const filename = buildExportFilename(
      dataset.mataPelajaran === "Semua Mata Pelajaran" ? "" : dataset.mataPelajaran,
      dataset.kelas === "Semua Kelas" ? "" : dataset.kelas,
      dataset.tanggalIso,
      format
    );

    if (format === "xlsx") {
      const buffer = await generateRekapExcel(dataset);
      return new Response(new Uint8Array(buffer), {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${filename}"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const buffer = await generateRekapWord(dataset);
    return new Response(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error: unknown) {
    if (error instanceof RekapAccessError) {
      return Response.json({ success: false, message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Gagal mengekspor rekap nilai.";
    console.error("[rekap/export]", error);
    return Response.json({ success: false, message }, { status: 500 });
  }
}
