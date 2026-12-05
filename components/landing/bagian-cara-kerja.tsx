"use client";

import { ArrowRight, Check, TriangleAlert } from "lucide-react";
import { useMunculSaatGulir } from "./use-muncul";

const DAFTAR_PERIKSA = [
  { teks: "Nasi kuning ada di daftar menu", peringatan: false },
  { teks: "Minggu, 13 Des belum lewat", peringatan: false },
  { teks: "25 box berupa angka utuh", peringatan: false },
  { teks: "Jam ambil belum disebut", peringatan: true },
];

export function BagianCaraKerja() {
  const { ref, status } = useMunculSaatGulir(0.14);

  return (
    <section id="cara-kerja" className="landing-bintik py-16 md:py-24">
      <div ref={ref} data-anim={status} className="mx-auto max-w-[1160px] px-5 md:px-8">
        {/* Kepala bagian */}
        <div className="anim-naik mx-auto max-w-[680px] text-center">
          <h2 className="text-[clamp(1.75rem,3.8vw,2.75rem)] leading-[1.18] font-bold tracking-[-0.025em] text-[#FBF8EC]">
            AI membaca. Program memeriksa.{" "}
            <span className="landing-stabilo-judul mt-1">Anda memutuskan.</span>
          </h2>
          <p className="mx-auto mt-4 max-w-[520px] text-[16px] leading-[1.6] text-[#E8EFD6]">
            Hasil baca AI bisa salah. Karena itu ada dua lapis lagi sebelum pesanan dihitung.
          </p>
        </div>

        {/* Garis penanda 1 - 2 - 3 desktop */}
        <div
          aria-hidden="true"
          className="relative mx-auto mt-12 hidden max-w-[820px] items-center justify-between lg:flex"
        >
          <div className="absolute right-8 left-8 top-1/2 -z-0 border-t-2 border-dashed border-[#89986D]/55" />
          {[1, 2, 3].map((angka, idx) => (
            <span
              key={angka}
              className="anim-penanda relative z-10 flex size-10 items-center justify-center rounded-full border-2 border-[#C5D89D] bg-[#252A1C] text-[15px] font-bold text-[#FBF8EC]"
              style={{ ["--delay" as string]: `${idx * 170}ms` }}
            >
              {angka}
            </span>
          ))}
        </div>

        {/* Tiga langkah berurutan */}
        <div className="mt-10 grid gap-10 lg:mt-8 lg:grid-cols-3 lg:gap-7">
          {/* Langkah 1 */}
          <article className="anim-naik flex flex-col items-center text-center" style={{ ["--delay" as string]: "40ms" }}>
            <span
              aria-hidden="true"
              className="mb-4 flex size-10 items-center justify-center rounded-full border-2 border-[#C5D89D] bg-[#252A1C] text-[15px] font-bold text-[#FBF8EC] lg:hidden"
            >
              1
            </span>
            <h3 className="text-[19px] font-bold text-[#FBF8EC]">AI membaca</h3>
            <p className="mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[#E8EFD6]">
              Menu, jumlah, tanggal, cara ambil, dan pembayaran diambil dari chat, voice note, atau foto.
            </p>
            <div className="mt-5 w-full rounded-2xl bg-white p-5 text-left text-[#252A1C]">
              <p className="text-[14.5px] leading-relaxed text-[#252A1C]">
                &ldquo;Aku pesen nasi kuning <mark className="landing-stabilo-kata">selawe box</mark>&rdquo;
              </p>
              <div className="mt-3 flex items-center gap-2.5 text-[14px]">
                <span className="rounded-md bg-[#F6F0D7] px-2.5 py-1 font-medium text-[#434838]">selawe</span>
                <ArrowRight className="size-4 text-[#585D4B]" aria-hidden="true" strokeWidth={1.75} />
                <span className="font-bold text-[#252A1C]">25 box</span>
              </div>
            </div>
          </article>

          {/* Langkah 2 */}
          <article
            className="anim-naik flex flex-col items-center text-center"
            style={{ ["--delay" as string]: "220ms" }}
          >
            <span
              aria-hidden="true"
              className="mb-4 flex size-10 items-center justify-center rounded-full border-2 border-[#C5D89D] bg-[#252A1C] text-[15px] font-bold text-[#FBF8EC] lg:hidden"
            >
              2
            </span>
            <h3 className="text-[19px] font-bold text-[#FBF8EC]">Program memeriksa</h3>
            <p className="mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[#E8EFD6]">
              Hasil baca dicocokkan dengan daftar menu dan kalender. Yang kurang atau janggal diberi tanda.
            </p>
            <ul className="mt-5 w-full space-y-2 rounded-2xl bg-white p-4 text-left text-[14px] text-[#252A1C]">
              {DAFTAR_PERIKSA.map((butir, idx) => (
                <li
                  key={butir.teks}
                  className={[
                    "anim-baris flex items-center gap-2.5 rounded-lg px-2.5 py-2",
                    butir.peringatan ? "bg-[#FFF4D6] font-semibold text-[#8A5300]" : "text-[#252A1C]",
                  ].join(" ")}
                  style={{ ["--delay" as string]: `${420 + idx * 160}ms` }}
                >
                  {butir.peringatan ? (
                    <TriangleAlert className="size-4 shrink-0 text-[#8A5300]" aria-hidden="true" strokeWidth={2} />
                  ) : (
                    <Check className="size-4 shrink-0 text-[#2E6B3F]" aria-hidden="true" strokeWidth={2.2} />
                  )}
                  <span>{butir.teks}</span>
                </li>
              ))}
            </ul>
          </article>

          {/* Langkah 3 */}
          <article
            className="anim-naik flex flex-col items-center text-center"
            style={{ ["--delay" as string]: "400ms" }}
          >
            <span
              aria-hidden="true"
              className="mb-4 flex size-10 items-center justify-center rounded-full border-2 border-[#C5D89D] bg-[#252A1C] text-[15px] font-bold text-[#FBF8EC] lg:hidden"
            >
              3
            </span>
            <h3 className="text-[19px] font-bold text-[#FBF8EC]">Anda memutuskan</h3>
            <p className="mt-2 max-w-[340px] text-[15px] leading-[1.55] text-[#E8EFD6]">
              Tanpa Setujui, pesanan tidak masuk jadwal dan rekap. Ubah untuk membetulkan, Tolak bila bukan pesanan.
            </p>
            <div
              aria-label="Contoh keputusan pemilik: Setujui, Ubah, atau Tolak"
              className="mt-5 w-full rounded-2xl bg-white p-5 text-left text-[#252A1C]"
            >
              <div className="flex items-center justify-between gap-2 text-[14px]">
                <span className="font-bold text-[#252A1C]">Pesanan dari Sri</span>
                <span className="text-[13px] text-[#585D4B]">Belum masuk jadwal</span>
              </div>
              <div aria-hidden="true" className="mt-4 flex items-center gap-2 text-[14px] font-semibold">
                <span className="flex-1 rounded-[10px] bg-[#4F5A3A] py-2.5 text-center text-white">Setujui</span>
                <span className="rounded-[10px] bg-[#F6F0D7] px-3.5 py-2.5 text-[#252A1C]">Ubah</span>
                <span className="rounded-[10px] bg-[#FDE8E6] px-3.5 py-2.5 text-[#B42318]">Tolak</span>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
