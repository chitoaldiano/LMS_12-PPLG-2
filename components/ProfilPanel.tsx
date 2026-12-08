"use client";

import { useState, type FormEvent } from "react";
import { Box } from "./DashboardShell";

const inputCls =
  "w-full mt-1 px-3 py-2 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] transition";

export function UbahPasswordForm() {
  const [passwordLama, setPasswordLama] = useState("");
  const [passwordBaru, setPasswordBaru] = useState("");
  const [konfirmasi, setKonfirmasi] = useState("");
  const [saving, setSaving] = useState(false);
  const [pesan, setPesan] = useState<{ tipe: "sukses" | "error"; teks: string } | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPesan(null);

    if (passwordBaru.length < 6) {
      setPesan({ tipe: "error", teks: "Password baru minimal 6 karakter." });
      return;
    }
    if (passwordBaru !== konfirmasi) {
      setPesan({ tipe: "error", teks: "Konfirmasi password baru tidak cocok." });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/users/password", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passwordLama, passwordBaru }),
      });
      const r = await res.json();
      if (r.success) {
        setPasswordLama("");
        setPasswordBaru("");
        setKonfirmasi("");
        setPesan({ tipe: "sukses", teks: "Password berhasil diperbarui." });
      } else {
        setPesan({ tipe: "error", teks: r.message || "Gagal memperbarui password." });
      }
    } catch {
      setPesan({ tipe: "error", teks: "Tidak dapat terhubung ke server." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mt-8 pt-6 border-t border-[#F0DCE8]">
      <h3 className="text-sm font-extrabold text-[#59234F] mb-1">Keamanan &amp; Ubah Password</h3>
      <p className="text-xs text-[#81506F] mb-4">
        Perbarui password akun Anda secara berkala (minimal 6 karakter).
      </p>
      <form onSubmit={handleSubmit} className="space-y-3.5 max-w-md">
        <div>
          <label className="text-xs font-semibold text-[#81506F]">Password Lama</label>
          <input
            type="password"
            required
            value={passwordLama}
            onChange={(e) => setPasswordLama(e.target.value)}
            placeholder="Masukkan password saat ini"
            className={inputCls}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#81506F]">Password Baru</label>
          <input
            type="password"
            required
            minLength={6}
            value={passwordBaru}
            onChange={(e) => setPasswordBaru(e.target.value)}
            placeholder="Minimal 6 karakter"
            className={inputCls}
          />
        </div>
        <div>
          <label className="text-xs font-semibold text-[#81506F]">Konfirmasi Password Baru</label>
          <input
            type="password"
            required
            minLength={6}
            value={konfirmasi}
            onChange={(e) => setKonfirmasi(e.target.value)}
            placeholder="Ulangi password baru"
            className={inputCls}
          />
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-50 cursor-pointer"
        >
          {saving ? "Memperbarui..." : "Ubah Password"}
        </button>
        {pesan && (
          <p
            className={`text-xs font-semibold ${
              pesan.tipe === "sukses" ? "text-emerald-600" : "text-red-600"
            }`}
          >
            {pesan.teks}
          </p>
        )}
      </form>
    </div>
  );
}

// info = data yang cuma bisa diubah Admin, contoh: [["Nama", "Budi"], ["NIP", "1234"]]
export default function ProfilPanel({
  user,
  onUpdate,
  info,
}: {
  user: any;
  onUpdate: (u: any) => void;
  info: [string, string][];
}) {
  const [form, setForm] = useState({
    noTelepon: user.noTelepon || "",
    alamat: user.alamat || "",
    foto: user.foto || "",
  });
  const [saving, setSaving] = useState(false);
  const [pesan, setPesan] = useState("");

  function pilihFoto(e: any) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return setPesan("File harus berupa gambar");
    if (file.size > 2 * 1024 * 1024) return setPesan("Ukuran foto maksimal 2MB");
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({ ...f, foto: String(reader.result) }));
      setPesan("");
    };
    reader.readAsDataURL(file);
  }

  async function simpan() {
    setSaving(true);
    setPesan("");
    try {
      const r = await fetch(`/api/users/${user._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      }).then((x) => x.json());

      if (r.success) {
        const userBaru = { ...user, ...form };
        localStorage.setItem("lms_user", JSON.stringify(userBaru));
        onUpdate(userBaru);
        setPesan("Profil berhasil disimpan");
      } else {
        setPesan(r.message || "Gagal menyimpan profil");
      }
    } catch {
      setPesan("Tidak bisa terhubung ke server");
    }
    setSaving(false);
  }

  return (
    <Box title="Profil Saya">
      <div className="px-6 py-6">
        <div className="flex items-center gap-4 mb-6">
          <div className="w-20 h-20 rounded-full bg-[#70295F] text-white text-2xl font-bold flex items-center justify-center overflow-hidden shrink-0 shadow-md">
            {form.foto ? <img src={form.foto} alt="" className="w-full h-full object-cover" /> : user.nama?.[0]?.toUpperCase()}
          </div>
          <div>
            <label className="inline-block px-3.5 py-1.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#70295F] cursor-pointer hover:bg-[#FFF0F6] transition shadow-sm">
              Ganti Foto
              <input type="file" accept="image/*" onChange={pilihFoto} className="hidden" />
            </label>
            <p className="text-[11px] text-[#B596AA] mt-1">JPG/PNG, maks 2MB</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
          {info.map(([label, nilai]) => (
            <div key={label} className="p-3.5 rounded-xl bg-[#FFF9FC] border border-[#F0DCE8]">
              <label className="text-xs font-semibold text-[#81506F]">{label}</label>
              <p className="text-sm text-[#59234F] font-bold mt-1">{nilai}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-[#B596AA] mb-4">
          Data di atas cuma bisa diubah oleh Admin. Kamu bisa ubah data di bawah ini sendiri:
        </p>

        <div className="space-y-4 max-w-md">
          <div>
            <label className="text-xs font-semibold text-[#81506F]">No. Telepon</label>
            <input value={form.noTelepon} onChange={(e) => setForm({ ...form, noTelepon: e.target.value })} className={inputCls} />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#81506F]">Alamat</label>
            <textarea rows={3} value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} className={inputCls} />
          </div>
          <button
            onClick={simpan}
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-sm font-semibold shadow-sm hover:from-[#5E2250] hover:to-[#7E326D] transition disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Menyimpan..." : "Simpan Perubahan"}
          </button>
          {pesan && <p className="text-xs font-semibold text-[#81506F]">{pesan}</p>}
        </div>

        <UbahPasswordForm />
      </div>
    </Box>
  );
}
