"use client";

import { MessageCircle } from "lucide-react";
import type { TautanCtaLanding } from "./tautan-wa";
import { TombolCta } from "./tombol-cta";
import { useMunculSaatGulir } from "./use-muncul";

const LANGKAH_COBA = [
  "Simpan nomor CATHETEN",
  "Teruskan satu chat pesanan",
  "Cek kartu yang dibalas, lalu Setujui",
];

export function BagianAjakan({ cta }: { cta: TautanCtaLanding }) {
  const { ref, status } = useMunculSaatGulir(0.14);

  return (
    <section id="coba" className="landing-bintik py-16 md:py-24">
      <div
        ref={ref}
        data-anim={status}
        className="mx-auto grid max-w-[1160px] gap-10 px-5 md:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:gap-14"
      >
        {/* Kiri: ajakan jujur */}
        <div className="anim-naik">
          <h2 className="text-[clamp(1.875rem,3.8vw,2.875rem)] leading-[1.14] font-bold tracking-[-0.025em] text-[#FBF8EC]">
            Coba dengan satu chat pesanan{" "}
            <span className="landing-stabilo-judul mt-1">sungguhan</span>
          </h2>
          <p className="mt-5 max-w-[510px] text-[16px] leading-[1.6] text-[#E8EFD6]">
            CATHETEN masih prototipe yang dibangun selama Jogja AI Innovation Sprint 2026. Masalahnya kami dengar dari
            satu percakapan dengan pemilik katering rumahan di Sleman: pesanan tersebar di kertas, WhatsApp, dan Excel,
            sehingga sulit dilacak.
          </p>

          <TombolCta
            cta={cta}
            className="landing-tombol mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[10px] bg-[#F6F0D7] px-6 text-[15px] font-bold text-[#252A1C] hover:bg-white active:bg-[#E8EFD6] sm:w-auto"
          >
            <MessageCircle className="size-[18px] shrink-0" aria-hidden="true" strokeWidth={1.9} />
            <span>{cta.label}</span>
          </TombolCta>
        </div>

        {/* Kanan: kartu tiga langkah mulai */}
        <div
          className="anim-naik rounded-2xl bg-white p-6 text-[#252A1C] shadow-[0_14px_34px_rgba(0,0,0,0.2)] sm:p-7"
          style={{ ["--delay" as string]: "160ms" }}
        >
          <div className="flex items-center gap-3.5 border-b border-[#ECE6D0] pb-4">
            <span
              aria-hidden="true"
              className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#252A1C] text-[15px] font-bold text-[#FBF8EC]"
            >
              C
            </span>
            <div>
              <p className="text-[16px] font-bold text-[#252A1C]">CATHETEN</p>
              {cta.teksNomor ? <p className="text-[13px] text-[#585D4B]">{cta.teksNomor}</p> : null}
            </div>
          </div>

          <ol className="mt-5 space-y-3.5">
            {LANGKAH_COBA.map((langkah, idx) => (
              <li key={langkah} className="flex items-center gap-3.5 text-[15px] font-medium text-[#252A1C]">
                <span
                  aria-hidden="true"
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[#E8EFD6] text-[13px] font-bold text-[#252A1C]"
                >
                  {idx + 1}
                </span>
                <span>{langkah}</span>
              </li>
            ))}
          </ol>

          <p className="mt-6 text-[13px] text-[#585D4B]">
            {cta.teksNomor ? `Nomor ${cta.teksNomor}. Gratis selama uji coba sprint.` : "Gratis selama uji coba sprint."}
          </p>
        </div>
      </div>
    </section>
  );
}
