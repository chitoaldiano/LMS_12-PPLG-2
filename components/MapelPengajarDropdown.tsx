"use client";

import { useMemo, useState } from "react";
import type { KelasItem, MataPelajaranItem } from "@/types/lms";

type GuruRingkas = {
  _id: string;
  nama: string;
  email?: string;
  mataPelajaran?: string[];
};

export default function MapelPengajarDropdown({
  mapel,
  daftarGuru,
  daftarKelas,
  onUpdated,
}: {
  mapel: MataPelajaranItem;
  daftarGuru: GuruRingkas[];
  daftarKelas: KelasItem[];
  onUpdated: () => void;
}) {
  const [guruTerpilih, setGuruTerpilih] = useState("");
  const [kelasTerpilih, setKelasTerpilih] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Gabungkan pengajar resmi di MataPelajaran + guru legacy yang punya mapel ini di User.mataPelajaran
  const daftarPengajarTampil = useMemo(() => {
    const map = new Map<
      string,
      { guruId: string; nama: string; kelas: string[]; dariMaster: boolean }
    >();

    for (const p of mapel.pengajar || []) {
      const gid = typeof p.guru === "object" && p.guru !== null ? p.guru._id : String(p.guru || "");
      const gNama =
        typeof p.guru === "object" && p.guru !== null
          ? p.guru.nama
          : daftarGuru.find((g) => g._id === gid)?.nama || "Guru";
      if (!gid) continue;
      map.set(gid, {
        guruId: gid,
        nama: gNama,
        kelas: Array.isArray(p.kelas) ? p.kelas : [],
        dariMaster: true,
      });
    }

    for (const g of daftarGuru) {
      if ((g.mataPelajaran || []).includes(mapel.nama) && !map.has(g._id)) {
        map.set(g._id, {
          guruId: g._id,
          nama: g.nama,
          kelas: [],
          dariMaster: false,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  }, [mapel.pengajar, mapel.nama, daftarGuru]);

  // Kelas yang cocok dengan jurusan mapel (jika Kejuruan punya jurusan, hanya tampilkan kelas jurusan itu)
  const kelasSesuaiJurusan = useMemo(() => {
    const jurMapel = (mapel.jurusan || "").trim().toUpperCase();
    if (!jurMapel) return daftarKelas;
    return daftarKelas.filter(
      (k) => (k.jurusan || "").trim().toUpperCase() === jurMapel
    );
  }, [daftarKelas, mapel.jurusan]);

  function mulaiAturGuru(guruId: string) {
    setGuruTerpilih(guruId);
    const existing = daftarPengajarTampil.find((p) => p.guruId === guruId);
    setKelasTerpilih(existing ? [...existing.kelas] : []);
    setErrorMsg("");
  }

  function toggleKelas(namaKelas: string) {
    setKelasTerpilih((prev) =>
      prev.includes(namaKelas)
        ? prev.filter((k) => k !== namaKelas)
        : [...prev, namaKelas]
    );
  }

  function pilihSemuaTingkat(tingkat: "X" | "XI" | "XII") {
    const kelasTingkat = kelasSesuaiJurusan
      .filter((k) => k.tingkat === tingkat)
      .map((k) => k.namaKelas);
    setKelasTerpilih((prev) => Array.from(new Set([...prev, ...kelasTingkat])));
  }

  function resetTingkat(tingkat: "X" | "XI" | "XII") {
    const setTingkat = new Set(
      kelasSesuaiJurusan
        .filter((k) => k.tingkat === tingkat)
        .map((k) => k.namaKelas)
    );
    setKelasTerpilih((prev) => prev.filter((k) => !setTingkat.has(k)));
  }

  async function simpanPenugasan(
    nextList: Array<{ guru: string; kelas: string[] }>
  ) {
    setSaving(true);
    setErrorMsg("");
    try {
      const res = await fetch(`/api/mapel/${mapel._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pengajar: nextList }),
      });
      const r = await res.json();
      if (!res.ok || !r.success) {
        setErrorMsg(r.message || "Gagal menyimpan penugasan guru & kelas");
        setSaving(false);
        return false;
      }
      onUpdated();
      setSaving(false);
      return true;
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server");
      setSaving(false);
      return false;
    }
  }

  async function handleSimpanForm() {
    if (!guruTerpilih) {
      setErrorMsg("Pilih nama guru terlebih dahulu.");
      return;
    }
    const base = daftarPengajarTampil.map((p) => ({
      guru: p.guruId,
      kelas: p.kelas,
    }));
    const idx = base.findIndex((p) => p.guru === guruTerpilih);
    if (idx >= 0) {
      base[idx] = { guru: guruTerpilih, kelas: kelasTerpilih };
    } else {
      base.push({ guru: guruTerpilih, kelas: kelasTerpilih });
    }
    const ok = await simpanPenugasan(base);
    if (ok) {
      setGuruTerpilih("");
      setKelasTerpilih([]);
    }
  }

  async function handleHapusGuru(guruId: string) {
    const nextList = daftarPengajarTampil
      .filter((p) => p.guruId !== guruId)
      .map((p) => ({ guru: p.guruId, kelas: p.kelas }));
    await simpanPenugasan(nextList);
    if (guruTerpilih === guruId) {
      setGuruTerpilih("");
      setKelasTerpilih([]);
    }
  }

  return (
    <div className="bg-[#FFF9FC] border-t border-[#F0DDE8] px-5 py-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#96527B]">
            Guru Pengampu &amp; Kelas Mengajar
          </p>
          <p className="text-xs text-[#8A7182] mt-0.5">
            {mapel.jurusan
              ? `Khusus jurusan ${mapel.jurusan} — hanya kelas ${mapel.jurusan} yang dapat dipilih.`
              : "Mata pelajaran Umum — dapat diajarkan di semua kelas X, XI, maupun XII."}
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="px-3.5 py-2 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
          {errorMsg}
        </div>
      )}

      {/* Daftar Guru & Kelas yang sudah terhubung */}
      {daftarPengajarTampil.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E8D5E1] bg-white px-4 py-4 text-xs text-[#8A7182]">
          Belum ada guru yang ditugaskan untuk mata pelajaran <strong>{mapel.nama}</strong>. Pilih guru dan kelasnya di bawah.
        </div>
      ) : (
        <div className="space-y-2">
          {daftarPengajarTampil.map((p) => (
            <div
              key={p.guruId}
              className="rounded-xl border border-[#F0DDE8] bg-white px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#FCEAF2] text-[#702653] text-xs font-bold shrink-0">
                    {p.nama.charAt(0).toUpperCase()}
                  </span>
                  <span className="font-bold text-sm text-[#5B1F4B]">{p.nama}</span>
                  <span className="text-[11px] text-[#8A7182]">
                    &middot;{" "}
                    {p.kelas.length > 0
                      ? `Mengajar di ${p.kelas.length} kelas`
                      : "Kelas mengajar belum dipilih"}
                  </span>
                </div>
                {p.kelas.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pl-8">
                    {p.kelas.map((kls) => (
                      <span
                        key={kls}
                        className="px-2.5 py-0.5 rounded-full bg-[#FCEAF3] text-[#70295F] border border-[#F2D9E6] text-[11px] font-semibold"
                      >
                        {kls}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                <button
                  type="button"
                  onClick={() => mulaiAturGuru(p.guruId)}
                  className="px-3 py-1.5 rounded-lg border border-[#E8D5E1] text-xs font-semibold text-[#5B1F4B] hover:bg-[#FFF0F6] transition"
                >
                  Atur Kelas
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleHapusGuru(p.guruId)}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 transition disabled:opacity-50"
                >
                  Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Form Pilih Guru (Dropdown) + Pilih Kelas Mengajar */}
      <div className="rounded-xl border border-[#E8D5E1] bg-white p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3 items-end">
          <div>
            <label className="block text-xs font-semibold text-[#5B1F4B] mb-1.5">
              Pilih Guru untuk {mapel.nama}
            </label>
            <select
              value={guruTerpilih}
              onChange={(e) => {
                const gid = e.target.value;
                if (!gid) {
                  setGuruTerpilih("");
                  setKelasTerpilih([]);
                } else {
                  mulaiAturGuru(gid);
                }
              }}
              className="w-full px-3.5 py-2 rounded-xl border border-[#E8D5E1] bg-white text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383]"
            >
              <option value="">
                {daftarGuru.length === 0 ? "Belum ada data guru" : "-- Pilih Guru --"}
              </option>
              {daftarGuru.map((g) => (
                <option key={g._id} value={g._id}>
                  {g.nama}
                </option>
              ))}
            </select>
          </div>

          {guruTerpilih && (
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setGuruTerpilih("");
                  setKelasTerpilih([]);
                }}
                className="px-3 py-2 rounded-xl border border-[#E8D5E1] text-xs font-semibold text-[#8A7182] hover:bg-[#FFF4F8]"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSimpanForm}
                className="px-4 py-2 rounded-xl bg-[#5B1F4B] text-white text-xs font-semibold hover:bg-[#D95A91] hover:text-[#5B1F4B] transition disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan Pengajar & Kelas"}
              </button>
            </div>
          )}
        </div>

        {guruTerpilih && (
          <div className="pt-2 border-t border-[#F3E4EB] space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-semibold text-[#5B1F4B]">
                Pilih Kelas Mengajar ({kelasTerpilih.length} dipilih):
              </span>
              {kelasTerpilih.length > 0 && (
                <button
                  type="button"
                  onClick={() => setKelasTerpilih([])}
                  className="text-[11px] font-semibold text-[#8A7182] hover:underline"
                >
                  Kosongkan pilihan
                </button>
              )}
            </div>

            {kelasSesuaiJurusan.length === 0 ? (
              <p className="text-xs text-[#8A7182]">
                {mapel.jurusan
                  ? `Belum ada kelas untuk jurusan ${mapel.jurusan}. Tambahkan kelas dulu di menu Kelas & Siswa.`
                  : "Belum ada kelas terdaftar."}
              </p>
            ) : (
              (["X", "XI", "XII"] as const).map((tingkat) => {
                const klsTingkat = kelasSesuaiJurusan.filter((k) => k.tingkat === tingkat);
                if (klsTingkat.length === 0) return null;
                return (
                  <div key={tingkat} className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="font-bold text-[#81506F]">
                        Kelas {tingkat === "X" ? "10 (X)" : tingkat === "XI" ? "11 (XI)" : "12 (XII)"}
                      </span>
                      <button
                        type="button"
                        onClick={() => pilihSemuaTingkat(tingkat)}
                        className="text-[#A33F76] font-semibold hover:underline"
                      >
                        Pilih Semua
                      </button>
                      <button
                        type="button"
                        onClick={() => resetTingkat(tingkat)}
                        className="text-[#B99EAF] font-semibold hover:underline"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {klsTingkat.map((k) => {
                        const aktif = kelasTerpilih.includes(k.namaKelas);
                        return (
                          <button
                            key={k._id}
                            type="button"
                            onClick={() => toggleKelas(k.namaKelas)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition ${
                              aktif
                                ? "bg-[#702653] text-white border-[#702653]"
                                : "bg-white text-[#572044] border-[#E9C9D9] hover:border-[#B64D83]"
                            }`}
                          >
                            {k.namaKelas}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}
