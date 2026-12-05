"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { formatJam, formatTanggal } from "@/lib/format";
import type { PesananRingkas } from "@/lib/kontrak";
import { ChipBayar, tombolKedua } from "./bersama";
import { isiPesanan, kelompokPerTanggal } from "./logika";

export function DaftarSeluler({ baris, total, memuat, onMuatLagi }: {
  baris: PesananRingkas[];
  total: number;
  memuat: boolean;
  onMuatLagi?: () => void;
}) {
  const kelompok = kelompokPerTanggal(baris);
  const masihAda = baris.length < total;

  return (
    <div className="grid gap-7">
      {kelompok.map(({ tanggal, baris: isi, totalBox }, urutan) => (
        <section key={tanggal} aria-labelledby={`tanggal-${tanggal}`}>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 id={`tanggal-${tanggal}`} className="text-section font-bold">{formatTanggal(tanggal)}</h2>
            {/* Kelompok terakhir bisa terpotong paginasi: jumlah box-nya belum tentu lengkap. */}
            {!(masihAda && urutan === kelompok.length - 1) && (
              <p className="text-caption text-muted-foreground">{totalBox} box</p>
            )}
          </div>
          <ul className="divide-y overflow-hidden rounded-2xl bg-card">
            {isi.map((pesanan) => (
              <li key={pesanan.id}>
                <Link
                  href={`/pesanan/${pesanan.id}`}
                  className="flex min-h-16 items-start gap-3 px-4 py-4 transition-colors duration-150 hover:bg-santan-50 focus-visible:-outline-offset-2 active:bg-accent"
                >
                  <span className="w-11 shrink-0 font-bold">
                    {pesanan.jamKirim ? formatJam(pesanan.jamKirim) : <span aria-label="Jam belum diisi">?</span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{pesanan.namaTampil}</span>
                    <span className="block text-caption text-muted-foreground wrap-anywhere">{isiPesanan(pesanan.item, " box")}</span>
                  </span>
                  <ChipBayar pesanan={pesanan} className="shrink-0 flex-col flex-nowrap items-end" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="text-center">
        <p role="status" className="text-caption text-muted-foreground">
          {memuat ? "Memuat pesanan berikutnya…" : `Menampilkan ${baris.length} dari ${total} pesanan`}
        </p>
        {masihAda && onMuatLagi && (
          <Button type="button" variant="ghost" disabled={memuat} className={`${tombolKedua} mt-3 w-full bg-card`} onClick={onMuatLagi}>
            Muat 10 lagi
          </Button>
        )}
      </div>
    </div>
  );
}
