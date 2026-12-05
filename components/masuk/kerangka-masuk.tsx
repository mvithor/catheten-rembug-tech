import type { ReactNode } from "react";
import { Tanda, Wordmark } from "@/components/dashboard/wordmark";
import { ContohChat } from "./contoh-chat";

/** Susunan usulan B: formulir di kiri (atas di HP), panel gelap di kanan (bawah di HP). */
export function KerangkaMasuk({ kedaluwarsa, children }: { kedaluwarsa?: boolean; children: ReactNode }) {
  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_1fr] md:grid-cols-2 md:grid-rows-[1fr_auto]">
      <main className="px-5 pt-18 md:col-start-1 md:row-span-2 md:row-start-1 md:flex md:flex-col md:justify-center md:px-8 md:py-20">
        <div className="mx-auto w-full max-w-[23.75rem]">
          <header>
            <Wordmark className="w-45 md:w-57.5" />
            <p className="mt-3 text-muted-foreground">Dari chat ke catatan.</p>
          </header>
          {children}
        </div>
      </main>

      <aside
        aria-label="Cara masuk lewat WhatsApp"
        className="latar-bintik mx-auto mt-7 w-[calc(100%-2.5rem)] max-w-[23.75rem] rounded-[1.25rem] p-5 text-secondary md:col-start-2 md:row-span-2 md:row-start-1 md:m-3 md:flex md:w-auto md:max-w-none md:flex-col md:justify-center md:rounded-3xl md:px-6 md:py-10"
      >
        <div className="md:hidden">
          <div className="flex items-start gap-3">
            <Tanda terbalik className="size-9" />
            <p className="text-section">
              {kedaluwarsa ? (
                "Bot membalas dengan tautan baru seperti ini."
              ) : (
                <>
                  Pemilik usaha masuk lewat tautan dari bot: ketik <strong className="text-pucuk-300">WEB</strong> ke kontak
                  CATHETEN. Tautan berlaku 30 menit.
                </>
              )}
            </p>
          </div>
          <ContohChat balasan="Tautan masuk Bu Sari:" className="mt-5 text-foreground" />
        </div>

        <div className="mx-auto hidden w-full max-w-[26.25rem] md:block">
          <h2 className="text-[clamp(1.625rem,2.25vw,2rem)] leading-[1.2] font-bold tracking-[-0.02em]">
            Pemilik usaha masuk dari WhatsApp,{" "}
            <span className="mt-1 table rounded-lg bg-pucuk-300 px-2 text-foreground">tanpa kata sandi</span>
          </h2>
          <p className="mt-3 text-section text-secondary/80">
            Ketik WEB ke kontak CATHETEN. Bot membalas dengan tautan yang berlaku 30 menit.
          </p>
          <div className="mx-auto mt-8 max-w-[23.75rem] rounded-[1.375rem] bg-border p-4.5 text-foreground">
            <div className="mb-4 flex items-center gap-2.5">
              <Tanda />
              <p className="leading-tight">
                <strong className="block">CATHETEN</strong>
                <span className="text-xs text-muted-foreground">Kontak bot</span>
              </p>
            </div>
            <ContohChat balasan="Ini tautan masuk Bu Sari:" />
          </div>
        </div>
      </aside>

      <footer className="self-end px-5 pt-8 pb-6 text-center text-xs text-muted-foreground md:col-start-1 md:row-start-2 md:px-8 md:pb-10 md:text-left lg:px-14 md:text-caption">
        Prototipe Jogja AI Innovation Sprint 2026
      </footer>
    </div>
  );
}
