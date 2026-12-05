"use client";

import { Ban, Contrast, X } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "cn";
import { StatusChip } from "@/components/dashboard/status-chip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { formatUang } from "@/lib/format";
import type { PesananRingkas } from "@/lib/kontrak";

export const tombolKedua =
  "h-touch gap-2 bg-background px-4 font-semibold text-foreground hover:bg-accent active:bg-accent md:h-9";
export const tombolUtama = "h-touch gap-2 px-4 font-semibold md:h-9";

/** Aksi yang belum dibangun: nonaktif, tetap terbaca, berlabel "Segera". */
export function TombolSegera({ children, className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      variant="ghost"
      disabled
      className={cn(
        "h-auto min-h-touch gap-2 bg-muted px-4 py-1.5 font-semibold whitespace-normal text-muted-foreground disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 disabled:hover:bg-muted md:min-h-9",
        className,
      )}
      {...props}
    >
      {children}
      <span className="rounded-sm bg-card px-1.5 text-xs font-normal">Segera</span>
    </Button>
  );
}

/**
 * Pesanan batal tidak punya tagihan: chip "Dibatalkan" menggantikan status bayar.
 * Pesanan selesai tetap menampilkan status bayar, ditambah chip "Selesai".
 */
export function ChipBayar({ pesanan, className }: { pesanan: PesananRingkas; className?: string }) {
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)}>
      {pesanan.status === "batal" ? <ChipStatusPesanan status="batal" /> : pesanan.statusBayar === "dp" ? (
        <Badge className="h-auto rounded-sm border-0 bg-dp-bg px-2 py-0.5 font-semibold text-dp md:text-caption">
          <Contrast aria-hidden="true" strokeWidth={1.75} /> DP {formatUang(pesanan.dibayar)}
        </Badge>
      ) : <StatusChip status={pesanan.statusBayar} />}
      {pesanan.status === "selesai" && <StatusChip status="selesai" />}
    </span>
  );
}

export function ChipStatusPesanan({ status }: { status: PesananRingkas["status"] }) {
  if (status === "selesai") return <StatusChip status="selesai" />;
  if (status !== "batal") return <StatusChip status="disetujui" />;
  return (
    <Badge className="h-auto rounded-sm border-0 bg-ditolak-bg px-2 py-0.5 font-semibold text-ditolak md:text-caption">
      <Ban aria-hidden="true" strokeWidth={1.75} />
      Dibatalkan
    </Badge>
  );
}

const tombolTutup = (
  <Button type="button" variant="ghost" size="icon" aria-label="Tutup" className="size-touch shrink-0 md:size-9">
    <X className="size-5" aria-hidden="true" strokeWidth={1.75} />
  </Button>
);

/** Dialog di desktop, lembar dari bawah di seluler. */
export function JendelaKerja({ open, onOpenChange, pemicu, judul, keterangan, children, kaki, samping = false }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pemicu: ReactNode;
  judul: string;
  keterangan: string;
  children: ReactNode;
  kaki: ReactNode;
  samping?: boolean;
}) {
  const mobile = useIsMobile();
  const kakiBaris = <div className="flex shrink-0 flex-wrap justify-end gap-2 border-t px-5 py-4">{kaki}</div>;
  const isi = <div className="min-h-0 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>;

  if (mobile) {
    return (
      <Drawer open={open} onOpenChange={onOpenChange} autoFocus>
        <DrawerTrigger asChild>{pemicu}</DrawerTrigger>
        <DrawerContent
          overlayClassName="bg-(--scrim) supports-backdrop-filter:backdrop-blur-none"
          className="shadow-popup data-[vaul-drawer-direction=bottom]:max-h-[92dvh] data-[vaul-drawer-direction=bottom]:rounded-t-2xl data-[vaul-drawer-direction=bottom]:border-0"
        >
          <div className="flex items-start gap-3 px-5 pt-3">
            <div className="min-w-0 flex-1 pt-2">
              <DrawerTitle className="text-card-title font-bold">{judul}</DrawerTitle>
              <DrawerDescription className="text-caption">{keterangan}</DrawerDescription>
            </div>
            <DrawerClose asChild>{tombolTutup}</DrawerClose>
          </div>
          {isi}
          {kakiBaris}
        </DrawerContent>
      </Drawer>
    );
  }

  const Jendela = samping ? Sheet : Dialog;
  const Panel = samping ? SheetContent : DialogContent;
  return (
    <Jendela open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{pemicu}</DialogTrigger>
      <Panel
        showCloseButton={false}
        className={cn("flex flex-col gap-0 p-0 shadow-popup ring-0 motion-reduce:animate-none",
          samping ? "border-0 data-[side=right]:w-full data-[side=right]:sm:max-w-[32.5rem]" : "max-h-[90dvh] rounded-2xl sm:max-w-md")}
      >
        <div className="flex items-start gap-3 px-5 pt-5">
          <div className="min-w-0 flex-1">
            <DialogTitle className="text-card-title leading-snug font-bold">{judul}</DialogTitle>
            <DialogDescription className="mt-1 text-caption">{keterangan}</DialogDescription>
          </div>
          <DialogClose asChild>{tombolTutup}</DialogClose>
        </div>
        {isi}
        {samping ? <div className="mt-auto">{kakiBaris}</div> : kakiBaris}
      </Panel>
    </Jendela>
  );
}
