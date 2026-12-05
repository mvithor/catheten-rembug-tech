import { Clock, MessageCircle } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function TautanKedaluwarsa({ tautanBot }: { tautanBot: string }) {
  return (
    <section aria-labelledby="judul-kedaluwarsa" className="mt-8">
      <span className="flex size-11 items-center justify-center rounded-full bg-perlu-cek-bg text-perlu-cek">
        <Clock className="size-5" aria-hidden="true" strokeWidth={1.75} />
      </span>
      <h1 id="judul-kedaluwarsa" className="mt-4 text-mobile-title font-bold md:text-[1.75rem] md:leading-tight">
        Tautan masuk sudah kedaluwarsa
      </h1>
      <p className="mt-3.5 text-section leading-relaxed text-tinta-700">
        Tautan dari bot hanya berlaku 30 menit. Ketik{" "}
        <kbd className="inline-block rounded-md border bg-card px-2.5 font-sans text-caption font-bold text-foreground shadow-current">
          WEB
        </kbd>{" "}
        lagi ke kontak CATHETEN untuk tautan baru.
      </p>
      <Button asChild className="mt-5 h-12 w-full gap-2.5 rounded-tab text-[0.9375rem] font-bold md:h-11">
        <a href={tautanBot}>
          <MessageCircle className="size-5" aria-hidden="true" strokeWidth={1.75} />
          Buka WhatsApp
        </a>
      </Button>
      <Link
        href="/masuk"
        className="mx-auto mt-1 flex min-h-11 w-fit items-center rounded-sm font-bold text-primary underline underline-offset-2 transition-colors duration-150 hover:text-zaitun-800 active:text-foreground"
      >
        Masuk dengan kode demo
      </Link>
    </section>
  );
}
