"use client";

import { Lock, X } from "lucide-react";
import { useMunculSaatGulir } from "./use-muncul";

const CONTOH_PENIPUAN = [
  {
    pesan: "Bu, mohon kirim kode OTP yang barusan masuk ya, untuk verifikasi akun CATHETEN.",
    alasan: "Meminta OTP. Bukan dari CATHETEN",
    geser: false,
  },
  {
    pesan: "Untuk mengaktifkan rekap, sebutkan PIN m-banking Ibu.",
    alasan: "Meminta PIN. Bukan dari CATHETEN",
    geser: true,
  },
  {
    pesan: "Transfer Rp50.000 untuk aktivasi akun premium CATHETEN hari ini.",
    alasan: "Meminta transfer. Bukan dari CATHETEN",
    geser: false,
  },
];

export function BagianKeamanan() {
  const { ref, status } = useMunculSaatGulir(0.14);

  return (
    <section id="keamanan" className="bg-[#FBF8EC] py-16 md:py-24">
      <div
        ref={ref}
        data-anim={status}
        className="mx-auto grid max-w-[1160px] gap-10 px-5 md:px-8 lg:grid-cols-[1fr_1.1fr] lg:items-center lg:gap-14"
      >
        {/* Kiri: penjelasan batas aman */}
        <div className="anim-naik">
          <h2 className="text-[clamp(1.75rem,3.6vw,2.75rem)] leading-[1.14] font-bold tracking-[-0.025em] text-[#252A1C]">
            Pesan yang tidak pernah dikirim CATHETEN
          </h2>
          <p className="mt-4 max-w-[460px] text-[16px] leading-[1.6] text-[#434838]">
            CATHETEN tidak pernah meminta OTP, PIN, atau transfer lewat chat. Bila ada pesan seperti ini atas nama
            CATHETEN, jangan dibalas.
          </p>

          <div className="mt-8 flex items-start gap-4 border-t border-[#ECE6D0] pt-6">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#252A1C] text-[#FBF8EC]"
            >
              <Lock className="size-4" strokeWidth={1.9} />
            </span>
            <div>
              <h3 className="text-[16px] font-bold text-[#252A1C]">Hanya nomor pemilik yang dibaca</h3>
              <p className="mt-1 text-[14.5px] leading-[1.55] text-[#434838]">
                Pesan dari nomor yang tidak terdaftar diabaikan dan tidak disimpan.
              </p>
            </div>
          </div>
        </div>

        {/* Kanan: tiga contoh pesan palsu */}
        <div className="space-y-4">
          {CONTOH_PENIPUAN.map((item, idx) => (
            <div
              key={item.alasan}
              className={[
                "anim-naik rounded-2xl bg-white p-4.5 shadow-[0_6px_18px_rgba(37,42,28,0.06)] sm:p-5",
                item.geser ? "md:ml-6" : "md:mr-6",
              ].join(" ")}
              style={{ ["--delay" as string]: `${120 + idx * 140}ms` }}
            >
              <p className="text-[15px] leading-[1.55] text-[#585D4B] line-through decoration-[#89986D]">
                {item.pesan}
              </p>
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-[#FDE8E6] px-2.5 py-1 text-[13px] font-semibold text-[#B42318]">
                <X className="size-3.5 shrink-0" aria-hidden="true" strokeWidth={2.2} />
                <span>{item.alasan}</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
