// app/api/users/logout/route.ts
// POST /api/users/logout -> menghapus cookie sesi HttpOnly

import { clearSessionCookie } from "@/lib/auth";

export async function POST() {
  await clearSessionCookie();
  return Response.json({ success: true, message: "Logout berhasil" });
}
