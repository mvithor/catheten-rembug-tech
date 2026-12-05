import { Camera, MessageCircle, Mic } from "lucide-react";
import { DATA_HERO_BU_RATNA } from "./data-contoh";
import { KartuPesanan } from "./kartu-pesanan";
import { PenghubungBaca } from "./penghubung-baca";
import type { TautanCtaLanding } from "./tautan-wa";
import { TombolCta } from "./tombol-cta";

export function BagianHero({ cta }: { cta: TautanCtaLanding }) {
  return (
    <section id="atas" className="landing-bintik">
      {/* Isi utama hero */}
      <div className="mx-auto max-w-[1160px] px-5 pt-10 pb-14 md:px-8 md:pt-14 md:pb-20">
        <div className="mx-auto max-w-[780px] text-center">
          <h1 className="text-[clamp(2.125rem,5.2vw,3.75rem)] leading-[1.12] font-bold tracking-[-0.03em] text-[#FBF8EC]">
            Chat pelanggan di WhatsApp jadi kartu pesanan yang{" "}
            <span className="landing-stabilo-judul mt-1">siap dicek</span>
          </h1>

          <p className="mx-auto mt-5 max-w-[590px] text-[16px] leading-[1.6] text-[#E8EFD6] md:text-[17px]">
            Teruskan chat, voice note, atau foto nota ke satu kontak WhatsApp. CATHETEN mengisi kartu pesanan. Pesanan
            masuk jadwal setelah Anda tekan Setujui.
          </p>

          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-6">
            <TombolCta
              cta={cta}
              className="landing-tombol inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-[10px] bg-[#F6F0D7] px-6 text-[15px] font-bold text-[#252A1C] hover:bg-[#FFFFFF] active:bg-[#E8EFD6] sm:w-auto"
            >
              <MessageCircle className="size-[18px] shrink-0" aria-hidden="true" strokeWidth={1.9} />
              <span>{cta.label}</span>
            </TombolCta>

            <a
              href="#contoh"
              className="landing-tombol inline-flex min-h-11 items-center justify-center px-2 text-[15px] font-semibold text-[#F6F0D7] underline decoration-[#89986D] underline-offset-4 hover:text-[#C5D89D]"
            >
              Coba contoh pesanan
            </a>
          </div>

          <p className="mt-5 text-[13px] leading-relaxed text-[#B8C2A2]">
            Prototipe Jogja AI Innovation Sprint 2026. Gratis selama uji coba. Semua isi di halaman ini data contoh.
          </p>
        </div>

        {/* Panggung demo Bu Ratna -> penghubung -> kartu pesanan */}
        <div className="mt-10 grid items-center gap-0 lg:mt-12 lg:grid-cols-[1fr_auto_1.06fr]">
          {/* Kiri: pesan WhatsApp Bu Ratna */}
          <div
            className="hero-muncul rounded-2xl bg-[#EFE8CD] p-4 text-[#252A1C] sm:p-5"
            style={{ ["--delay" as string]: "80ms" }}
          >
            <div className="mb-3.5 flex items-center gap-3">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#5E6B47] text-[13px] font-bold text-white"
              >
                {DATA_HERO_BU_RATNA.inisial}
              </span>
              <div>
                <p className="text-[15px] leading-tight font-bold text-[#252A1C]">{DATA_HERO_BU_RATNA.nama}</p>
                <p className="mt-0.5 text-[13px] text-[#585D4B]">{DATA_HERO_BU_RATNA.info}</p>
              </div>
            </div>

            <div className="rounded-xl bg-white p-4 text-[16px] leading-[1.78] text-[#252A1C] sm:p-5">
              {DATA_HERO_BU_RATNA.segmen.map((seg, i) => {
                if (!seg.stabilo) {
                  return <span key={i}>{seg.teks}</span>;
                }
                const urutan = DATA_HERO_BU_RATNA.segmen.slice(0, i).filter((s) => s.stabilo).length;
                const delayMs = 300 + urutan * 115;
                return (
                  <mark
                    key={i}
                    className="landing-stabilo-kata hero-stabilo-anim"
                    style={{ ["--delay" as string]: `${delayMs}ms` }}
                  >
                    {seg.teks}
                  </mark>
                );
              })}
            </div>
          </div>

          {/* Tengah: penghubung tergambar */}
          <PenghubungBaca mode="hero" tema="gelap" />

          {/* Kanan: kartu pesanan */}
          <KartuPesanan kartu={DATA_HERO_BU_RATNA.kartu} modeAnimasi="hero" />
        </div>

        {/* Strip ragam masukan */}
        <ul className="mt-10 flex flex-col items-center justify-center gap-3.5 text-[14px] text-[#E8EFD6] sm:flex-row sm:flex-wrap sm:gap-8">
          <li className="inline-flex items-center gap-2">
            <MessageCircle className="size-4 text-[#C5D89D]" aria-hidden="true" strokeWidth={1.75} />
            <span>Chat teks</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <Mic className="size-4 text-[#C5D89D]" aria-hidden="true" strokeWidth={1.75} />
            <span>Voice note, termasuk bahasa Jawa</span>
          </li>
          <li className="inline-flex items-center gap-2">
            <Camera className="size-4 text-[#C5D89D]" aria-hidden="true" strokeWidth={1.75} />
            <span>Foto nota tulisan tangan</span>
          </li>
        </ul>
      </div>
    </section>
  );
}
