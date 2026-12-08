// app/api/users/route.ts
// Ambil daftar semua user, bisa difilter per role
// Akses: GET /api/users
//        GET /api/users?role=guru
//        GET /api/users?role=siswa&kelas=X PPLG 1

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import { requireSession } from "@/lib/auth";

export async function GET(request: Request) {
  const auth = await requireSession(["admin", "guru", "kepsek", "kurikulum"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const { searchParams } = new URL(request.url);
    const role = searchParams.get("role");
    const kelas = searchParams.get("kelas");

    const filter: any = {};
    if (role) filter.role = role;
    if (kelas) filter.kelas = kelas;

    // -password artinya: ambil semua field KECUALI password
    const daftarUser = await User.find(filter)
      .select("-password")
      .sort({ createdAt: -1 });

    return Response.json({ success: true, data: daftarUser });
  } catch (error: any) {
    console.error(error);
    return Response.json(
      { success: false, message: error.message },
      { status: 500 }
    );
  }
}