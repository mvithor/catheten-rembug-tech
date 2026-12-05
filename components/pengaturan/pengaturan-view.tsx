"use client";

import { useCallback, useEffect } from "react";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { TombolKeluar } from "@/components/dashboard/tombol-keluar";
import { useData } from "@/hooks/use-data";
import { ambilPengaturan } from "@/lib/ui/data/usaha";
import { FormProfil } from "./form-profil";

export function PengaturanView() {
  const pemuat = useCallback((signal: AbortSignal) => ambilPengaturan({ signal }), []);
  const { data, galat, memuat, muatUlang } = useData(pemuat, { kunci: "pengaturan" });

  useEffect(() => {
    if (data && typeof window !== "undefined" && window.location.hash === "#sambungan-whatsapp") {
      document.getElementById("sambungan-whatsapp")?.scrollIntoView({ behavior: "auto" });
    }
  }, [data]);

  return (
    <div>
      <div className="md:mb-6">
        <h1 className="sr-only md:not-sr-only md:text-title md:font-bold">Pengaturan</h1>
        <p className="hidden text-tinta-700 md:mt-1 md:block">
          Profil usaha, sambungan WhatsApp, dan akun.
        </p>
      </div>

      {galat ? (
        <ErrorState message={`Pengaturan belum bisa dimuat. ${galat.message}`} onRetry={muatUlang} />
      ) : memuat || !data ? (
        <LoadingState message="Memuat pengaturan usaha…" />
      ) : (
        <div className="grid gap-7 lg:grid-cols-12 lg:items-start lg:gap-10">
          <section
            id="sambungan-whatsapp"
            aria-labelledby="judul-sambungan"
            className="order-1 scroll-mt-6 lg:order-2 lg:col-span-5"
          >
            <h2 id="judul-sambungan" className="mb-3 text-section font-bold">
              Sambungan WhatsApp
            </h2>
            <div className="space-y-4 rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  aria-hidden="true"
                  className={
                    data.sambungan.whatsapp
                      ? "size-2.5 shrink-0 rounded-full bg-lunas"
                      : "size-2.5 shrink-0 rounded-full bg-gagal"
                  }
                />
                <span className="font-bold text-foreground">
                  {data.sambungan.whatsapp ? "Tersambung" : "Belum tersambung"}
                </span>
              </div>

              <div>
                <p className="text-caption text-tinta-700">Kontak CATHETEN</p>
                <p className="mt-0.5 wrap-anywhere text-lg font-bold text-foreground">
                  {data.nomorCatheten || "Belum dipasang"}
                </p>
              </div>

              <p className="text-tinta-700">
                {data.sambungan.whatsapp && data.nomorCatheten
                  ? "Teruskan chat pesanan ke kontak CATHETEN."
                  : "Pesanan tetap bisa ditambah lewat menu Tambah."}
              </p>

              <p className="text-tinta-700">
                Hanya pesan dari nomor pemilik yang dibaca. Pesan dari nomor lain diabaikan dan tidak disimpan.
              </p>
            </div>
          </section>

          <div className="order-2 space-y-7 lg:order-1 lg:col-span-7">
            <section
              aria-labelledby="judul-profil"
              className="rounded-2xl bg-card p-5 md:rounded-none md:bg-transparent md:p-0"
            >
              <h2 id="judul-profil" className="mb-4 text-section font-bold">
                Profil usaha
              </h2>
              <FormProfil awal={data} />
            </section>

            <section
              aria-labelledby="judul-akun"
              className="rounded-2xl bg-card p-5 md:rounded-none md:border-t md:border-border md:bg-transparent md:px-0 md:pt-6 md:pb-0"
            >
              <h2 id="judul-akun" className="mb-2 text-section font-bold">
                Akun
              </h2>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-tinta-700">
                  Masuk ke web memakai tautan dari bot. Ketik WEB ke kontak CATHETEN untuk tautan baru.
                  {data.demo ? " Sesi ini memakai data contoh." : ""}
                </p>
                <TombolKeluar className="w-full shrink-0 bg-gagal-bg px-4 text-gagal hover:bg-gagal/20 sm:w-auto" />
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
