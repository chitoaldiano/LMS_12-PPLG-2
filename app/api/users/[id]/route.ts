// app/api/users/[id]/route.ts
// Akses: DELETE /api/users/ID_USER  -> hapus user (+ bersihkan relasi guru)
//        PUT    /api/users/ID_USER  -> edit user (+ sinkronisasi mapel guru & jurusan kelas siswa)

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { requireSession } from "@/lib/auth";
import {
  cleanupDeletedGuruRelations,
  resolveMapelNames,
  resolveOrCreateKelas,
  syncGuruToMapelPengajar,
} from "@/lib/syncRelasi";

type Params = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, { params }: Params) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;

    if (id === auth.session.userId) {
      return Response.json(
        { success: false, message: "Tidak dapat menghapus akun yang sedang login" },
        { status: 400 }
      );
    }

    const dihapus = await User.findByIdAndDelete(id);

    if (!dihapus) {
      return Response.json(
        { success: false, message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    if (dihapus.role === "guru") {
      await cleanupDeletedGuruRelations(id);
    }

    return Response.json({ success: true, message: "User berhasil dihapus" });
  } catch (error: unknown) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Gagal menghapus user";
    return Response.json({ success: false, message }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params) {
  const auth = await requireSession();
  if (!auth.ok) return auth.response;

  try {
    await connectDB();
    const { id } = await params;
    const isAdmin = auth.session.role === "admin";
    const isSelf = auth.session.userId === id;

    if (!isAdmin && !isSelf) {
      return Response.json(
        { success: false, message: "Akses ditolak: Anda tidak berhak mengubah data user ini" },
        { status: 403 }
      );
    }

    const existingUser = await User.findById(id).lean();
    if (!existingUser) {
      return Response.json(
        { success: false, message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    const body = await request.json();

    // Non-admin hanya boleh mengubah profil pribadinya (noTelepon, alamat, foto)
    const dataUpdate: Record<string, unknown> = isAdmin
      ? { ...body }
      : {
          ...(body.noTelepon !== undefined ? { noTelepon: body.noTelepon } : {}),
          ...(body.alamat !== undefined ? { alamat: body.alamat } : {}),
          ...(body.foto !== undefined ? { foto: body.foto } : {}),
        };
    const hapusField: Record<string, string> = {};

    const kelasMengajarExplicit = Array.isArray(body.kelasMengajar)
      ? body.kelasMengajar.map((k: unknown) => String(k || "").trim()).filter(Boolean)
      : undefined;
    const penugasanMapelExplicit = Array.isArray(body.penugasanMapel)
      ? body.penugasanMapel
          .filter((p: unknown) => p && typeof p === "object" && "mapel" in p)
          .map((p: { mapel?: unknown; kelas?: unknown; auto?: unknown }) => ({
            mapel: String(p.mapel || "").trim(),
            kelas: Array.isArray(p.kelas)
              ? p.kelas.map((k) => String(k || "").trim()).filter(Boolean)
              : [],
            auto: Boolean(p.auto),
          }))
      : undefined;
    delete dataUpdate.kelasMengajar;
    delete dataUpdate.penugasanMapel;
    delete dataUpdate.autoAssignKelas;

    // Kalau ada password baru dikirim, hash dulu. Kalau kosong, jangan diubah.
    if (typeof dataUpdate.password === "string" && dataUpdate.password.trim()) {
      const salt = await bcrypt.genSalt(10);
      dataUpdate.password = await bcrypt.hash(dataUpdate.password.trim(), salt);
    } else {
      delete dataUpdate.password;
    }

    // Field login yang unik: kalau dikosongkan, HAPUS fieldnya
    for (const f of ["username", "email", "nisn", "nip"]) {
      if (f in dataUpdate && (dataUpdate[f] === "" || dataUpdate[f] == null)) {
        delete dataUpdate[f];
        hapusField[f] = "";
      }
    }
    if (typeof dataUpdate.username === "string")
      dataUpdate.username = dataUpdate.username.toLowerCase().trim();
    if (typeof dataUpdate.email === "string")
      dataUpdate.email = dataUpdate.email.toLowerCase().trim();

    // Role tidak boleh diubah lewat sini
    delete dataUpdate.role;

    // Sinkronkan jurusan jika kelas siswa berubah
    if (isAdmin && existingUser.role === "siswa" && typeof dataUpdate.kelas === "string") {
      const kelasTrim = dataUpdate.kelas.trim();
      if (kelasTrim) {
        const kelasObj = await resolveOrCreateKelas(
          kelasTrim,
          typeof dataUpdate.jurusan === "string" ? dataUpdate.jurusan : undefined,
          true
        );
        if (kelasObj) {
          dataUpdate.kelas = kelasObj.namaKelas;
          if (!dataUpdate.jurusan || kelasTrim !== existingUser.kelas) {
            dataUpdate.jurusan = kelasObj.jurusan;
          }
        }
      }
    }

    // Normalkan mataPelajaran guru jika ikut dikirim
    let mapelNormalized: string[] | null = null;
    if (isAdmin && existingUser.role === "guru" && "mataPelajaran" in dataUpdate) {
      const rawArr: string[] = Array.isArray(dataUpdate.mataPelajaran)
        ? dataUpdate.mataPelajaran.map((m: unknown) => String(m || "").trim()).filter(Boolean)
        : typeof dataUpdate.mataPelajaran === "string"
        ? dataUpdate.mataPelajaran.split(",").map((m) => m.trim()).filter(Boolean)
        : [];
      mapelNormalized = await resolveMapelNames(rawArr, true);
      dataUpdate.mataPelajaran = mapelNormalized;
    }

    const operasi: Record<string, unknown> = { $set: dataUpdate };
    if (Object.keys(hapusField).length > 0) operasi.$unset = hapusField;

    const userUpdate = await User.findByIdAndUpdate(id, operasi, {
      new: true,
      runValidators: true,
    }).select("-password");

    if (!userUpdate) {
      return Response.json(
        { success: false, message: "User tidak ditemukan" },
        { status: 404 }
      );
    }

    if (isAdmin && existingUser.role === "guru" && mapelNormalized !== null) {
      await syncGuruToMapelPengajar(id, mapelNormalized, {
        kelasMengajar: kelasMengajarExplicit,
        penugasanMapel: penugasanMapelExplicit,
        autoAssignMatchingKelas: body.autoAssignKelas === true,
      });
    }

    return Response.json({ success: true, data: userUpdate });
  } catch (error: unknown) {
    console.error(error);
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error as { code: number }).code === 11000
    ) {
      const kp = (error as { keyPattern?: Record<string, unknown> }).keyPattern || {};
      const field = Object.keys(kp)[0] || "data";
      const label: Record<string, string> = {
        username: "Username",
        email: "Email",
        nisn: "NISN",
        nip: "NIP",
      };
      return Response.json(
        { success: false, message: `${label[field] || field} sudah dipakai user lain` },
        { status: 409 }
      );
    }
    const message = error instanceof Error ? error.message : "Gagal memperbarui user";
    return Response.json({ success: false, message }, { status: 400 });
  }
}
