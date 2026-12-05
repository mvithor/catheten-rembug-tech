"use client";

import { LogOut } from "lucide-react";
import { useCallback, useEffect } from "react";
import { ErrorState, LoadingState } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useData } from "@/hooks/use-data";
import { ambilPengaturan } from "@/lib/ui/data/usaha";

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
        <ErrorState message={galat.message} onRetry={muatUlang} />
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
                <span className="text-caption text-tinta-700">
                  {data.sambungan.whatsapp
                    ? "Siap menerima terusan pesanan"
                    : "Periksa sambungan WhatsApp akun"}
                </span>
              </div>

              <div>
                <p className="text-caption text-tinta-700">Kontak CATHETEN</p>
                <p className="mt-0.5 text-lg font-bold text-foreground">[NOMOR CATHETEN]</p>
              </div>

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
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="pengaturan-nama-usaha" className="font-semibold text-foreground">
                    Nama usaha
                  </Label>
                  <Input
                    id="pengaturan-nama-usaha"
                    value={data.namaUsaha}
                    readOnly
                    className="h-touch rounded-lg border-input bg-card text-base text-foreground md:h-10 md:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pengaturan-nama-pemilik" className="font-semibold text-foreground">
                    Nama pemilik
                  </Label>
                  <Input
                    id="pengaturan-nama-pemilik"
                    value={data.namaPemilik}
                    readOnly
                    className="h-touch rounded-lg border-input bg-card text-base text-foreground md:h-10 md:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pengaturan-nomor-pemilik" className="font-semibold text-foreground">
                    Nomor WhatsApp pemilik
                  </Label>
                  <Input
                    id="pengaturan-nomor-pemilik"
                    value="[NOMOR PEMILIK]"
                    readOnly
                    className="h-touch rounded-lg border-input bg-card text-base text-foreground md:h-10 md:text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pengaturan-kota" className="font-semibold text-foreground">
                    Kota
                  </Label>
                  <Input
                    id="pengaturan-kota"
                    value={data.kota ?? ""}
                    placeholder="Belum diisi"
                    readOnly
                    className="h-touch rounded-lg border-input bg-card text-base text-foreground md:h-10 md:text-sm"
                  />
                </div>
              </div>
              <p className="mt-3 text-caption text-tinta-700">
                Nomor WhatsApp pemilik juga menjadi identitas akun.
              </p>
              {/* TODO(FE-5): sambungkan ke PATCH /api/web/pengaturan saat pengubahan profil tersedia. */}
              <Button
                type="button"
                disabled
                className="mt-4 h-touch w-full gap-2 bg-muted px-4 font-semibold text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 sm:w-auto md:h-10"
              >
                <span>Simpan perubahan</span>
                <span className="rounded-sm bg-card px-1.5 py-0.5 text-xs font-semibold text-tinta-500">
                  Segera
                </span>
              </Button>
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
                {/* TODO(FE-5): sambungkan ke aksi keluar sesi setelah rute masuk dan keluar selesai. */}
                <Button
                  type="button"
                  disabled
                  className="h-touch w-full shrink-0 gap-2 bg-gagal-bg px-4 font-semibold text-gagal disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 sm:w-auto md:h-10"
                >
                  <LogOut className="size-4" aria-hidden="true" strokeWidth={1.75} />
                  <span>Keluar</span>
                  <span className="rounded-sm bg-card px-1.5 py-0.5 text-xs font-semibold text-gagal">
                    Segera
                  </span>
                </Button>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
