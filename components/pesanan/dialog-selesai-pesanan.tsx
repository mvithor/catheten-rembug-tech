"use client";

import { CircleX, PackageCheck, Pencil } from "lucide-react";
import { useRef, useState } from "react";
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
import { formatUang } from "@/lib/format";
import type { PesananRingkas } from "@/lib/kontrak";
import { namaUntukKalimat } from "@/lib/ui/data/nama-draf";
import { tandaiSelesai } from "@/lib/ui/data/pesanan";
import { tombolKedua } from "./bersama";
import { RingkasanBatal } from "./dialog-batal-pesanan";

// Pola konfirmasi sama dengan Batalkan pesanan: 350px di HP, 420px di laptop.
const kelasDialog = "max-h-[calc(100dvh-2rem)] w-[calc(100%-2.5rem)] max-w-[350px] data-[size=default]:max-w-[350px] data-[size=sm]:max-w-[350px] overflow-y-auto rounded-2xl p-5 ring-0 shadow-popup md:data-[size=default]:max-w-[420px] data-open:animate-none data-closed:animate-none";
const kelasTombol = "h-touch w-full md:h-9 md:w-auto";

export const TEKS_UBAH_TERKUNCI = "Pesanan selesai tidak bisa diubah. Pembayaran tetap bisa dicatat.";

export const teksSisaSelesai = (sisa: number) => `Sisa ${formatUang(sisa)} tetap tercatat sebagai tagihan.`;

/**
 * Tombol Ubah untuk pesanan selesai: tetap terlihat dan nonaktif. Alasannya ditulis di badan halaman
 * (`AlasanUbahTerkunci`), bukan di bilah bawah yang melayang, agar tidak menutupi Riwayat di HP.
 */
export function UbahTerkunci({ idAlasan, className }: { idAlasan: string; className?: string }) {
  return (
    <Button type="button" variant="ghost" disabled aria-describedby={idAlasan} className={cn(tombolKedua, className)}>
      <Pencil aria-hidden="true" strokeWidth={1.75} /> Ubah pesanan
    </Button>
  );
}

export function AlasanUbahTerkunci({ id, className }: { id: string; className?: string }) {
  // Tanpa cn: tailwind-merge menganggap text-caption bentrok dengan warna teks.
  return <p id={id} className={["text-caption text-muted-foreground", className].filter(Boolean).join(" ")}>{TEKS_UBAH_TERKUNCI}</p>;
}

export function DialogSelesaiPesanan({ pesanan, menunggu, onTersimpan, className }: {
  pesanan: PesananRingkas;
  /** Detail sedang dimuat ulang atau galat: data di layar mungkin sudah usang. */
  menunggu: boolean;
  onTersimpan: () => void;
  className?: string;
}) {
  const [buka, setBuka] = useState(false);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const kunci = useRef(false);

  function gantiBuka(bukaBaru: boolean) {
    if (kunci.current) return;
    if (bukaBaru) setGalat("");
    setBuka(bukaBaru);
  }

  async function selesaikan() {
    if (kunci.current) return;
    kunci.current = true;
    setSibuk(true);
    setGalat("");
    try {
      const hasil = await tandaiSelesai(pesanan.id);
      setBuka(false);
      onTersimpan();
      const nama = namaUntukKalimat(pesanan.namaTampil);
      toast.success(nama ? `Pesanan ${nama} selesai.` : "Pesanan selesai.", {
        description: hasil.sisa > 0 ? teksSisaSelesai(hasil.sisa) : undefined,
      });
    } catch (sebab) {
      setGalat(sebab instanceof Error ? sebab.message : "Pesanan belum ditandai selesai. Coba lagi.");
    } finally {
      kunci.current = false;
      setSibuk(false);
    }
  }

  return (
    <AlertDialog open={buka} onOpenChange={gantiBuka}>
      <AlertDialogTrigger asChild>
        <Button type="button" disabled={menunggu} className={cn("h-touch gap-2 px-4 font-semibold md:h-9", className)}>
          <PackageCheck aria-hidden="true" strokeWidth={1.75} />Tandai selesai
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent className={kelasDialog} aria-busy={sibuk} onEscapeKeyDown={(event) => { if (sibuk) event.preventDefault(); }}>
        <div className="flex items-start gap-3">
          <PackageCheck aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-5 shrink-0 text-primary" />
          <div className="min-w-0">
            <AlertDialogTitle className="text-section font-bold wrap-anywhere">
              {`Pesanan ${namaUntukKalimat(pesanan.namaTampil) ?? "ini"} sudah selesai?`}
            </AlertDialogTitle>
            <AlertDialogDescription className="mt-1 text-tinta-700">
              Pesanan sudah diantar atau diambil. Setelah ini pesanan tidak bisa diubah atau dibatalkan, tetapi pembayaran tetap bisa dicatat.
            </AlertDialogDescription>
          </div>
        </div>
        <RingkasanBatal pesanan={{ ...pesanan, dibayar: 0 }} />
        {pesanan.sisa > 0 && <p className="text-tinta-700">{teksSisaSelesai(pesanan.sisa)}</p>}
        {galat && (
          <p role="alert" className="flex items-start gap-2 rounded-lg bg-gagal-bg p-3 text-gagal">
            <CircleX aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />{galat}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <AlertDialogCancel variant="secondary" className={kelasTombol} disabled={sibuk}>Kembali</AlertDialogCancel>
          <Button type="button" className={kelasTombol} disabled={sibuk} onClick={selesaikan}>
            {sibuk ? "Menyimpan…" : "Tandai selesai"}
          </Button>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
