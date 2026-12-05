"use client";

import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { PesananRingkas } from "@/lib/kontrak";
import { ChipBayar } from "./bersama";
import { isiPesanan, LABEL_CARA, LABEL_SUMBER } from "./logika";

const kepala = "h-10 px-3 font-semibold text-muted-foreground";
const sel = "px-3 py-2.5";

export function TabelPesanan({ baris }: { baris: PesananRingkas[] }) {
  return (
    <Table>
      <TableHeader className="[&_tr]:border-0">
        <TableRow className="border-0 bg-muted hover:bg-muted">
          <TableHead className={kepala}>Kirim</TableHead>
          <TableHead className={kepala}>Pelanggan</TableHead>
          <TableHead className={kepala}>Pesanan</TableHead>
          <TableHead className={`${kepala} text-right`}>Total</TableHead>
          <TableHead className={kepala}>Bayar</TableHead>
          <TableHead className={`${kepala} hidden xl:table-cell`}>Cara</TableHead>
          <TableHead className={`${kepala} hidden xl:table-cell`}>Asal</TableHead>
          <TableHead className={kepala}><span className="sr-only">Buka</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {baris.map((pesanan) => (
          <TableRow key={pesanan.id} className="duration-150 hover:bg-santan-50">
            <TableCell className={sel}>
              <span className="block font-semibold">{formatTanggal(pesanan.tanggalKirim)}</span>
              <span className="block text-muted-foreground">
                {pesanan.jamKirim ? formatJam(pesanan.jamKirim) : "Jam belum diisi"}
              </span>
            </TableCell>
            <TableCell className={`${sel} font-semibold whitespace-normal`}>{pesanan.namaTampil}</TableCell>
            <TableCell className={`${sel} whitespace-normal`}>{isiPesanan(pesanan.item)}</TableCell>
            <TableCell className={`${sel} text-right`}>{formatUang(pesanan.total)}</TableCell>
            <TableCell className={sel}><ChipBayar pesanan={pesanan} /></TableCell>
            <TableCell className={`${sel} hidden xl:table-cell`}>
              {pesanan.cara ? LABEL_CARA[pesanan.cara] : "Belum disebut"}
            </TableCell>
            <TableCell className={`${sel} hidden text-muted-foreground xl:table-cell`}>{LABEL_SUMBER[pesanan.sumber]}</TableCell>
            <TableCell className={`${sel} w-px`}>
              <Button asChild variant="ghost" size="icon-lg">
                <Link href={`/pesanan/${pesanan.id}`} aria-label={`Buka pesanan ${pesanan.namaTampil}`}>
                  <ChevronRight aria-hidden="true" strokeWidth={1.75} />
                </Link>
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function Paginasi({ hal, per, total, onHal, onPer }: {
  hal: number;
  per: number;
  total: number;
  onHal: (hal: number) => void;
  onPer: (per: number) => void;
}) {
  const jumlahHalaman = Math.max(1, Math.ceil(total / per));
  const tombol = [
    { label: "Halaman pertama", icon: ChevronsLeft, tujuan: 1, mati: hal <= 1 },
    { label: "Halaman sebelumnya", icon: ChevronLeft, tujuan: hal - 1, mati: hal <= 1 },
    { label: "Halaman berikutnya", icon: ChevronRight, tujuan: hal + 1, mati: hal >= jumlahHalaman },
    { label: "Halaman terakhir", icon: ChevronsRight, tujuan: jumlahHalaman, mati: hal >= jumlahHalaman },
  ];

  return (
    <div className="mt-4 flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
      <p role="status" className="mr-auto text-muted-foreground">
        Menampilkan {(hal - 1) * per + 1} sampai {Math.min(hal * per, total)} dari {total} pesanan
      </p>
      <label className="flex items-center gap-2 font-semibold">
        Baris per halaman
        <Select value={String(per)} onValueChange={(nilai) => onPer(Number(nilai))}>
          <SelectTrigger className="w-20 data-[size=default]:h-9">
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper">
            {[10, 20, 50].map((n) => (
              <SelectItem key={n} value={String(n)} className="h-9 cursor-pointer">{n}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </label>
      <p className="font-semibold">Halaman {hal} dari {jumlahHalaman}</p>
      <div className="flex gap-2">
        {tombol.map(({ label, icon: Icon, tujuan, mati }) => (
          <Button
            key={label}
            type="button"
            variant="ghost"
            size="icon-lg"
            aria-label={label}
            disabled={mati}
            onClick={() => onHal(tujuan)}
            className="bg-muted disabled:pointer-events-auto disabled:cursor-not-allowed"
          >
            <Icon aria-hidden="true" strokeWidth={1.75} />
          </Button>
        ))}
      </div>
    </div>
  );
}
