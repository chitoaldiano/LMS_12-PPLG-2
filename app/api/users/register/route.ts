// app/api/users/register/route.ts
// Buat daftar user baru (siswa, guru, admin, kepsek, kurikulum)
// Akses: POST /api/users/register
//
// Mendukung mode otomatis maupun manual:
//   - Guru: jika email/password kosong & autoGenerate aktif -> dibuatkan otomatis;
//           otomatis menyinkronkan MataPelajaran.pengajar (+ kelas mengajar / wali kelas opsional).
//   - Siswa: jika nis/password kosong -> nis ikut nisn & password otomatis;
//           jurusan otomatis mengikuti kelas (dan bisa auto-create Kelas jika belum ada).

import connectDB from "@/lib/mongodb";
import User from "@/models/User";
import Kelas from "@/models/Kelas";
import bcrypt from "bcryptjs";
import { requireSession } from "@/lib/auth";
import { generateReadablePassword } from "@/lib/adminHelpers";
import {
  generateUniqueGuruEmail,
  resolveMapelNames,
  resolveOrCreateKelas,
  syncGuruToMapelPengajar,
} from "@/lib/syncRelasi";

const LABEL_LOGIN: Record<string, string> = {
  admin: "Username",
  siswa: "NISN",
  kepsek: "NIP",
  guru: "Email",
  kurikulum: "Email",
};

