"use client";

import { CalendarDays, Copy, Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { OwnerAvatar } from "@/components/dashboard/shell";
import { Wordmark } from "@/components/dashboard/wordmark";
import { Button } from "@/components/ui/button";
import { useData } from "@/hooks/use-data";
import { usePerubahanHarian } from "@/hooks/use-harian";
import type { HariIni } from "@/lib/kontrak";
import { ambilHariIni, ambilTeksTagihan, geserTanggal, tanggalDemo } from "@/lib/ui/data/harian";
import { formatJam, formatTanggal } from "@/lib/ui/format";
import { AlatDapur, DaftarMasak, JadwalHarian, PembayaranHarian, PerubahanHarian } from "./panel-harian";
import { PitaHari } from "./pita-hari";

async function salinTagihan(orderId: string) {
  try {
    const teks = await ambilTeksTagihan(orderId);
    await navigator.clipboard.writeText(teks);
    toast.success("Teks tagihan disalin", { description: "Tempel teks di chat pelanggan." });
  } catch {
    toast.error("Teks tagihan belum tersalin", {
      description: "Periksa izin papan klip di browser.",
      action: { label: "Coba lagi", onClick: () => void salinTagihan(orderId) },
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
            <li className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
              <div className="relative min-w-0 pl-4">
                <span aria-hidden="true" className="absolute top-2 left-0 size-2 rounded-full bg-perlu-cek" />
                <p className="font-bold">{cek.length} pesanan perlu dicek</p>
                <p className="text-caption text-muted-foreground">{cek.map(({ judul }) => judul.replace(/^Cek pesanan /, "")).join(" dan ")}</p>
              </div>
              <Button asChild className="h-touch sm:justify-self-end md:h-9">
                <Link href="/cek">Cek sekarang</Link>
              </Button>
            </li>
          )}
          {lainnya.map((baris) => {
            const { orderId, judul, keterangan } = baris;
            const status = data.jadwal.find(({ id }) => id === orderId)?.statusBayar;
            return (
              <li key={orderId ?? baris.jenis} className="grid items-center gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto]">
                <div className="relative min-w-0 pl-4">
                  <span aria-hidden="true" className={cn("absolute top-2 left-0 size-2 rounded-full", {
                    "bg-dp": status === "dp", "bg-gagal": status === "belum_bayar", "bg-tinta-700": !status,
                  })} />
                  <p className="font-bold wrap-anywhere">{judul}</p>
                  <p className="text-caption text-muted-foreground">{keterangan}</p>
                </div>
                {orderId ? (
                  <Button type="button" variant="secondary" className="h-touch sm:justify-self-end md:h-9" onClick={() => void salinTagihan(orderId)}>
                    <Copy aria-hidden="true" /> Salin teks tagihan
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" className="h-touch sm:justify-self-end md:h-9" onClick={() => gantiTanggal(besok)}>
                    <CalendarDays aria-hidden="true" /> Lihat {formatTanggal(besok).split(",")[0]}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function HariIniScreen() {
  const [tanggal, gantiTanggal] = useState(tanggalDemo);
  const { data, memuat, galat, muatUlang } = useData(
    (signal) => ambilHariIni(tanggal, signal),
    { kunci: tanggal },
  );
  usePerubahanHarian(muatUlang);
  const hari = formatTanggal(tanggal);
  const pertama = data?.jadwal.find(({ cara, jamKirim }) => cara === "diantar" && jamKirim);
  const jumlahBox = data?.daftarMasak.reduce((total, item) => total + item.jumlah, 0);

  return (
    <div className="hari-screen grid gap-7 md:gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Wordmark className="mb-1 w-22 md:hidden print:hidden" />
          <h1 className="hari-judul text-mobile-title font-bold md:text-title">{hari}</h1>
          <p className="text-caption text-muted-foreground md:hidden">Dapur Bu Sari · Data contoh</p>
          {data && (
            <p className="hidden text-muted-foreground md:block">
              {data.jadwal.length > 0
                ? <>{data.jadwal.length} pesanan disetujui, {jumlahBox} box.{pertama?.jamKirim && <> Kirim pertama {formatJam(pertama.jamKirim)}{pertama.alamat ? " ke " + pertama.alamat : ""}.</>}</>
                : "Belum ada pesanan disetujui untuk tanggal ini."}
            </p>
          )}
        </div>
        <div className="md:hidden print:hidden"><OwnerAvatar /></div>
        {data && data.jadwal.length > 0 && <AlatDapur className="hidden flex-wrap gap-2 md:flex print:hidden" />}
      </header>
      {memuat && <LoadingState message={"Memuat jadwal " + hari + "…"} />}
      {galat && <ErrorState message="Jadwal belum bisa dimuat. Periksa sambungan lalu coba lagi." onRetry={muatUlang} />}
      {galat && data?.daftarMasak.length ? (
        <>
          <p className="text-muted-foreground">Daftar masak terakhir yang dimuat</p>
          <DaftarMasak daftar={data.daftarMasak} />
        </>
      ) : null}
      {!galat && data && (
        <>
          <PitaHari pita={data.pita} tanggal={tanggal} gantiTanggal={gantiTanggal} />
          {data.jadwal.length === 0 ? (
            <div className="grid gap-7">
              <div className="text-center [&>div]:py-10 [&_p]:mx-auto">
                <EmptyState title={"Belum ada pesanan untuk " + hari} description="Teruskan pesan pelanggan ke kontak CATHETEN. Pesanan muncul di jadwal setelah disetujui."
                  action={
                    <div className="flex flex-wrap justify-center gap-2">
                      <Button asChild variant="secondary" className="h-touch md:h-9">
                        <Link href="/cek">Buka Perlu dicek</Link>
                      </Button>
                      <Button type="button" variant="ghost" disabled className="h-touch md:h-9">
                        <Plus aria-hidden="true" /> Tambah dari web · Segera
                      </Button>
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
                <div className="order-2 xl:order-none"><JadwalHarian jadwal={data.jadwal} /></div>
              </div>
              <div className="contents xl:grid xl:gap-4">
                <div className="order-1 xl:order-none"><DaftarMasak daftar={data.daftarMasak} alat /></div>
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
