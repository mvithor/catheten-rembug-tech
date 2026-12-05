import Link from "next/link";
import { MessageCircle } from "lucide-react";
import type { TautanCtaLanding } from "./tautan-wa";
import { TombolCta } from "./tombol-cta";

const NAVIGASI = [
  { href: "#contoh", label: "Contoh" },
  { href: "#cara-kerja", label: "Cara kerja" },
  { href: "#rekap", label: "Rekap" },
  { href: "#tanya-jawab", label: "Tanya jawab" },
];

export function BilahAtas({ cta }: { cta: TautanCtaLanding }) {
  return (
    <header className="landing-bintik">
      <div className="mx-auto flex w-full max-w-[1160px] items-center justify-between gap-3 px-4 pt-5 pb-4 sm:px-5 md:px-8 md:pt-7">
        <div className="flex items-center gap-8">
          <a
            href="#atas"
            className="landing-tombol inline-flex min-h-11 items-center text-[17px] font-bold tracking-[-0.02em] text-[#FBF8EC] hover:text-[#C5D89D]"
          >
            CATHETEN
          </a>
          <nav aria-label="Navigasi bagian halaman" className="hidden items-center gap-6 md:flex">
            {NAVIGASI.map((item) => (
              <a
                key={item.href}
                href={item.href}
                className="landing-tombol inline-flex min-h-11 items-center text-[14px] font-medium text-[#E8EFD6] hover:text-[#C5D89D]"
              >
                {item.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="flex items-center gap-3 sm:gap-5">
          <Link
            href="/masuk"
            className="landing-tombol inline-flex min-h-11 items-center px-1.5 text-[14px] font-medium text-[#E8EFD6] hover:text-[#C5D89D]"
          >
            Masuk
          </Link>
          <TombolCta
            cta={cta}
            className="landing-tombol inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-[#F6F0D7] underline decoration-[#89986D] underline-offset-4 hover:text-[#C5D89D]"
          >
            <MessageCircle className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
            <span>{cta.label}</span>
          </TombolCta>
        </div>
      </div>
    </header>
  );
}
