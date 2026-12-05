import Image from "next/image";
import type { TautanCtaLanding } from "./tautan-wa";
import { TombolCta } from "./tombol-cta";

const TAUTAN_KAKI = [
  { href: "#contoh", label: "Contoh" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#rekap", label: "Rekap" },
  { href: "#tanya-jawab", label: "Tanya jawab" },
];

export function KakiHalaman({ cta }: { cta: TautanCtaLanding }) {
  return (
    <footer className="landing-bintik border-t border-[#89986D]/20 py-10 md:py-12">
      <div className="mx-auto max-w-[1160px] px-5 md:px-8">
        <p className="max-w-[540px] text-[14px] leading-[1.65] text-[#D8DFC8]">
          <Image
            src="/landing/logo-catheten-terang.svg"
            alt="CATHETEN"
            width={350}
            height={48}
            unoptimized
            className="mr-1.5 inline-block h-[18px] w-auto align-[-3px]"
          />{" "}
          Mencatat pesanan katering rumahan dari chat WhatsApp. Prototipe Jogja AI Innovation Sprint 2026. Semua contoh
          di halaman ini adalah data contoh.
        </p>

        <nav aria-label="Navigasi kaki halaman" className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1">
          {TAUTAN_KAKI.map((tautan) => (
            <a
              key={tautan.href}
              href={tautan.href}
              className="landing-tombol inline-flex min-h-11 items-center text-[14px] font-medium text-[#F6F0D7] underline decoration-[#89986D] underline-offset-4 hover:text-[#C5D89D]"
            >
              {tautan.label}
            </a>
          ))}
          <TombolCta
            cta={cta}
            className="landing-tombol inline-flex min-h-11 items-center text-[14px] font-medium text-[#F6F0D7] underline decoration-[#89986D] underline-offset-4 hover:text-[#C5D89D]"
          >
            {cta.labelFooter}
          </TombolCta>
        </nav>
      </div>
    </footer>
  );
}
