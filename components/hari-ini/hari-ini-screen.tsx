"use client";

import { CalendarDays, ChevronRight, Copy, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { OwnerAvatar } from "@/components/dashboard/shell";
import { Wordmark } from "@/components/dashboard/wordmark";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useData } from "@/hooks/use-data";
import { INTERVAL_HARIAN_MS, usePerubahanHarian } from "@/hooks/use-harian";
import type { HariIni, PesananRingkas } from "@/lib/kontrak";
import { ambilHariIni, ambilTeksTagihan, geserTanggal, HARIAN_MEMAKAI_CONTOH } from "@/lib/ui/data/harian";
import { waktuWib } from "@/lib/ui/data/pesanan";
import { formatJam, formatTanggal } from "@/lib/ui/format";
import { AlatDapur, DaftarMasak, JadwalHarian, PembayaranHarian, PerubahanHarian } from "./panel-harian";
import { PitaHari } from "./pita-hari";

async function salinTagihan(pesanan: PesananRingkas) {
  try {
    const teks = await ambilTeksTagihan(pesanan);
    await navigator.clipboard.writeText(teks);
    toast.success("Teks tagihan disalin", { description: "Tempel teks di chat pelanggan." });
  } catch {
    toast.error("Teks tagihan belum tersalin", {
      description: "Periksa izin papan klip di browser.",
      action: { label: "Coba lagi", onClick: () => void salinTagihan(pesanan) },
    });
  }
}

