"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import MapelPilihTambahModal from "@/components/MapelPilihTambahModal";
import MapelPengajarDropdown from "@/components/MapelPengajarDropdown";
import { JURUSAN_SEKOLAH } from "@/lib/mapelCatalog";
import type { KelasItem, MataPelajaranItem, UserItem } from "@/types/lms";

const inputCls =
  "w-full px-3.5 py-2.5 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] transition";
const btnPrimary =
  "px-4 py-2 rounded-xl bg-gradient-to-r from-[#70295F] to-[#913B7E] text-white text-xs sm:text-sm font-semibold hover:from-[#5E2250] hover:to-[#7E326D] transition shadow-sm disabled:opacity-50 cursor-pointer";
const btnGhost =
  "px-3 py-1.5 rounded-xl border border-[#F0DCE8] text-xs font-semibold text-[#59234F] hover:bg-[#FFF0F6] transition cursor-pointer";

export default function MapelKelolaPanel() {
  const [list, setList] = useState<MataPelajaranItem[]>([]);
  const [daftarGuru, setDaftarGuru] = useState<UserItem[]>([]);
  const [daftarKelas, setDaftarKelas] = useState<KelasItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPilihModal, setShowPilihModal] = useState(false);
  const [filterJurusan, setFilterJurusan] = useState("semua");
  const [expandedMapelId, setExpandedMapelId] = useState<string | null>(null);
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
      const [resMapel, resGuru, resKelas] = await Promise.all([
        fetch("/api/mapel"),
        fetch("/api/users?role=guru"),
        fetch("/api/kelas"),
      ]);
      const [rMapel, rGuru, rKelas] = await Promise.all([
        resMapel.json(),
        resGuru.json(),
        resKelas.json(),
      ]);
      setList(rMapel.success && Array.isArray(rMapel.data) ? rMapel.data : []);
      setDaftarGuru(rGuru.success && Array.isArray(rGuru.data) ? rGuru.data : []);
      setDaftarKelas(rKelas.success && Array.isArray(rKelas.data) ? rKelas.data : []);
    } catch {
      setList([]);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    muat();
  }, []);

  const daftarJurusan = useMemo(
    () =>
      Array.from(
        new Set([...JURUSAN_SEKOLAH, ...list.map((m) => m.jurusan || "").filter(Boolean)])
      ),
    [list]
  );

  const listTampil = useMemo(() => {
    if (filterJurusan === "semua") return list;
    if (filterJurusan === "Umum") return list.filter((m) => !m.jurusan);
    return list.filter(
      (m) => (m.jurusan || "").toUpperCase() === filterJurusan.toUpperCase()
    );
  }, [list, filterJurusan]);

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
  }

  async function simpan(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editId) return;
    setPesan("");
    setSaving(true);
    try {
      const res = await fetch(`/api/mapel/${editId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const r = await res.json();
      if (!r.success) {
        setPesan(r.message || "Gagal menyimpan mata pelajaran");
        setSaving(false);
        return;
      }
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
          <h2 className="font-extrabold text-[#59234F] text-base">
            Kelola Mata Pelajaran ({list.length})
          </h2>
          <p className="text-xs text-[#81506F] mt-0.5">
            Pilih mata pelajaran umum maupun kejuruan sesuai jurusan, lalu klik untuk mengatur guru pengampu dan kelas mengajarnya.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowPilihModal(true)}
          className={btnPrimary}
        >
          + Pilih Mata Pelajaran
        </button>
      </div>

      {!loading && list.length > 0 && (
        <div className="px-6 py-3 border-b border-[#F0DCE8] bg-[#FFF9FC] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "semua", label: "Semua" },
              { key: "Umum", label: "Umum" },
              ...daftarJurusan.map((j) => ({ key: j, label: j })),
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterJurusan(tab.key)}
                className={`px-3 py-1 rounded-full text-xs font-semibold border transition ${
                  filterJurusan === tab.key
                    ? "bg-[#70295F] text-white border-[#70295F]"
                    : "bg-white text-[#81506F] border-[#E8D5E1] hover:border-[#D94383] hover:text-[#59234F]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {listTampil.length > 0 && (
            <select
              value={expandedMapelId && listTampil.some((m) => m._id === expandedMapelId) ? expandedMapelId : ""}
              onChange={(e) => setExpandedMapelId(e.target.value || null)}
              aria-label="Pilih mata pelajaran untuk lihat guru dan kelas"
              className="px-3 py-1.5 rounded-xl border border-[#E8D5E1] bg-white text-xs font-medium text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383] max-w-xs"
            >
              <option value="">-- Pilih Mata Pelajaran (Dropdown) --</option>
              {listTampil.map((m) => (
                <option key={m._id} value={m._id}>
                  {m.nama} ({m.jurusan || "Umum"})
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {editId && (
        <form onSubmit={simpan} className="px-6 py-5 border-b border-[#F0DCE8] bg-[#FFF9FC] space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-bold text-[#59234F]">Edit KKM &amp; Kode Mata Pelajaran</p>
            <button
              type="button"
              onClick={() => setEditId(null)}
              className="text-xs font-semibold text-[#81506F] hover:text-[#59234F]"
            >
              Tutup
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">
                Nama Mata Pelajaran
              </label>
              <input
                disabled
                value={form.nama}
                className={inputCls + " opacity-60"}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">Jurusan</label>
              <input
                disabled
                value={form.jurusan || "Semua (Umum)"}
                className={inputCls + " opacity-60"}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#81506F] mb-1.5">Kode Mapel</label>
              <input
                value={form.kode}
                onChange={(e) => setForm({ ...form, kode: e.target.value })}
                placeholder="Contoh: PW"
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
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className={btnPrimary}>
              {saving ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
            <button type="button" onClick={() => setEditId(null)} className={btnGhost}>
              Batal
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <p className="px-6 py-8 text-sm text-[#B596AA] text-center">Memuat...</p>
      ) : listTampil.length === 0 ? (
        <p className="px-6 py-8 text-sm text-[#B596AA] text-center">
          {filterJurusan !== "semua"
            ? `Belum ada mata pelajaran untuk filter ${filterJurusan}.`
            : 'Belum ada mata pelajaran terdaftar. Klik "+ Pilih Mata Pelajaran" untuk mulai.'}
        </p>
      ) : (
        <div className="divide-y divide-[#F0DCE8]">
          {listTampil.map((m) => {
            const isOpen = expandedMapelId === m._id;
            const pengampuUser = daftarGuru.filter((g) => (g.mataPelajaran || []).includes(m.nama));
            const pengajarMaster = m.pengajar || [];
            const ringkasanPengajar =
              pengajarMaster.length > 0
                ? pengajarMaster
                    .map((p) => {
                      const gNama =
                        typeof p.guru === "object" && p.guru !== null
                          ? p.guru.nama
                          : daftarGuru.find((g) => g._id === String(p.guru))?.nama || "Guru";
                      const jmlKls = Array.isArray(p.kelas) ? p.kelas.length : 0;
                      return jmlKls > 0 ? `${gNama} (${jmlKls} kelas)` : gNama;
                    })
                    .join(", ")
                : pengampuUser.length > 0
                ? pengampuUser.map((g) => g.nama).join(", ")
                : "Belum ada guru & kelas";

            return (
              <div key={m._id}>
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => setExpandedMapelId(isOpen ? null : m._id)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setExpandedMapelId(isOpen ? null : m._id);
                    }
                  }}
                  className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 cursor-pointer transition ${
                    isOpen ? "bg-[#FFF6FA]" : "hover:bg-[#FFF7FB]"
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <svg
                        viewBox="0 0 24 24"
                        className={`w-4 h-4 text-[#70295F] shrink-0 transition-transform ${
                          isOpen ? "rotate-180" : ""
                        }`}
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2.2"
                      >
                        <path d="m6 9 6 6 6-6" />
                      </svg>
                      <span className="font-bold text-sm text-[#59234F]">{m.nama}</span>
                      {m.kode && (
                        <span className="px-2 py-0.5 rounded-md bg-[#FCEAF3] text-[#70295F] text-[11px] font-bold">
                          {m.kode}
                        </span>
                      )}
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                          m.kelompok === "Kejuruan"
                            ? "bg-[#FCEAF2] text-[#A83E75]"
                            : "bg-[#FBF7FA] text-[#81506F] border border-[#F0DDE8]"
                        }`}
                      >
                        {m.jurusan ? `${m.kelompok} · ${m.jurusan}` : "Umum (Semua Jurusan)"}
                      </span>
                      <span className="text-xs font-bold text-[#59234F]">
                        KKM {typeof m.kkm === "number" ? m.kkm : 75}
                      </span>
                    </div>
                    <p className="text-xs text-[#81506F] pl-6">
                      Guru &amp; Kelas: <strong className="text-[#59234F]">{ringkasanPengajar}</strong>
                    </p>
                  </div>

                  <div
                    className="flex items-center gap-2 shrink-0 pl-6 lg:pl-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedMapelId(isOpen ? null : m._id)}
                      className={btnGhost}
                    >
                      {isOpen ? "Tutup" : "Atur Guru & Kelas"}
                    </button>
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
                </div>

                {isOpen && (
                  <MapelPengajarDropdown
                    mapel={m}
                    daftarGuru={daftarGuru}
                    daftarKelas={daftarKelas}
                    onUpdated={muat}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}

      {showPilihModal && (
        <MapelPilihTambahModal
          existingMapel={list}
          onClose={() => setShowPilihModal(false)}
          onSuccess={() => {
            setShowPilihModal(false);
            muat();
          }}
        />
      )}
    </div>
  );
}
