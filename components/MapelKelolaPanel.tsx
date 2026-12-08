"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { MataPelajaranItem } from "@/types/lms";

const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] transition";
const btnPrimary =
  "px-4 py-2 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-xs sm:text-sm font-semibold hover:from-[#5E2250] hover:to-[#7E326D] transition shadow-sm disabled:opacity-50 cursor-pointer";
const btnGhost =
  "px-3 py-1.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition cursor-pointer";

export default function MapelKelolaPanel() {
  const [list, setList] = useState<MataPelajaranItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({
    nama: "",
    kode: "",
    kelompok: "Umum" as "Umum" | "Kejuruan",
    jurusan: "",
    kkm: 75,
  });
  const [saving, setSaving] = useState(false);
  const [pesan, setPesan] = useState("");

  async function muat() {
    setLoading(true);
    try {
      const res = await fetch("/api/mapel");
      const r = await res.json();
      setList(r.success && Array.isArray(r.data) ? r.data : []);
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    muat();
  }, []);

  function bukaTambah() {
    setEditId(null);
    setForm({ nama: "", kode: "", kelompok: "Umum", jurusan: "", kkm: 75 });
    setPesan("");
    setShowForm(true);
  }

  function bukaEdit(m: MataPelajaranItem) {
    setEditId(m._id);
    setForm({
      nama: m.nama,
      kode: m.kode || "",
      kelompok: m.kelompok === "Kejuruan" ? "Kejuruan" : "Umum",
      jurusan: m.jurusan || "",
      kkm: typeof m.kkm === "number" ? m.kkm : 75,
    });
    setPesan("");
    setShowForm(true);
  }

  async function simpan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPesan("");
    setSaving(true);
    try {
      const res = await fetch(editId ? `/api/mapel/${editId}` : "/api/mapel", {
        method: editId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const r = await res.json();
      if (!r.success) {
        setPesan(r.message || "Gagal menyimpan mata pelajaran");
        setSaving(false);
        return;
      }
      setShowForm(false);
      setEditId(null);
      muat();
    } catch {
      setPesan("Tidak bisa terhubung ke server");
    } finally {
      setSaving(false);
    }
  }

  async function hapus(id: string, nama: string) {
    if (!window.confirm(`Yakin mau hapus mata pelajaran "${nama}"?`)) return;
    const res = await fetch(`/api/mapel/${id}`, { method: "DELETE" });
    const r = await res.json();
    if (r.success) muat();
  }

  return (
    <div className="bg-white rounded-2xl border border-[#F0DCE8] shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-[#F0DCE8] flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="font-extrabold text-[#59234F] text-base">Kelola Mata Pelajaran</h2>
          <p className="text-xs text-[#81506F] mt-0.5">
            Tambah atau perbarui daftar mata pelajaran, kelompok, jurusan, dan standar KKM.
          </p>
        </div>
        <button
          type="button"
          onClick={() => (showForm ? setShowForm(false) : bukaTambah())}
          className={btnPrimary}
        >
          {showForm ? "Tutup Form" : "+ Tambah Mata Pelajaran"}
        </button>
      </div>

      {showForm && (
        <form onSubmit={simpan} className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">
                Nama Mata Pelajaran
              </label>
              <input
                required
                disabled={Boolean(editId)}
                value={form.nama}
                onChange={(e) => setForm({ ...form, nama: e.target.value })}
                placeholder="Contoh: Pemrograman Web"
                className={inputCls + (editId ? " opacity-60" : "")}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">Kode Mapel</label>
              <input
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                placeholder="Contoh: PW-XI"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">Kelompok</label>
              <select
                value={form.kelompok}
                onChange={(e) => setForm({ ...form, kelompok: e.target.value as "Umum" | "Kejuruan" })}
                className={inputCls}
              >
                <option value="Umum">Umum</option>
                <option value="Kejuruan">Kejuruan</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">
                Jurusan (opsional)
              </label>
              <input
                value={form.jurusan}
                onChange={(e) => setForm({ ...form, jurusan: e.target.value })}
                placeholder="Kosongkan jika semua jurusan"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">KKM (0-100)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.kkm}
                onChange={(e) => setForm({ ...form, kkm: Number(e.target.value) })}
                className={inputCls}
              />
            </div>
          </div>
          {pesan && <p className="text-xs font-semibold text-red-600">{pesan}</p>}
          <button type="submit" disabled={saving} className={btnPrimary}>
            {saving ? "Menyimpan..." : editId ? "Simpan Perubahan" : "Simpan Mata Pelajaran"}
          </button>
        </form>
      )}

      {loading ? (
        <p className="px-6 py-8 text-sm text-[#B596AA] text-center">Memuat...</p>
      ) : list.length === 0 ? (
        <p className="px-6 py-8 text-sm text-[#B596AA] text-center">
          Belum ada mata pelajaran terdaftar.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead>
              <tr className="text-left text-[#B596AA] border-b border-[#F0DCE8]">
                <th className="px-6 py-3 font-medium">Kode</th>
                <th className="px-6 py-3 font-medium">Mata Pelajaran</th>
                <th className="px-6 py-3 font-medium">Kelompok</th>
                <th className="px-6 py-3 font-medium">Jurusan</th>
                <th className="px-6 py-3 font-medium">KKM</th>
                <th className="px-6 py-3 font-medium text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {list.map((m) => (
                <tr key={m._id} className="border-b border-[#F9EAF2] last:border-0 hover:bg-[#FFF7FB]">
                  <td className="px-6 py-3.5 text-[#81506F]">{m.kode || "-"}</td>
                  <td className="px-6 py-3.5 font-bold text-[#59234F]">{m.nama}</td>
                  <td className="px-6 py-3.5 text-[#81506F]">{m.kelompok}</td>
                  <td className="px-6 py-3.5 text-[#81506F]">{m.jurusan || "Semua"}</td>
                  <td className="px-6 py-3.5 font-bold text-[#59234F]">
                    {typeof m.kkm === "number" ? m.kkm : 75}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <button type="button" onClick={() => bukaEdit(m)} className={btnGhost}>
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => hapus(m._id, m.nama)}
                        className="px-3 py-1.5 rounded-xl text-red-600 text-xs font-semibold hover:bg-red-50 transition cursor-pointer"
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
