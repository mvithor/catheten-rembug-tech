"use client";

import { Ban, CircleX, TriangleAlert } from "lucide-react";
import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { cn } from "cn";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import { MAKS_ALASAN_BATAL, type PesananRingkas } from "@/lib/kontrak";
import { namaUntukKalimat, tanyaPesanan } from "@/lib/ui/data/nama-draf";
import { batalkanPesanan } from "@/lib/ui/data/pesanan";
import { isiPesanan } from "./logika";

// Pola konfirmasi DESIGN.md: 350px di HP dengan tombol bertumpuk (utama di atas), 420px di laptop.
const kelasDialog = "max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] max-w-[350px] data-[size=default]:max-w-[350px] data-[size=sm]:max-w-[350px] overflow-y-auto rounded-2xl p-5 ring-0 shadow-popup md:data-[size=default]:max-w-[420px] data-open:animate-none data-closed:animate-none";
const kelasTombol = "h-touch w-full md:h-9 md:w-auto";
const kelasBahaya = "bg-gagal text-white hover:bg-gagal/90";

export const teksPengembalian = (dibayar: number) =>
  `Sudah dibayar ${formatUang(dibayar)}. Kembalikan ke pelanggan di luar aplikasi.`;

/** Pengingat tetap di detail pesanan yang sudah batal. */
export const teksPengingatBatal = (dibayar: number) =>
  `Sudah dibayar ${formatUang(dibayar)}. Kembalikan ke pelanggan.`;

/** Isi dialog yang tidak bergantung pada portal, supaya bisa diuji tanpa DOM. */
export function RingkasanBatal({ pesanan }: { pesanan: PesananRingkas }) {
  const waktu = [formatTanggal(pesanan.tanggalKirim), pesanan.jamKirim && formatJam(pesanan.jamKirim)]
    .filter(Boolean).join(", ");
  return (
    <>
      <dl className="grid gap-1 rounded-xl bg-muted p-4">
        <div>
          <dt className="sr-only">Kirim</dt>
          <dd className="font-semibold">{waktu}</dd>
        </div>
        <div>
          <dt className="sr-only">Isi pesanan</dt>
          <dd className="wrap-anywhere text-tinta-700">{isiPesanan(pesanan.item, " box")}</dd>
        </div>
        <div className="flex justify-between gap-3 pt-1">
          <dt className="text-tinta-700">Total</dt>
          <dd className="font-semibold tabular-nums">{formatUang(pesanan.total)}</dd>
        </div>
      </dl>
      {pesanan.dibayar > 0 && (
        <p className="flex items-start gap-2 rounded-lg bg-perlu-cek-bg p-3 text-perlu-cek">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          {teksPengembalian(pesanan.dibayar)}
        </p>
      )}
    </>
  );
}

export function DialogBatalPesanan({ pesanan, menunggu, onTersimpan, className }: {
  pesanan: PesananRingkas;
  /** Detail sedang dimuat ulang atau galat: data di layar mungkin sudah usang. */
  menunggu: boolean;
  onTersimpan: () => void;
  className?: string;
}) {
  const id = useId();
  const [buka, setBuka] = useState(false);
  const [alasan, setAlasan] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const kunci = useRef(false);

  function gantiBuka(bukaBaru: boolean) {
    if (kunci.current) return;
    if (bukaBaru) {
      setAlasan("");
      setGalat("");
    }
    setBuka(bukaBaru);
  }

  async function batalkan() {
    if (kunci.current) return;
    kunci.current = true;
    setSibuk(true);
    setGalat("");
    try {
      const hasil = await batalkanPesanan(pesanan.id, alasan);
      setBuka(false);
      onTersimpan();
      const nama = namaUntukKalimat(pesanan.namaTampil);
      toast.success(nama ? `Pesanan ${nama} dibatalkan.` : "Pesanan dibatalkan.", {
        description: hasil.perluDikembalikan > 0 ? teksPengembalian(hasil.perluDikembalikan) : undefined,
      });
    } catch (sebab) {
      setGalat(sebab instanceof Error ? sebab.message : "Pesanan belum dibatalkan. Coba lagi.");
    } finally {
      kunci.current = false;
      setSibuk(false);
    }
  }

  return (
    <AlertDialog open={buka} onOpenChange={gantiBuka}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="ghost" disabled={menunggu}
          className={cn("h-touch gap-2 bg-gagal-bg px-4 font-semibold text-gagal hover:bg-gagal/15 hover:text-gagal md:h-9", className)}>
          <Ban aria-hidden="true" strokeWidth={1.75} />Batalkan pesanan
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={kelasDialog} aria-busy={sibuk} onEscapeKeyDown={(event) => { if (sibuk) event.preventDefault(); }}>
        <div className="flex items-start gap-3">
          <Ban aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-5 shrink-0 text-gagal" />
          <div className="min-w-0">
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">
              {tanyaPesanan("Batalkan", pesanan.namaTampil)}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700">
              Pesanan keluar dari jadwal, daftar masak, dan tagihan. Pembatalan tidak bisa diurungkan.
            </AlertDialogDescription>
          </div>
        </div>
        <RingkasanBatal pesanan={pesanan} />
        <div className="grid gap-2">
          <Label htmlFor={id}>Alasan <span className="font-normal text-muted-foreground">(tidak wajib)</span></Label>
          <Input id={id} value={alasan} maxLength={MAKS_ALASAN_BATAL} disabled={sibuk}
            className="h-touch border-input bg-card text-base md:h-10 md:text-sm"
            placeholder="Contoh: acara diundur"
            onChange={(event) => setAlasan(event.target.value)} />
        </div>
        {galat && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-gagal-bg p-3 text-gagal">
            <CircleX aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />{galat}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <AlertDialogCancel variant="secondary" className={kelasTombol} disabled={sibuk}>Kembali</AlertDialogCancel>
          <Button type="button" className={cn(kelasTombol, kelasBahaya)} disabled={sibuk} onClick={batalkan}>
            {sibuk ? "Membatalkan…" : "Batalkan pesanan"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
