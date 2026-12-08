// app/api/users/me/route.ts
// GET /api/users/me -> mengembalikan data user yang sedang login berdasarkan cookie sesi

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const user = await User.findById(auth.session.userId).select("-password").lean();
    if (!user) {
      return Response.json(
        { success: false, message: "Akun tidak ditemukan" },
        { status: 401 }
      );
    }
    return Response.json({ success: true, data: user });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memeriksa sesi";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
