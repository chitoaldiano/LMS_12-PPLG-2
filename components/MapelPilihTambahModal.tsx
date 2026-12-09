"use client";

import { useMemo, useState } from "react";
import {
  JURUSAN_SEKOLAH,
  KATALOG_MAPEL_KEJURUAN,
  KATALOG_MAPEL_UMUM,
  type KatalogMapelItem,
} from "@/lib/mapelCatalog";
import type { MataPelajaranItem } from "@/types/lms";

export default function MapelPilihTambahModal({
  existingMapel,
  onClose,
  onSuccess,
}: {
  existingMapel: MataPelajaranItem[];
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [filterTab, setFilterTab] = useState<string>("semua");
  const [cari, setCari] = useState("");
  const [kkmDefault, setKkmDefault] = useState<number>(75);
  const [selectedMap, setSelectedMap] = useState<Record<string, KatalogMapelItem>>({});
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const existingLower = useMemo(
    () => new Set(existingMapel.map((m) => m.nama.trim().toLowerCase())),
    [existingMapel]
  );

  const selectedList = useMemo(() => Object.values(selectedMap), [selectedMap]);

  const groups = useMemo(() => {
    const q = cari.trim().toLowerCase();
    const matchSearch = (item: KatalogMapelItem) =>
      !q ||
      item.nama.toLowerCase().includes(q) ||
      item.kode.toLowerCase().includes(q) ||
      item.jurusan.toLowerCase().includes(q);

    const out: Array<{
      key: string;
      title: string;
      subtitle: string;
      items: KatalogMapelItem[];
    }> = [];

    if (filterTab === "semua" || filterTab === "Umum") {
      const items = KATALOG_MAPEL_UMUM.filter(matchSearch);
      if (items.length > 0) {
        out.push({
          key: "Umum",
          title: "Mata Pelajaran Umum",
          subtitle: "Berlaku untuk semua jurusan",
          items,
        });
      }
    }

    for (const jurusan of JURUSAN_SEKOLAH) {
      if (filterTab !== "semua" && filterTab !== jurusan) continue;
      const items = KATALOG_MAPEL_KEJURUAN[jurusan].filter(matchSearch);
      if (items.length > 0) {
        out.push({
          key: jurusan,
          title: `Kejuruan ${jurusan}`,
          subtitle: `Khusus jurusan ${jurusan}`,
          items,
        });
      }
    }

    return out;
  }, [filterTab, cari]);

  function toggleItem(item: KatalogMapelItem) {
    const key = item.nama.toLowerCase();
    if (existingLower.has(key)) return;
    setSelectedMap((prev) => {
      const next = { ...prev };
      if (next[key]) {
        delete next[key];
      } else {
        next[key] = item;
      }
      return next;
    });
  }

  function pilihSemuaGrup(items: KatalogMapelItem[]) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const item of items) {
        const key = item.nama.toLowerCase();
        if (!existingLower.has(key)) {
          next[key] = item;
        }
      }
      return next;
    });
  }

  function kosongkanGrup(items: KatalogMapelItem[]) {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const item of items) {
        delete next[item.nama.toLowerCase()];
      }
      return next;
    });
  }

  function pilihSemuaTampil() {
    setSelectedMap((prev) => {
      const next = { ...prev };
      for (const g of groups) {
        for (const item of g.items) {
          const key = item.nama.toLowerCase();
          if (!existingLower.has(key)) {
            next[key] = item;
          }
        }
      }
      return next;
    });
  }

  async function handleSimpan() {
    setErrorMsg("");
    if (selectedList.length === 0) {
      setErrorMsg("Pilih minimal 1 mata pelajaran terlebih dahulu.");
      return;
    }

    const kkmVal = Number.isFinite(kkmDefault)
      ? Math.min(100, Math.max(0, kkmDefault))
      : 75;

    setSaving(true);
    try {
      const items = selectedList.map((m) => ({
        nama: m.nama,
        kode: m.kode,
        kelompok: m.kelompok,
        jurusan: m.jurusan,
        kkm: kkmVal,
      }));

      const res = await fetch("/api/mapel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        setErrorMsg(result.message || "Gagal menyimpan mata pelajaran");
        setSaving(false);
        return;
      }

      onSuccess();
    } catch {
      setErrorMsg("Tidak bisa terhubung ke server");
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-[#32112B]/45 flex items-center justify-center px-3 sm:px-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-[#F0DDE8]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#F0DDE8] flex items-center justify-between gap-3 shrink-0 bg-[#FFF9FC]">
          <div>
            <h3 className="font-bold text-[#5B1F4B] text-lg">
              Pilih Mata Pelajaran
            </h3>
            <p className="text-xs text-[#8A7182] mt-0.5">
              Pilih mata pelajaran umum dan kejuruan sesuai jurusan masing-masing tanpa input manual.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-[#B99EAF] hover:text-[#8A7182] text-2xl leading-none px-1"
            aria-label="Tutup"
          >
            &times;
          </button>
        </div>

        {/* Filter Bar */}
        <div className="px-6 py-3.5 border-b border-[#F0DDE8] space-y-3 shrink-0 bg-white">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "semua", label: "Semua" },
              { key: "Umum", label: "Umum" },
              ...JURUSAN_SEKOLAH.map((j) => ({ key: j, label: j })),
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                  filterTab === tab.key
                    ? "bg-[#702653] text-white border-[#702653]"
                    : "bg-white text-[#81506F] border-[#E8D5E1] hover:border-[#D94383] hover:text-[#5B1F4B]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex-1 min-w-[200px]">
              <input
                type="text"
                value={cari}
                onChange={(e) => setCari(e.target.value)}
                placeholder="Cari mata pelajaran atau kode..."
                className="w-full px-3.5 py-2 rounded-xl border border-[#E8D5E1] text-xs sm:text-sm text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383]"
              />
            </div>

            <div className="flex items-center gap-2">
              <label className="text-xs font-semibold text-[#81506F] whitespace-nowrap">
                KKM Default:
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={kkmDefault}
                onChange={(e) =>
                  setKkmDefault(
                    e.target.value === ""
                      ? 75
                      : Math.min(100, Math.max(0, Number(e.target.value)))
                  )
                }
                className="w-20 px-3 py-2 rounded-xl border border-[#E8D5E1] text-xs font-semibold text-[#59234F] focus:outline-none focus:ring-2 focus:ring-[#D94383]"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={pilihSemuaTampil}
                className="px-3 py-2 rounded-xl border border-[#E8D5E1] text-xs font-semibold text-[#5B1F4B] hover:bg-[#FFF0F6] transition"
              >
                Pilih Semua Tampil
              </button>
              <button
                type="button"
                onClick={() => setSelectedMap({})}
                disabled={selectedList.length === 0}
                className="px-3 py-2 rounded-xl border border-[#E8D5E1] text-xs font-semibold text-[#8A7182] hover:bg-[#FFF4F8] transition disabled:opacity-50"
              >
                Kosongkan
              </button>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-semibold">
              {errorMsg}
            </div>
          )}

          {groups.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#8A7182]">
              Tidak ada mata pelajaran yang cocok dengan pencarian.
            </p>
          ) : (
            groups.map((grup) => {
              const terpilihDiGrup = grup.items.filter((i) =>
                Boolean(selectedMap[i.nama.toLowerCase()])
              ).length;

              return (
                <div
                  key={grup.key}
                  className="rounded-2xl border border-[#F0DDE8] bg-[#FFF9FC] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#F3E4EB]">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-1 rounded-lg bg-[#FCEAF2] text-[#702653] text-xs font-bold">
                        {grup.title}
                      </span>
                      <span className="text-xs text-[#8A7182]">{grup.subtitle}</span>
                      {terpilihDiGrup > 0 && (
                        <span className="text-xs font-semibold text-[#A33F76]">
                          &middot; {terpilihDiGrup} dipilih
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 text-xs font-semibold">
                      <button
                        type="button"
                        onClick={() => pilihSemuaGrup(grup.items)}
                        className="text-[#A33F76] hover:underline"
                      >
                        Pilih Semua
                      </button>
                      {terpilihDiGrup > 0 && (
                        <button
                          type="button"
                          onClick={() => kosongkanGrup(grup.items)}
                          className="text-[#8A7182] hover:underline"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {grup.items.map((item) => {
                      const key = item.nama.toLowerCase();
                      const sudahAda = existingLower.has(key);
                      const terpilih = Boolean(selectedMap[key]);

                      return (
                        <button
                          key={item.nama}
                          type="button"
                          disabled={sudahAda}
                          onClick={() => toggleItem(item)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition text-left ${
                            sudahAda
                              ? "cursor-not-allowed border-emerald-200 bg-emerald-50 text-emerald-700 opacity-80"
                              : terpilih
                              ? "border-[#702653] bg-[#702653] text-white shadow-sm"
                              : "border-[#E9C9D9] bg-white text-[#572044] hover:border-[#B64D83] hover:bg-[#FFF8FB]"
                          }`}
                        >
                          {terpilih && (
                            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5 shrink-0" fill="currentColor">
                              <path
                                fillRule="evenodd"
                                d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                                clipRule="evenodd"
                              />
                            </svg>
                          )}
                          <span>{item.nama}</span>
                          <span
                            className={`text-[10px] ${
                              sudahAda
                                ? "text-emerald-700 font-bold"
                                : terpilih
                                ? "text-white/80"
                                : "text-[#A9879B]"
                            }`}
                          >
                            {sudahAda ? "(Ada)" : `(${item.kode})`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#F0DDE8] bg-[#FFF9FC] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#8A7182]">
            <strong className="text-[#5B1F4B]">{selectedList.length} mata pelajaran</strong> dipilih
            {" · "}
            {existingMapel.length} sudah terdaftar
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[#E8D5E1] bg-white text-sm font-medium text-[#4C3447] hover:bg-[#FFF4F8]"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSimpan}
              disabled={saving || selectedList.length === 0}
              className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#702653] to-[#A23E78] text-white text-sm font-semibold shadow-sm hover:brightness-110 transition disabled:opacity-50"
            >
              {saving
                ? "Menyimpan..."
                : selectedList.length > 0
                ? `Simpan ${selectedList.length} Mapel`
                : "Pilih Mapel Dulu"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