function PerluTindakan({ data, gantiTanggal }: { data: HariIni; gantiTanggal: (tanggal: string) => void }) {
  const cek = data.perluTindakan.filter(({ jenis }) => jenis === "cek");
  const lainnya = data.perluTindakan.filter(({ jenis }) => jenis !== "cek");
  const jumlah = lainnya.length + Number(cek.length > 0);
  const besok = geserTanggal(data.tanggal, 1);
  return (
    <section aria-labelledby="judul-tindakan">
      <div className="mb-3 flex justify-between gap-3">
        <h2 id="judul-tindakan" className="text-section font-bold">Perlu tindakan</h2>
        <span className="text-caption text-muted-foreground">{jumlah} hal</span>
      </div>
      {jumlah === 0 ? (
        <div className="rounded-2xl bg-card p-5 text-muted-foreground md:rounded-xl md:bg-muted">
          Tidak ada pesanan atau tagihan yang perlu ditangani.
        </div>
      ) : (
        <ul className="divide-y rounded-2xl bg-card md:rounded-xl md:bg-muted">
          {cek.length > 0 && (
            <li className="grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2">
              <div className="relative min-w-0 pl-4">
                <span aria-hidden="true" className="absolute top-2 left-0 size-2 rounded-full bg-perlu-cek" />
                <p className="font-bold">{cek.length} pesanan perlu dicek</p>
                <p className="text-caption text-muted-foreground">
                  {cek.length <= 3 ? cek.map(({ judul }) => judul.replace(/^Cek (?:pesanan|perubahan|pembatalan|pembayaran) /, "")).join(", ") : "Buka antrean untuk memeriksa pesanan."}
                </p>
              </div>
              <Button asChild className="h-touch min-w-touch bg-transparent px-2 text-primary hover:bg-accent md:h-9 md:bg-primary md:px-3 md:text-primary-foreground md:hover:bg-zaitun-800">
                <Link href="/cek">
                  <ChevronRight aria-hidden="true" className="md:hidden" />
                  <span className="sr-only md:not-sr-only">Cek sekarang</span>
                </Link>
              </Button>
            </li>
          )}
          {lainnya.map((baris) => {
            const { orderId, judul, keterangan } = baris;
            const pesanan = data.jadwal.find(({ id }) => id === orderId);
            const status = pesanan?.statusBayar;
            return (
              <li key={orderId ?? baris.jenis} className="grid min-h-[4.25rem] grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2">
                <div className="relative min-w-0 pl-4">
                  <span aria-hidden="true" className={cn("absolute top-2 left-0 size-2 rounded-full", {
                    "bg-dp": status === "dp", "bg-gagal": status === "belum_bayar", "bg-tinta-700": !status,
                  })} />
                  <p className="font-bold wrap-anywhere">{judul}</p>
                  <p className="text-caption text-muted-foreground">{keterangan}</p>
                </div>
                {pesanan ? (
                  <Button type="button" variant="secondary" className="h-touch min-w-touch bg-transparent px-2 md:h-9 md:bg-secondary md:px-3" onClick={() => void salinTagihan(pesanan)}>
                    <Copy aria-hidden="true" /> <span className="sr-only md:not-sr-only">Salin teks tagihan</span>
                  </Button>
                ) : baris.jenis === "besok" ? (
                  <Button type="button" variant="ghost" className="h-touch min-w-touch px-2 md:h-9 md:px-3" onClick={() => gantiTanggal(besok)}>
                    <CalendarDays aria-hidden="true" /> <span className="sr-only md:not-sr-only">Lihat {formatTanggal(besok).split(",")[0]}</span>
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function HariIniScreen() {
  const [pilihan, setPilihan] = useState<{ tanggal: string; hariIni: string }>();
  const tanggal = pilihan?.tanggal;
  const { data, memuat, galat, muatUlang } = useData(
    (signal) => ambilHariIni(tanggal, signal),
    { kunci: tanggal ?? "hari-ini", segarkanMs: INTERVAL_HARIAN_MS },
  );
  usePerubahanHarian(muatUlang);
  const hari = data?.tanggal ?? tanggal;
  const judul = hari ? formatTanggal(hari) : "Hari ini";
  const sekarang = waktuWib(new Date().toISOString());
  const hariIni = pilihan?.hariIni ?? data?.tanggal;
  const pertama = data?.jadwal.find(({ cara, jamKirim }) => cara === "diantar" && jamKirim);
  const berikutnya = hari && hariIni && hari >= hariIni ? data?.jadwal.find(({ status, jamKirim }) =>
    status === "aktif" && jamKirim && (HARIAN_MEMAKAI_CONTOH || hari > hariIni || jamKirim >= sekarang.jam),
  ) : undefined;
  const jumlahBox = data?.daftarMasak.reduce((total, item) => total + item.jumlah, 0);

  function gantiTanggal(tanggal: string) {
    if (hariIni) setPilihan(tanggal === hariIni ? undefined : { tanggal, hariIni });
  }

  return (
    <div className="hari-screen grid gap-7 md:gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Wordmark className="mb-1 w-22 md:hidden print:hidden" />
          <h1 className="hari-judul text-mobile-title font-bold md:text-title">{judul}</h1>
          {HARIAN_MEMAKAI_CONTOH && <p className="text-caption text-muted-foreground md:hidden">Dapur Bu Sari · Data contoh</p>}
          {data && (
            <p className="hidden text-muted-foreground md:block">
              {data.jadwal.length > 0
                ? <>{data.jadwal.length} pesanan disetujui, {jumlahBox} box.{pertama?.jamKirim && <> Kirim pertama {formatJam(pertama.jamKirim)}{pertama.alamat ? " ke " + pertama.alamat : ""}.</>}</>
                : "Belum ada pesanan disetujui untuk tanggal ini."}
            </p>
          )}
        </div>
        {HARIAN_MEMAKAI_CONTOH && <div className="md:hidden print:hidden"><OwnerAvatar /></div>}
        {data && data.jadwal.length > 0 && <AlatDapur tanggal={data.tanggal} className="hidden flex-wrap gap-2 md:flex print:hidden" />}
      </header>
      {memuat && (
        <LoadingState className="bg-transparent p-0 md:bg-transparent md:p-0" message={hari ? "Memuat jadwal " + judul + "…" : "Memuat jadwal…"}>
          <div className="grid grid-cols-4 gap-2 md:max-w-md">
            {[0, 1, 2, 3].map((posisi) => <Skeleton key={posisi} className="h-16 animate-none rounded-tab bg-card md:bg-muted" />)}
          </div>
          <div className="mt-7 grid gap-3 rounded-2xl bg-card p-5 md:bg-muted">
            <Skeleton className="h-3 w-32 animate-none bg-secondary md:bg-card" />
            <Skeleton className="h-8 w-40 animate-none bg-secondary md:bg-card" />
            <Skeleton className="h-3 w-4/5 animate-none bg-secondary md:bg-card" />
          </div>
          <div className="mt-7 grid gap-3 rounded-2xl bg-card p-5 md:bg-muted">
            <Skeleton className="h-3 w-3/5 animate-none bg-secondary md:bg-card" />
            <Skeleton className="h-3 w-2/5 animate-none bg-secondary md:bg-card" />
          </div>
        </LoadingState>
      )}
      {galat && <ErrorState message="Jadwal belum bisa dimuat. Periksa sambungan lalu coba lagi." onRetry={muatUlang} />}
      {galat && data?.daftarMasak.length ? (
        <>
          <p className="text-muted-foreground">Daftar masak terakhir yang dimuat</p>
          <DaftarMasak daftar={data.daftarMasak} />
        </>
      ) : null}
      {!galat && data && hariIni && (
        <>
          <PitaHari pita={data.pita} tanggal={data.tanggal} hariIni={hariIni} gantiTanggal={gantiTanggal} />
          {data.jadwal.length === 0 ? (
            <div className="grid gap-7">
              <div className="text-center [&>div]:py-10 [&_p]:mx-auto">
                <EmptyState title={"Belum ada pesanan untuk " + judul} description="Teruskan pesan pelanggan ke kontak CATHETEN. Pesanan muncul di jadwal setelah disetujui."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button asChild variant="secondary" className="h-touch md:h-9">
                        <Link href="/cek">Buka Perlu dicek</Link>
                      </Button>
                      {HARIAN_MEMAKAI_CONTOH ? (
                        <Button asChild variant="ghost" className="h-touch md:h-9">
                          <Link href="/tambah"><Plus aria-hidden="true" /> Tambah dari web</Link>
                        </Button>
                      ) : (
                        <Button type="button" variant="ghost" disabled className="h-touch md:h-9">
                          <Plus aria-hidden="true" /> Tambah dari web · Segera
                        </Button>
                      )}
                    </div>
                  }
                />
              </div>
              {data.perluTindakan.length > 0 && <PerluTindakan data={data} gantiTanggal={gantiTanggal} />}
            </div>
          ) : (
            <div className="grid items-start gap-7 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:gap-6">
              <div className="contents xl:grid xl:gap-6">
                <PerluTindakan data={data} gantiTanggal={gantiTanggal} />
                <div className="order-2 xl:order-none"><JadwalHarian jadwal={data.jadwal} berikutnyaId={berikutnya?.id} /></div>
              </div>
              <div className="contents xl:grid xl:gap-4">
                <div className="order-1 xl:order-none"><DaftarMasak daftar={data.daftarMasak} tanggalAlat={data.tanggal} /></div>
                <div className="order-3 xl:order-none"><PembayaranHarian pembayaran={data.pembayaran} /></div>
                <div className="order-4 xl:order-none"><PerubahanHarian perubahan={data.perubahan} /></div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
