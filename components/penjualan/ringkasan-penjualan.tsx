"use client";

import { Camera, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/dashboard/states";
import { DialogUnduhExcel } from "@/components/pesanan/dialog-unduh-excel";
import { TombolSegera } from "@/components/pesanan/bersama";
import { hariBulan } from "@/components/pesanan/logika";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useData } from "@/hooks/use-data";
import { formatTanggal, formatUang } from "@/lib/format";
import type { Penjualan } from "@/lib/kontrak";
import {
  belumDibayarLainnya,
  bulanBerjalan,
  geserBulan,
  muatPenjualan,
  PILIH_BULAN_TERSEDIA,
  rentangCepat,
} from "@/lib/ui/data";
import { GrafikBulanan } from "./grafik-bulanan";
import { bulanTahun, namaBulan } from "./logika";

const kartu = "rounded-2xl bg-card p-5 md:rounded-xl md:p-0";
const tautan = "inline-flex min-h-touch items-center font-bold underline underline-offset-4 md:min-h-0";

function PilihBulan({ bulan, onPilih }: { bulan: string; onPilih: (bulan: string) => void }) {
  const tombol = "size-touch bg-card disabled:pointer-events-auto disabled:cursor-not-allowed md:size-9 md:bg-muted";
  return (
    <div className="flex items-center justify-between gap-3">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label={PILIH_BULAN_TERSEDIA ? "Bulan sebelumnya" : "Bulan sebelumnya, segera"}
        disabled={!PILIH_BULAN_TERSEDIA}
        onClick={() => onPilih(geserBulan(bulan, -1))}
        className={tombol}
      >
        <ChevronLeft aria-hidden="true" strokeWidth={1.75} />
      </Button>
      <p className="min-w-24 text-center font-bold" aria-live="polite">{bulanTahun(bulan)}</p>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Bulan berikutnya"
        disabled={!PILIH_BULAN_TERSEDIA || bulan >= bulanBerjalan().bulan}
        onClick={() => onPilih(geserBulan(bulan, 1))}
        className={tombol}
      >
        <ChevronRight aria-hidden="true" strokeWidth={1.75} />
      </Button>
    </div>
  );
}

function Ringkasan({ data, bulan }: { data: Penjualan; bulan: string }) {
  const berjalan = bulan === bulanBerjalan().bulan;
  const label = "text-caption text-muted-foreground";
  const nilai = "text-card-title font-bold lg:text-title";

  return (
    <section aria-label="Ringkasan" className="grid grid-cols-2 gap-x-4 gap-y-4 rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted xl:grid-cols-[1.5fr_1fr_1fr_1fr]">
      <div className="col-span-2 border-b pb-4 xl:col-span-1 xl:border-0 xl:pb-0">
        <p className={label}>Penjualan {namaBulan(bulan)}{berjalan && `, per ${hariBulan(bulanBerjalan().tanggal)}`}</p>
        <p className="text-focus font-bold">{formatUang(data.penjualan)}</p>
        <p className={label}>{data.jumlahPesanan} pesanan, {data.jumlahBox} box</p>
      </div>
      <div>
        <p className={label}>Uang masuk</p>
        <p className={nilai}>{formatUang(data.uangMasuk)}</p>
        <p className={label}>DP dan pelunasan tercatat</p>
      </div>
      <div>
        <p className={label}>Belum dibayar</p>
        <p className={`${nilai} text-gagal`}>{formatUang(data.belumDibayar)}</p>
        {data.belumDibayar > 0 && <Link href="/pesanan" className={`${tautan} text-caption`}>Lihat di Pesanan</Link>}
      </div>
      <div className="col-span-2 xl:col-span-1">
        <p className={label}>{namaBulan(geserBulan(bulan, -1))}, sebulan penuh</p>
        <p className={nilai}>{formatUang(data.bulanLalu)}</p>
      </div>
    </section>
  );
}