export async function POST(request: Request) {
  const auth = await requireSession(["admin"]);
  if (!auth.ok) return auth.response;

  try {
    await connectDB();

    const body = await request.json();
    const {
      nama,
      username,
      email,
      nisn,
      password,
      role,
      kelas,
      jurusan,
      mataPelajaran,
      nis,
      nip,
      noTelepon,
      jenisKelamin,
      alamat,
      status,
      foto,
      autoGenerateEmail,
      autoGeneratePassword,
      autoCreateKelas,
      autoAssignKelas,
      kelasMengajar,
      penugasanMapel,
      waliKelasUntuk,
    } = body;

    if (!nama || !role) {
      return Response.json(
        { success: false, message: "Nama dan role wajib diisi" },
        { status: 400 }
      );
    }

    const namaTrim = String(nama).trim();
    const passwordPlain =
      String(password || "").trim() ||
      (autoGeneratePassword || role === "guru" || role === "siswa"
        ? generateReadablePassword(role === "guru" ? "GR" : "SW")
        : "");

    if (!passwordPlain) {
      return Response.json(
        { success: false, message: "Password wajib diisi" },
        { status: 400 }
      );
    }

    let emailFinal = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (role === "guru" && !emailFinal && autoGenerateEmail !== false) {
      emailFinal = await generateUniqueGuruEmail(namaTrim);
    }

    // Tentukan field login mana yang wajib dicek, sesuai role
    let dupField = "";
    let dupValue = "";
    if (role === "admin") {
      dupField = "username";
      dupValue = String(username || "").trim().toLowerCase();
    } else if (role === "siswa") {
      dupField = "nisn";
      dupValue = String(nisn || "").trim();
    } else if (role === "kepsek") {
      dupField = "nip";
      dupValue = String(nip || "").trim();
    } else if (role === "guru" || role === "kurikulum") {
      dupField = "email";
      dupValue = emailFinal;
    }

    if (!dupValue) {
      return Response.json(
        { success: false, message: `${LABEL_LOGIN[role] || "Login"} wajib diisi untuk role ini` },
        { status: 400 }
      );
    }

    const userSudahAda = await User.findOne({ [dupField]: dupValue });
    if (userSudahAda) {
      return Response.json(
        { success: false, message: `${LABEL_LOGIN[role]} sudah dipakai, coba yang lain` },
        { status: 409 }
      );
    }

    let kelasFinal = typeof kelas === "string" ? kelas.trim() : "";
    let jurusanFinal = typeof jurusan === "string" ? jurusan.trim() : "";
    let createdKelasName: string | null = null;

    if (role === "siswa") {
      if (!kelasFinal) {
        return Response.json(
          { success: false, message: "Kelas wajib diisi untuk siswa" },
          { status: 400 }
        );
      }
      const kelasObj = await resolveOrCreateKelas(
        kelasFinal,
        jurusanFinal,
        autoCreateKelas !== false
      );
      if (kelasObj) {
        kelasFinal = kelasObj.namaKelas;
        if (!jurusanFinal) jurusanFinal = kelasObj.jurusan;
        if (kelasObj.created) createdKelasName = kelasObj.namaKelas;
      }
    }

    let mapelFinal: string[] | undefined = undefined;
    if (role === "guru") {
      const rawMapel: string[] = Array.isArray(mataPelajaran)
        ? mataPelajaran.map((m: unknown) => String(m || "").trim()).filter(Boolean)
        : typeof mataPelajaran === "string"
        ? mataPelajaran.split(",").map((m) => m.trim()).filter(Boolean)
        : [];
      mapelFinal = await resolveMapelNames(rawMapel, true);
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(passwordPlain, salt);

    const dataBaru: Record<string, unknown> = {
      nama: namaTrim,
      password: passwordHash,
      role,
      kelas: kelasFinal || undefined,
      jurusan: jurusanFinal || undefined,
      mataPelajaran: mapelFinal,
      nis:
        role === "siswa"
          ? String(nis || "").trim() || String(nisn || "").trim()
          : nis,
      noTelepon: noTelepon ? String(noTelepon).trim() : undefined,
      jenisKelamin: jenisKelamin || undefined,
      alamat: alamat ? String(alamat).trim() : undefined,
      status: status || "Aktif",
      foto: foto || undefined,
    };
    if (username) dataBaru.username = String(username).trim().toLowerCase();
    if (emailFinal) dataBaru.email = emailFinal;
    if (nisn) dataBaru.nisn = String(nisn).trim();
    if (nip) dataBaru.nip = String(nip).trim();

    const userBaru = await User.create(dataBaru);

    // Sinkronkan guru -> MataPelajaran.pengajar & Wali Kelas jika dipilih
    if (role === "guru") {
      if (mapelFinal && mapelFinal.length > 0) {
        const kelasExplicit = Array.isArray(kelasMengajar)
          ? kelasMengajar.map((k: unknown) => String(k || "").trim()).filter(Boolean)
          : undefined;

        const penugasanArr = Array.isArray(penugasanMapel)
          ? penugasanMapel
              .filter((p: unknown) => p && typeof p === "object" && "mapel" in p)
              .map((p: { mapel?: unknown; kelas?: unknown; auto?: unknown }) => ({
                mapel: String(p.mapel || "").trim(),
                kelas: Array.isArray(p.kelas)
                  ? p.kelas.map((k) => String(k || "").trim()).filter(Boolean)
                  : [],
                auto: Boolean(p.auto),
              }))
          : undefined;

        await syncGuruToMapelPengajar(userBaru._id, mapelFinal, {
          kelasMengajar: kelasExplicit,
          penugasanMapel: penugasanArr,
          autoAssignMatchingKelas:
            penugasanArr === undefined && kelasExplicit === undefined
              ? autoAssignKelas !== false
              : false,
        });
      }

      if (waliKelasUntuk) {
        const target = String(waliKelasUntuk).trim();
        if (target) {
          await Kelas.findOneAndUpdate(
            target.match(/^[0-9a-fA-F]{24}$/) ? { _id: target } : { namaKelas: target },
            { $set: { waliKelas: userBaru._id } }
          );
        }
      }
    }

    const userTanpaPassword = userBaru.toObject() as unknown as Record<string, unknown>;
    delete userTanpaPassword.password;

    return Response.json(
      {
        success: true,
        data: userTanpaPassword,
        meta: {
          loginIdentifier: dupValue,
          generatedPassword: passwordPlain,
          createdKelas: createdKelasName,
        },
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    console.error(error);
    const message = error instanceof Error ? error.message : "Gagal mendaftarkan user";
    return Response.json({ success: false, message }, { status: 400 });
  }
}
