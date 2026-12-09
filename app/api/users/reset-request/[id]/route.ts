// app/api/users/reset-request/[id]/route.ts
// PATCH  /api/users/reset-request/ID -> Admin menyetujui (reset password) atau menolak permintaan
// DELETE /api/users/reset-request/ID -> Admin menghapus riwayat permintaan

import crypto from "crypto";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import PasswordResetRequest from "@/models/PasswordResetRequest";
import { requireSession } from "@/lib/auth";

type Params = { params: Promise<{ id: string }> };

function generateTempPassword(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return `CN-${code}`;
}

export async function PATCH(request: Request, { params }: Params) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Permintaan tidak ditemukan" }, { status: 404 });
    }

    const body = await request.json();
    const action = body?.action;
    if (action !== "approve" && action !== "reject") {
      return Response.json({ success: false, message: "Aksi tidak valid" }, { status: 400 });
    }

    const reqDoc = await PasswordResetRequest.findById(id);
    if (!reqDoc) {
      return Response.json({ success: false, message: "Permintaan tidak ditemukan" }, { status: 404 });
    }
    if (reqDoc.status !== "pending") {
      return Response.json(
        { success: false, message: "Permintaan ini sudah diproses sebelumnya" },
        { status: 400 }
      );
    }

    if (action === "reject") {
      reqDoc.status = "rejected";
      reqDoc.diprosesOleh = new mongoose.Types.ObjectId(auth.session.userId);
      reqDoc.waktuDiproses = new Date();
      await reqDoc.save();
      return Response.json({ success: true, message: "Permintaan reset password ditolak" });
    }

    const customPassword = typeof body?.passwordBaru === "string" ? body.passwordBaru.trim() : "";
    if (customPassword && customPassword.length < 6) {
      return Response.json(
        { success: false, message: "Password baru minimal 6 karakter" },
        { status: 400 }
      );
    }

    const passwordDipakai = customPassword || generateTempPassword();
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(passwordDipakai, salt);

    const updatedUser = await User.findByIdAndUpdate(
      reqDoc.user,
      { $set: { password: passwordHash } },
      { new: true }
    );
    if (!updatedUser) {
      return Response.json({ success: false, message: "Akun pengguna tidak ditemukan" }, { status: 404 });
    }

    reqDoc.status = "approved";
    reqDoc.diprosesOleh = new mongoose.Types.ObjectId(auth.session.userId);
    reqDoc.waktuDiproses = new Date();
    await reqDoc.save();

    return Response.json({
      success: true,
      message: "Password pengguna berhasil direset",
      data: { tempPassword: passwordDipakai },
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal memproses permintaan reset";
    return Response.json({ success: false, message }, { status: 500 });
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return Response.json({ success: false, message: "Permintaan tidak ditemukan" }, { status: 404 });
    }
    await PasswordResetRequest.findByIdAndDelete(id);
    return Response.json({ success: true, message: "Riwayat permintaan dihapus" });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Gagal menghapus permintaan";
    return Response.json({ success: false, message }, { status: 500 });
  }
}