function BelumDibayar({ data }: { data: Penjualan }) {
  const lainnya = belumDibayarLainnya(data);
  return (
    <section aria-labelledby="belum-dibayar" className={kartu}>
      <h2 id="belum-dibayar" className="mb-1 text-section font-bold">Belum dibayar terbesar</h2>
      {data.tagihanTerbesar.length === 0 ? (
        <p className="py-3 text-muted-foreground">Semua pesanan bulan ini sudah lunas.</p>
      ) : (
        <ul className="divide-y">
          {data.tagihanTerbesar.map((pesanan) => (
            <li key={pesanan.id}>
              <Link
                href={`/pesanan/${pesanan.id}`}
                className="flex min-h-16 items-center justify-between gap-3 py-3 transition-colors duration-150 hover:bg-santan-50 active:bg-accent"
              >
                <span className="min-w-0">
                  <span className="block font-bold break-words">{pesanan.namaTampil}</span>
                  <span className="block text-caption text-muted-foreground">kirim {formatTanggal(pesanan.tanggalKirim)}</span>
                </span>
                <span className="font-bold text-gagal">{formatUang(pesanan.sisa)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {lainnya > 0 && <p className="mt-3 text-caption text-muted-foreground">Pesanan lain, total {formatUang(lainnya)}</p>}
    </section>
  );
}

function MenuTerlaris({ menu, bulan }: { menu: Penjualan["menuTerlaris"]; bulan: string }) {
  const urut = [...menu].sort((a, b) => b.nilai - a.nilai);
  const tertinggi = Math.max(1, ...urut.map((m) => m.nilai));
  return (
    <section aria-labelledby="menu-terlaris" className="rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="menu-terlaris" className="text-section font-bold">Menu terlaris {namaBulan(bulan)}</h2>
        <p className="text-caption text-muted-foreground">menurut nilai</p>
      </div>
      {urut.length === 0 ? (
        <p className="text-muted-foreground">Belum ada menu terjual di bulan ini.</p>
      ) : (
        <ul className="grid gap-4">
          {urut.map((m) => (
            <li key={m.namaMenu}>
              <p className="flex justify-between gap-3">
                <span>{m.namaMenu} <span className="text-caption text-muted-foreground">{m.jumlah} box</span></span>
                <span className="font-bold">{formatUang(m.nilai)}</span>
              </p>
              <div aria-hidden="true" className="mt-1.5 h-2 rounded-full bg-background md:bg-card">
                <div className="h-2 rounded-full bg-input" style={{ width: `${(m.nilai / tertinggi) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function PelangganTerbesar({ pelanggan }: { pelanggan: Penjualan["pelangganTerbesar"] }) {
  const kepala = "h-10 px-3 font-semibold text-muted-foreground";
  return (
    <section aria-labelledby="pelanggan-terbesar" className={kartu}>
      <h2 id="pelanggan-terbesar" className="mb-3 text-section font-bold">Pelanggan dengan nilai terbesar</h2>
      {pelanggan.length === 0 ? (
        <p className="text-muted-foreground">Belum ada pelanggan di bulan ini.</p>
      ) : (
        <Table>
          <TableHeader className="[&_tr]:border-0">
            <TableRow className="border-0 bg-muted hover:bg-muted">
              <TableHead className={kepala}>Pelanggan</TableHead>
              <TableHead className={`${kepala} text-right`}>Pesanan</TableHead>
              <TableHead className={`${kepala} text-right`}>Nilai</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pelanggan.slice(0, 5).map((p) => (
              <TableRow key={p.nama} className="hover:bg-santan-50">
                <TableCell className="px-3 py-2.5 font-semibold whitespace-normal">{p.nama}</TableCell>
                <TableCell className="px-3 py-2.5 text-right">{p.pesanan}</TableCell>
                <TableCell className="px-3 py-2.5 text-right">{formatUang(p.nilai)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}

function Isi({ data, bulan }: { data: Penjualan; bulan: string }) {
  const [awal, akhir] = [data.grafik.at(0), data.grafik.at(-1)];
  const berjalan = bulan === bulanBerjalan().bulan;

  return (
    <div className="grid gap-7">
      <Ringkasan data={data} bulan={bulan} />
      <div className="grid gap-7 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] xl:items-start xl:gap-8">
        <section aria-labelledby="grafik" className={kartu}>
          <h2 id="grafik" className="text-section font-bold">
            Berapa penjualan per bulan{awal && akhir && `, ${namaBulan(awal.bulan)} sampai ${bulanTahun(akhir.bulan)}`}?
          </h2>
          <p className="mb-4 text-caption text-muted-foreground">
            {berjalan
              ? `${namaBulan(bulan)} masih berjalan, angka per ${hariBulan(bulanBerjalan().tanggal)}.`
              : "Nilai pesanan menurut bulan kirim."}
          </p>
          {data.grafik.length > 0
            ? <GrafikBulanan grafik={data.grafik} bulan={bulan} />
            : <p className="text-muted-foreground">Belum ada penjualan untuk digambar.</p>}
        </section>
        <BelumDibayar data={data} />
      </div>
      <div className="grid gap-7 xl:grid-cols-2 xl:items-start xl:gap-8">
        <MenuTerlaris menu={data.menuTerlaris} bulan={bulan} />
        <PelangganTerbesar pelanggan={data.pelangganTerbesar} />
      </div>
      <section aria-label="Biaya bahan" className="rounded-2xl bg-dp-bg p-5 md:flex md:items-center md:justify-between md:gap-4 md:rounded-xl">
        <p className="text-dp">
          <strong>Biaya bahan belum dihitung.</strong> CATHETEN baru mencatat pesanan, belum mencatat belanja bahan.
          Rencananya belanja dicatat dari foto nota.
        </p>
        <TombolSegera className="mt-4 w-full shrink-0 md:mt-0 md:w-auto">
          <Camera aria-hidden="true" strokeWidth={1.75} />
          Catat belanja
        </TombolSegera>
      </section>
    </div>
  );
}

export function RingkasanPenjualan() {
  const [bulan, setBulan] = useState(() => bulanBerjalan().bulan);
  const { data, galat, memuat, muatUlang } = useData((signal) => muatPenjualan(bulan, signal), { kunci: bulan });
  const rentang = rentangCepat("bulan_ini", `${bulan}-01`);

  return (
    <>
      <div className="mb-7 flex flex-col gap-4 md:mb-5 md:flex-row md:flex-wrap md:items-start md:justify-between">
        <div>
          <PageTitle>Penjualan</PageTitle>
          <p className="text-muted-foreground md:-mt-3">Dihitung dari pesanan yang disetujui.</p>
          {!PILIH_BULAN_TERSEDIA && <p className="text-caption text-muted-foreground">Pilihan bulan lain: Segera.</p>}
        </div>
        <div className="flex flex-col gap-3 md:flex-row md:items-center">
          <PilihBulan bulan={bulan} onPilih={setBulan} />
          <DialogUnduhExcel key={bulan} awal={rentang} />
        </div>
      </div>

      {galat ? (
        <ErrorState message={`Penjualan belum bisa dimuat. ${galat.message}`} onRetry={() => muatUlang()} />
      ) : memuat || data === undefined ? (
        <LoadingState message="Menghitung penjualan…" />
      ) : data === null || data.jumlahPesanan === 0 ? (
        <EmptyState
          title={`Belum ada penjualan ${bulanTahun(bulan)}`}
          description="Belum ada pesanan disetujui dengan tanggal kirim di bulan itu."
          action={<Button asChild className="h-touch px-4 font-semibold md:h-9"><Link href="/pesanan">Lihat daftar pesanan</Link></Button>}
        />
      ) : (
        <Isi data={data} bulan={bulan} />
      )}
    </>
  );
}
