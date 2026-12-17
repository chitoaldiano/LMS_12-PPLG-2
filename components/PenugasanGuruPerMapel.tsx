"use client";

import { useMemo } from "react";
import type { KelasItem, MataPelajaranItem } from "@/types/lms";

export interface PenugasanMapelState {
  mapel: string;
  auto: boolean;
  kelas: string[];
}

/**
 * Mengatur kelas mengajar secara independen untuk setiap mata pelajaran yang diampu guru.
 * Mendukung:
 *   - 1 mapel dengan lintas tingkat/rombel tertentu (misal Matematika khusus kelas X/XI/XII PPLG 1, 2, Plus).
 *   - Banyak mapel dengan jurusan & kelas yang berbeda-beda tiap mapelnya.
 *   - Mode Otomatis (semua kelas yang sesuai jurusan mapel) maupun Pilih Manual (pintasan per jurusan & tingkat).
 */
export default function PenugasanGuruPerMapel({
  selectedMapelNames,
  mapelList,
  kelasList,
  value,
  onChange,
}: {
  selectedMapelNames: string[];
  mapelList: MataPelajaranItem[];
  kelasList: KelasItem[];
  value: Record<string, { auto: boolean; kelas: string[] }>;
  onChange: (next: Record<string, { auto: boolean; kelas: string[] }>) => void;
}) {
  const mapelMetaMap = useMemo(() => {
    const m = new Map<string, MataPelajaranItem>();
    for (const item of mapelList) {
      m.set(item.nama.trim().toLowerCase(), item);
    }
    return m;
  }, [mapelList]);

  if (selectedMapelNames.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-[#E8D5E1] bg-[#FFF9FC] p-4 text-xs text-[#8A7182]">
        Pilih satu atau lebih mata pelajaran di atas untuk mengatur kelas mengajar guru.
      </div>
    );
  }

  function getEntry(namaMapel: string): { auto: boolean; kelas: string[] } {
    return value[namaMapel] || { auto: true, kelas: [] };
  }

  function setEntry(namaMapel: string, entry: { auto: boolean; kelas: string[] }) {
    onChange({
      ...value,
      [namaMapel]: entry,
    });
  }

  function toggleKelas(namaMapel: string, namaKelas: string) {
    const cur = getEntry(namaMapel);
    const nextKelas = cur.kelas.includes(namaKelas)
      ? cur.kelas.filter((k) => k !== namaKelas)
      : [...cur.kelas, namaKelas];
    setEntry(namaMapel, { auto: false, kelas: nextKelas });
  }

  function pilihSemuaJurusan(namaMapel: string, kelasValid: KelasItem[], jurusan: string) {
    const cur = getEntry(namaMapel);
    const tambahan = kelasValid
      .filter((k) => String(k.jurusan || "").trim().toUpperCase() === jurusan)
      .map((k) => k.namaKelas);
    const semuaSudah = tambahan.length > 0 && tambahan.every((k) => cur.kelas.includes(k));
    const nextKelas = semuaSudah
      ? cur.kelas.filter((k) => !tambahan.includes(k))
      : Array.from(new Set([...cur.kelas, ...tambahan]));
    setEntry(namaMapel, { auto: false, kelas: nextKelas });
  }

  function pilihSemuaTingkat(namaMapel: string, kelasValid: KelasItem[], tingkat: "X" | "XI" | "XII") {
    const cur = getEntry(namaMapel);
    const tambahan = kelasValid.filter((k) => k.tingkat === tingkat).map((k) => k.namaKelas);
    const semuaSudah = tambahan.length > 0 && tambahan.every((k) => cur.kelas.includes(k));
    const nextKelas = semuaSudah
      ? cur.kelas.filter((k) => !tambahan.includes(k))
      : Array.from(new Set([...cur.kelas, ...tambahan]));
    setEntry(namaMapel, { auto: false, kelas: nextKelas });
  }

  return (
    <div className="space-y-3">
      {selectedMapelNames.map((namaMapel) => {
        const meta = mapelMetaMap.get(namaMapel.trim().toLowerCase());
        const jurMapel = String(meta?.jurusan || "").trim().toUpperCase();
        const kelasValid = kelasList.filter(
          (k) => !jurMapel || String(k.jurusan || "").trim().toUpperCase() === jurMapel
        );
        const daftarJurusanTersedia = Array.from(
          new Set(kelasValid.map((k) => String(k.jurusan || "").trim().toUpperCase()).filter(Boolean))
        ).sort((a, b) => a.localeCompare(b, "id"));

        const entry = getEntry(namaMapel);

        return (
          <div
            key={namaMapel}
            className="rounded-2xl border border-[#EED8E5] bg-[#FFF9FC] p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-[#5B1F4B]">{namaMapel}</span>
                  <span className="rounded-full bg-[#FCEAF2] px-2.5 py-0.5 text-[11px] font-semibold text-[#963D70]">
                    {jurMapel ? `Kejuruan · ${jurMapel}` : "Umum (Semua Jurusan)"}
                  </span>
                </div>
                <p className="text-xs text-[#8A7182] mt-0.5">
                  {entry.auto
                    ? `Otomatis masuk ke ${kelasValid.length} kelas ${jurMapel ? `jurusan ${jurMapel}` : "yang tersedia"}.`
                    : entry.kelas.length > 0
                    ? `${entry.kelas.length} kelas dipilih khusus untuk ${namaMapel}.`
                    : "Belum ada kelas dipilih — pilih kelas di bawah."}
                </p>
              </div>

              <div className="flex rounded-xl bg-white p-1 border border-[#E8D5E1] shrink-0">
                <button
                  type="button"
                  onClick={() => setEntry(namaMapel, { auto: true, kelas: entry.kelas })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    entry.auto ? "bg-[#5B1F4B] text-white" : "text-[#70415F]"
                  }`}
                >
                  Otomatis
                </button>
                <button
                  type="button"
                  onClick={() => setEntry(namaMapel, { auto: false, kelas: entry.kelas })}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    !entry.auto ? "bg-[#5B1F4B] text-white" : "text-[#70415F]"
                  }`}
                >
                  Pilih Kelas Manual
                </button>
              </div>
            </div>

            {!entry.auto && (
              kelasValid.length === 0 ? (
                <p className="text-xs text-[#8A7182]">
                  Belum ada data kelas {jurMapel ? `untuk jurusan ${jurMapel}` : ""}.
                </p>
              ) : (
                <div className="space-y-3 rounded-xl border border-[#F0DDE8] bg-white p-3.5">
                  {/* Pintasan 1-Klik per Jurusan (sangat memudahkan jika guru pegang 1 jurusan lintas tingkat X-XII) */}
                  {daftarJurusanTersedia.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#F4E7EE]">
                      <span className="text-[11px] font-bold text-[#81506F] mr-1">
                        Pilih cepat per jurusan:
                      </span>
                      {daftarJurusanTersedia.map((jur) => {
                        const kelasJur = kelasValid
                          .filter((k) => String(k.jurusan || "").trim().toUpperCase() === jur)
                          .map((k) => k.namaKelas);
                        const semuaAktif =
                          kelasJur.length > 0 && kelasJur.every((k) => entry.kelas.includes(k));
                        return (
                          <button
                            key={jur}
                            type="button"
                            onClick={() => pilihSemuaJurusan(namaMapel, kelasValid, jur)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                              semuaAktif
                                ? "bg-[#5B1F4B] text-white border-[#5B1F4B]"
                                : "bg-[#FFF9FC] text-[#70295F] border-[#E8D5E1] hover:border-[#D95A91]"
                            }`}
                          >
                            Semua {jur} ({kelasJur.length})
                          </button>
                        );
                      })}
                      {entry.kelas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setEntry(namaMapel, { auto: false, kelas: [] })}
                          className="ml-auto text-[11px] font-semibold text-[#8A7182] hover:underline"
                        >
                          Kosongkan
                        </button>
                      )}
                    </div>
                  )}

                  {/* Daftar kelas dikelompokkan per Tingkat X, XI, XII */}
                  {(["X", "XI", "XII"] as const).map((tingkat) => {
                    const klsTingkat = kelasValid
                      .filter((k) => k.tingkat === tingkat)
                      .sort((a, b) => a.namaKelas.localeCompare(b.namaKelas, "id", { numeric: true }));
                    if (klsTingkat.length === 0) return null;

                    return (
                      <div key={tingkat} className="space-y-1.5">
                        <div className="flex items-center gap-2 text-[11px]">
                          <span className="font-bold text-[#81506F]">
                            Kelas {tingkat === "X" ? "10 (X)" : tingkat === "XI" ? "11 (XI)" : "12 (XII)"}
                          </span>
                          <button
                            type="button"
                            onClick={() => pilihSemuaTingkat(namaMapel, kelasValid, tingkat)}
                            className="text-[#A33F76] font-semibold hover:underline"
                          >
                            Pilih Semua {tingkat}
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {klsTingkat.map((k) => {
                            const aktif = entry.kelas.includes(k.namaKelas);
                            return (
                              <button
                                key={k._id}
                                type="button"
                                onClick={() => toggleKelas(namaMapel, k.namaKelas)}
                                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                                  aktif
                                    ? "border-[#70295F] bg-[#70295F] text-white"
                                    : "border-[#E8D5E1] bg-white text-[#572044] hover:border-[#D95A91]"
                                }`}
                              >
                                {k.namaKelas}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}
          </div>
        );
      })}
    </div>
  );
}
