// app/api/users/password/route.ts
// PUT /api/users/password -> ganti password mandiri untuk user yang sedang login

import bcrypt from "bcryptjs";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

export async function PUT(request: Request) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const body = await request.json();
    const passwordLama = typeof body?.passwordLama === "string" ? body.passwordLama : "";
    const passwordBaru = typeof body?.passwordBaru === "string" ? body.passwordBaru : "";

    if (!passwordLama || !passwordBaru) {
      return Response.json(
        { success: false, message: "Password lama dan password baru wajib diisi" },
        { status: 400 }
      );
    }

    if (passwordBaru.length < 6) {
      return Response.json(
        { success: false, message: "Password baru minimal 6 karakter" },
        { status: 400 }
      );
    }

    const user = await User.findById(auth.session.userId);
    if (!user) {
      return Response.json({ success: false, message: "Akun tidak ditemukan" }, { status: 404 });
    }

    const cocok = await bcrypt.compare(passwordLama, user.password);
    if (!cocok) {
      return Response.json(
        { success: false, message: "Password lama tidak sesuai" },
        { status: 400 }
      );
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(passwordBaru, salt);
    await user.save();

    return Response.json({ success: true, message: "Password berhasil diperbarui" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memperbarui password";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
