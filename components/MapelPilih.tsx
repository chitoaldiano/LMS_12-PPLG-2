"use client";

import { useMemo, useState } from "react";
import type { MataPelajaranItem } from "@/types/lms";

// Pemilih mata pelajaran (bisa pilih lebih dari satu) dari daftar resmi yang dibuat Admin/Kurikulum.
// Nilainya tetap berupa teks dipisah koma ("Matematika, Pemrograman Web"), jadi kode form yang lama tetap kompatibel.
// Tidak menggunakan input manual: guru hanya boleh memilih dari daftar mata pelajaran resmi.

export default function MapelPilih({
  value,
  onChange,
  daftar,
  items,
}: {
  value: string;
  onChange: (v: string) => void;
  daftar: string[];
  items?: MataPelajaranItem[];
}) {
  const [filterJurusan, setFilterJurusan] = useState<string>("semua");

  const terpilih = value
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const metaByNama = useMemo(() => {
    const map = new Map<string, MataPelajaranItem>();
    for (const item of items || []) {
      map.set(item.nama, item);
    }
    return map;
  }, [items]);

  const daftarJurusan = useMemo(() => {
    if (!items || items.length === 0) return [];
    const set = new Set<string>();
    for (const item of items) {
      if (item.jurusan) set.add(item.jurusan);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [items]);

  const semuaNama = useMemo(() => {
    const base = items && items.length > 0 ? items.map((m) => m.nama) : daftar;
    const tambahan = terpilih.filter((m) => !base.includes(m));
    return [...base, ...tambahan];
  }, [items, daftar, terpilih]);

  const namaTampil = useMemo(() => {
    if (!items || items.length === 0 || filterJurusan === "semua") {
      return semuaNama;
    }
    return semuaNama.filter((nama) => {
      const meta = metaByNama.get(nama);
      if (!meta) return true;
      if (filterJurusan === "Umum") return !meta.jurusan;
      return meta.jurusan === filterJurusan;
    });
  }, [items, filterJurusan, semuaNama, metaByNama]);

  if (semuaNama.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#E8D5E1] bg-[#FFF9FC] px-3.5 py-3 text-xs text-[#81506F]">
        Belum ada mata pelajaran terdaftar. Pilih dan tambahkan dulu di menu{" "}
        <strong>Mata Pelajaran</strong>.
      </div>
    );
  }

  function toggle(nama: string) {
    const baru = terpilih.includes(nama)
      ? terpilih.filter((m) => m !== nama)
      : [...terpilih, nama];
    onChange(baru.join(", "));
  }

  return (
    <div className="space-y-2.5">
      {daftarJurusan.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pb-1">
          {[
            { key: "semua", label: "Semua" },
            { key: "Umum", label: "Umum" },
            ...daftarJurusan.map((j) => ({ key: j, label: j })),
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilterJurusan(tab.key)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border transition ${
                filterJurusan === tab.key
                  ? "bg-[#5B1F4B] text-white border-[#5B1F4B]"
                  : "bg-[#FFF9FC] text-[#81506F] border-[#E8D5E1] hover:border-[#D94383]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {namaTampil.map((nama) => {
          const aktif = terpilih.includes(nama);
          const meta = metaByNama.get(nama);
          return (
            <button
              type="button"
              key={nama}
              onClick={() => toggle(nama)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                aktif
                  ? "bg-[#70295F] text-white border-[#70295F] shadow-sm"
                  : "bg-white text-[#81506F] border-[#E8D5E1] hover:border-[#D94383] hover:text-[#70295F]"
              }`}
            >
              <span>{nama}</span>
              {meta && (
                <span
                  className={`ml-1.5 text-[10px] ${
                    aktif ? "text-white/80" : "text-[#B596AA]"
                  }`}
                >
                  &middot; {meta.jurusan || "Umum"}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <p className="text-[11px] text-[#B596AA]">
        Klik untuk memilih mata pelajaran (sesuai jurusan masing-masing), bisa lebih dari satu.
      </p>
    </div>
  );
}
