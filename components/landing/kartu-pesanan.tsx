"use client";

import { useId, useState } from "react";
import { Ban, Check, RotateCcw, TriangleAlert } from "lucide-react";
import type { DataKartuPesanan } from "./data-contoh";

export interface KontrolKartuHero {
  jumlahBarisTerisi: number;
  siapSetujui: boolean;
  sedangPudar: boolean;
  kurangiGerak: boolean;
  daftarRefBaris?: (el: HTMLDivElement | null, indeks: number) => void;
}

interface KartuPesananProps {
  kartu: DataKartuPesanan;
  modeAnimasi: "hero" | "contoh";
  kunciAnimasi?: string;
  heroKontrol?: KontrolKartuHero;
}

const LEBAR_KERANGKA = ["w-28", "w-16", "w-32", "w-28", "w-44", "w-32"];

type StatusKeputusan = "menunggu" | "disetujui" | "ditolak";

export function KartuPesanan({ kartu, modeAnimasi, kunciAnimasi, heroKontrol }: KartuPesananProps) {
  const [keputusan, setKeputusan] = useState<StatusKeputusan>("menunggu");
  const [sedangUbah, setSedangUbah] = useState(false);
  const [barisAktif, setBarisAktif] = useState(kartu.baris);
  const indeksRagu = barisAktif.findIndex((b) => Boolean(b.perluDicek));
  const [nilaiEdit, setNilaiEdit] = useState(
    kartu.pilihanJam?.[0] ?? (indeksRagu >= 0 ? barisAktif[indeksRagu].nilai : ""),
  );
  const inputId = useId();

  if (modeAnimasi === "hero" && heroKontrol) {
    const { jumlahBarisTerisi, siapSetujui, sedangPudar, kurangiGerak, daftarRefBaris } = heroKontrol;
    const lencanaAktif = kurangiGerak || (siapSetujui && !sedangPudar);
    const tombolNyala = kurangiGerak || (siapSetujui && !sedangPudar);

    return (
      <div className="rounded-2xl bg-white p-5 text-[#252A1C] shadow-[0_12px_32px_rgba(37,42,28,0.12)] sm:p-6">
        {/* Kepala kartu */}
        <div className="flex flex-wrap items-start justify-between gap-2 pb-4">
          <div>
            <h3 className="text-[17px] leading-snug font-bold text-[#252A1C]">{kartu.judul}</h3>
            <p className="mt-0.5 text-[13px] text-[#585D4B]">{kartu.subjudul}</p>
          </div>

          <span
            className={[
              "hero-badge-status inline-flex items-center rounded-md bg-[#FFF4D6] px-2.5 py-1 text-[13px] font-semibold text-[#8A5300] transition-all ease-out",
              sedangPudar ? "duration-[600ms]" : "duration-300",
              lencanaAktif ? "scale-100 opacity-100" : "scale-95 opacity-0",
            ].join(" ")}
          >
            {kartu.badgeDicek}
          </span>
        </div>

        {/* Daftar baris kartu dengan ruang dipesan sejak awal */}
        <dl className="divide-y divide-[#ECE6D0]">
          {kartu.baris.map((item, idx) => {
            const terisi = kurangiGerak || (idx < jumlahBarisTerisi && !sedangPudar);
            const tampilkanKerangka = !kurangiGerak && !terisi && !sedangPudar;
            const sorotKuning = Boolean(item.perluDicek) && terisi;
            const lebarKerangka = LEBAR_KERANGKA[idx % LEBAR_KERANGKA.length];

            return (
              <div
                key={item.kunci}
                ref={(el) => daftarRefBaris?.(el, idx)}
                className={[
                  item.perluDicek
                    ? [
                        "hero-baris-ragu my-1 rounded-xl border-b-0 px-3 py-2.5 transition-colors ease-out",
                        sedangPudar ? "duration-[600ms]" : "duration-300",
                      ].join(" ")
                    : "px-3 py-2.5",
                  sorotKuning ? "bg-[#FFF4D6]" : "bg-transparent",
                  "flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4",
                ].join(" ")}
              >
                <dt className="w-28 shrink-0 text-[13px] font-normal text-[#585D4B]">{item.label}</dt>
                <dd className="grid flex-1 text-[15px] font-bold text-[#252A1C]">
                  {/* Lapisan pemesan ruang agar tinggi baris tidak meloncat */}
                  <span
                    className="pointer-events-none invisible col-start-1 row-start-1 flex flex-wrap items-center justify-between gap-2 select-none"
                  >
                    <span>{item.nilai}</span>
                    {item.perluDicek ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[12.5px] font-semibold">
                        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" strokeWidth={2} />
                        {item.perluDicek}
                      </span>
                    ) : null}
                  </span>

                  {/* Kerangka saat baris belum terisi */}
                  <span
                    className={[
                      "hero-kerangka col-start-1 row-start-1 flex flex-wrap items-center justify-between gap-2 transition-opacity ease-out",
                      tampilkanKerangka ? "opacity-100 duration-300" : "opacity-0 duration-150",
                    ].join(" ")}
                  >
                    <span className={`block h-4 ${lebarKerangka} max-w-full rounded-md bg-[#ECE6D0]`} />
                    {item.perluDicek ? <span className="block h-5 w-28 rounded-md bg-[#F4EEDB]" /> : null}
                  </span>

                  {/* Isi sebenarnya saat baris terisi */}
                  <span
                    className={[
                      "hero-isi-baris col-start-1 row-start-1 flex flex-wrap items-center justify-between gap-2 transition-all ease-out",
                      terisi
                        ? "translate-y-0 opacity-100 duration-[250ms]"
                        : sedangPudar
                          ? "translate-y-0 opacity-0 duration-[600ms]"
                          : "translate-y-1 opacity-0 duration-[250ms]",
                    ].join(" ")}
                  >
                    <span>{item.nilai}</span>
                    {item.perluDicek ? (
                      <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FBE5AA] px-2 py-0.5 text-[12.5px] font-semibold text-[#7A4800]">
                        <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" strokeWidth={2} />
                        {item.perluDicek}
                      </span>
                    ) : null}
                  </span>
                </dd>
              </div>
            );
          })}
        </dl>

        {/* Pratinjau tombol keputusan (redup saat mengisi, menyala saat siap dicek) */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <span
            className={[
              "hero-tombol-setujui col-span-2 inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] px-4 text-[15px] font-semibold transition-all ease-out",
              sedangPudar ? "duration-[600ms]" : "duration-300",
              tombolNyala ? "bg-[#4F5A3A] text-white opacity-100" : "bg-[#E2E6D7] text-[#585D4B] opacity-75",
            ].join(" ")}
          >
            <Check className="size-4" aria-hidden="true" strokeWidth={2.2} />
            Setujui
          </span>
          <span
            className={[
              "hero-tombol-sekunder inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#F6F0D7] px-4 text-[15px] font-semibold transition-all ease-out",
              sedangPudar ? "duration-[600ms]" : "duration-300",
              tombolNyala ? "text-[#252A1C] opacity-100" : "text-[#585D4B] opacity-45",
            ].join(" ")}
          >
            Ubah
          </span>
          <span
            className={[
              "hero-tombol-sekunder inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#FDE8E6] px-4 text-[15px] font-semibold text-[#B42318] transition-all ease-out",
              sedangPudar ? "duration-[600ms]" : "duration-300",
              tombolNyala ? "opacity-100" : "opacity-45",
            ].join(" ")}
          >
            Tolak
          </span>
        </div>
      </div>
    );
  }

  const jumlahRagu = barisAktif.filter((b) => Boolean(b.perluDicek)).length;
  const kelasBaris = modeAnimasi === "hero" ? "hero-baris-anim" : "anim-baris";
  const tundaDasar = modeAnimasi === "hero" ? 1320 : 200;

  function simpanUbah(e: React.FormEvent) {
    e.preventDefault();
    const bersih = nilaiEdit.trim();
    if (!bersih || indeksRagu < 0) {
      setSedangUbah(false);
      return;
    }
    setBarisAktif((lama) =>
      lama.map((item, idx) => (idx === indeksRagu ? { ...item, nilai: bersih, perluDicek: undefined } : item)),
    );
    setSedangUbah(false);
  }

  function aturUlang() {
    setKeputusan("menunggu");
    setSedangUbah(false);
    setBarisAktif(kartu.baris);
    const awalRagu = kartu.baris.find((b) => Boolean(b.perluDicek));
    setNilaiEdit(kartu.pilihanJam?.[0] ?? awalRagu?.nilai ?? "");
  }

  return (
    <div
      key={kunciAnimasi}
      className={[
        "rounded-2xl bg-white p-5 text-[#252A1C] shadow-[0_12px_32px_rgba(37,42,28,0.12)] sm:p-6",
        modeAnimasi === "hero" ? "hero-muncul" : "",
      ].join(" ")}
      style={modeAnimasi === "hero" ? { ["--delay" as string]: "1220ms" } : undefined}
    >
      {/* Kepala kartu */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-4">
        <div>
          <h3 className="text-[17px] leading-snug font-bold text-[#252A1C]">{kartu.judul}</h3>
          <p className="mt-0.5 text-[13px] text-[#585D4B]">
            {keputusan === "disetujui"
              ? "Masuk jadwal dan daftar masak (simulasi)"
              : keputusan === "ditolak"
                ? "Tidak masuk jadwal (simulasi)"
                : kartu.subjudul}
          </p>
        </div>

        {keputusan === "disetujui" ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E3F0E3] px-2.5 py-1 text-[13px] font-semibold text-[#2E6B3F]">
            <Check className="size-3.5" aria-hidden="true" strokeWidth={2.2} />
            Disetujui
          </span>
        ) : keputusan === "ditolak" ? (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#EEECE4] px-2.5 py-1 text-[13px] font-semibold text-[#5F5E57]">
            <Ban className="size-3.5" aria-hidden="true" strokeWidth={2} />
            Ditolak
          </span>
        ) : jumlahRagu > 0 ? (
          <span
            className={[
              "inline-flex items-center rounded-md bg-[#FFF4D6] px-2.5 py-1 text-[13px] font-semibold text-[#8A5300]",
              modeAnimasi === "hero" ? "hero-badge-denyut" : "",
            ].join(" ")}
          >
            {jumlahRagu} perlu dicek
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[#E3F0E3] px-2.5 py-1 text-[13px] font-semibold text-[#2E6B3F]">
            <Check className="size-3.5" aria-hidden="true" strokeWidth={2.2} />
            Siap disetujui
          </span>
        )}
      </div>

      {/* Daftar baris kartu */}
      <dl className="divide-y divide-[#ECE6D0]">
        {barisAktif.map((item, idx) => {
          const sorotKuning = Boolean(item.perluDicek) && keputusan === "menunggu";
          return (
            <div
              key={item.kunci}
              className={[
                kelasBaris,
                sorotKuning
                  ? "my-1 rounded-xl border-b-0 bg-[#FFF4D6] px-3 py-2.5"
                  : "px-1 py-2.5",
                "flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-4",
              ].join(" ")}
              style={{ ["--delay" as string]: `${tundaDasar + idx * 110}ms` }}
            >
              <dt className="w-28 shrink-0 text-[13px] font-normal text-[#585D4B]">{item.label}</dt>
              <dd className="flex flex-1 flex-wrap items-center justify-between gap-2 text-[15px] font-bold text-[#252A1C]">
                <span>{item.nilai}</span>
                {sorotKuning && item.perluDicek ? (
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-[#FBE5AA] px-2 py-0.5 text-[12.5px] font-semibold text-[#7A4800]">
                    <TriangleAlert className="size-3.5 shrink-0" aria-hidden="true" strokeWidth={2} />
                    {item.perluDicek}
                  </span>
                ) : null}
              </dd>
            </div>
          );
        })}
      </dl>

      {/* Panel Ubah sebaris (simulasi interaktif tanpa memanggil API) */}
      {sedangUbah && keputusan === "menunggu" ? (
        <form onSubmit={simpanUbah} className="mt-4 rounded-xl bg-[#F7F3E5] p-3.5">
          <label htmlFor={inputId} className="block text-[13px] font-semibold text-[#252A1C]">
            {kartu.pilihanEditLabel ?? "Perbaiki bagian yang perlu dicek"}
          </label>
          {kartu.pilihanJam && kartu.pilihanJam.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-2">
              {kartu.pilihanJam.map((opsi) => (
                <button
                  key={opsi}
                  type="button"
                  onClick={() => setNilaiEdit(opsi)}
                  className={[
                    "landing-tombol min-h-11 rounded-lg px-3 text-[13px] font-semibold",
                    nilaiEdit === opsi
                      ? "bg-[#4F5A3A] text-white"
                      : "bg-white text-[#252A1C] hover:bg-[#E8EFD6]",
                  ].join(" ")}
                >
                  {opsi}
                </button>
              ))}
            </div>
          ) : null}
          <input
            id={inputId}
            type="text"
            value={nilaiEdit}
            onChange={(e) => setNilaiEdit(e.target.value)}
            className="mt-2.5 min-h-11 w-full rounded-lg border border-[#89986D] bg-white px-3 text-[16px] text-[#252A1C]"
          />
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="submit"
              className="landing-tombol min-h-11 rounded-lg bg-[#4F5A3A] px-4 text-[14px] font-semibold text-white hover:bg-[#3E472E]"
            >
              Simpan perubahan
            </button>
            <button
              type="button"
              onClick={() => setSedangUbah(false)}
              className="landing-tombol min-h-11 rounded-lg bg-white px-4 text-[14px] font-semibold text-[#252A1C] hover:bg-[#E8EFD6]"
            >
              Batal
            </button>
          </div>
        </form>
      ) : null}

      {/* Tombol keputusan */}
      {keputusan === "menunggu" ? (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <button
            type="button"
            onClick={() => {
              setSedangUbah(false);
              setKeputusan("disetujui");
            }}
            className="landing-tombol col-span-2 inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-[10px] bg-[#4F5A3A] px-4 text-[15px] font-semibold text-white hover:bg-[#3E472E] active:bg-[#2E3622]"
          >
            <Check className="size-4" aria-hidden="true" strokeWidth={2.2} />
            Setujui
          </button>
          <button
            type="button"
            onClick={() => setSedangUbah((v) => !v)}
            aria-expanded={sedangUbah}
            className="landing-tombol inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#F6F0D7] px-4 text-[15px] font-semibold text-[#252A1C] hover:bg-[#E8DFBA] active:bg-[#DFD4A7]"
          >
            Ubah
          </button>
          <button
            type="button"
            onClick={() => {
              setSedangUbah(false);
              setKeputusan("ditolak");
            }}
            className="landing-tombol inline-flex min-h-11 items-center justify-center rounded-[10px] bg-[#FDE8E6] px-4 text-[15px] font-semibold text-[#B42318] hover:bg-[#FAD6D2] active:bg-[#F7C2BD]"
          >
            Tolak
          </button>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F7F3E5] px-3.5 py-2.5">
          <p className="text-[13px] text-[#434838]">
            {keputusan === "disetujui"
              ? "Contoh pesanan disetujui dan dihitung ke rekap."
              : "Contoh pesanan ditolak dan tidak masuk jadwal."}
          </p>
          <button
            type="button"
            onClick={aturUlang}
            className="landing-tombol inline-flex min-h-11 items-center gap-1.5 rounded-lg bg-white px-3 text-[13px] font-semibold text-[#252A1C] hover:bg-[#E8EFD6]"
          >
            <RotateCcw className="size-3.5" aria-hidden="true" strokeWidth={2} />
            Ulangi contoh
          </button>
        </div>
      )}
    </div>
  );
}
