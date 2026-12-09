// app/api/users/reset-request/route.ts
// POST /api/users/reset-request -> Pengajuan lupa password dari halaman login (publik)
// GET  /api/users/reset-request -> Daftar pengajuan reset password (khusus admin)

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import PasswordResetRequest from "@/models/PasswordResetRequest";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    void User;
    const status = new URL(request.url).searchParams.get("status");
    const filter: Record<string, unknown> = {};
    if (status === "pending" || status === "approved" || status === "rejected") {
      filter.status = status;
    }

    const list = await PasswordResetRequest.find(filter)
      .populate("user", "nama role username email nisn nip kelas")
      .populate("diprosesOleh", "nama")
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    // Urutkan agar status "pending" selalu tampil paling atas
    list.sort((a: any, b: any) => {
      if (a.status === "pending" && b.status !== "pending") return -1;
      if (a.status !== "pending" && b.status === "pending") return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return Response.json({ success: true, data: list });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memuat permintaan reset password";
    return Response.json({ success: false, message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await connectDB();
    const body = await request.json();
    const idTrim = typeof body?.identifier === "string" ? body.identifier.trim() : "";
    const catatan = typeof body?.catatan === "string" ? body.catatan.trim().slice(0, 200) : "";

    if (!idTrim) {
      return Response.json(
        { success: false, message: "Identitas akun (NISN, Email, NIP, atau Username) wajib diisi" },
        { status: 400 }
      );
    }

    const idLower = idTrim.toLowerCase();
    const user = await User.findOne({
      $or: [
        { username: idLower },
        { nisn: idTrim },
        { nip: idTrim },
        { email: idLower },
      ],
    }).select("_id");

    // Tetap kembalikan respons sukses generik agar tidak membocorkan eksistensi akun
    if (user) {
      const existingPending = await PasswordResetRequest.findOne({
        user: user._id,
        status: "pending",
      });
      if (existingPending) {
        if (catatan) existingPending.catatan = catatan;
        existingPending.identifier = idTrim;
        await existingPending.save();
      } else {
        await PasswordResetRequest.create({
          user: user._id,
          identifier: idTrim,
          catatan,
          status: "pending",
        });
      }
    }

    return Response.json(
      {
        success: true,
        message:
          "Jika identitas akun terdaftar, permintaan reset password telah dikirim ke Administrator IT.",
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal mengirim permintaan reset";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
