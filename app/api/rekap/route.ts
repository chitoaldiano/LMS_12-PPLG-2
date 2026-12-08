// app/api/rekap/route.ts
// GET /api/rekap?jenis=rekap&guru=...&kelas=...&mapel=...&kkm=...&hanyaRemed=...
// Mengembalikan dataset JSON matriks rekap nilai untuk tampilan di dashboard (dengan aturan akses yang sama).

import { buildRekapDataset, RekapAccessError, type RekapJenis } from "@/lib/rekapNilai";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSession(["admin", "guru", "kepsek", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    const sp = new URL(request.url).searchParams;
    const jenisRaw = (sp.get("jenis") || "rekap").trim().toLowerCase();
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

    return Response.json({ success: true, data: dataset });
  } catch (error: unknown) {
    if (error instanceof RekapAccessError) {
      return Response.json({ success: false, message: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Gagal memuat rekap nilai.";
    console.error("[rekap]", error);
    return Response.json({ success: false, message }, { status: 500 });
  }
}
