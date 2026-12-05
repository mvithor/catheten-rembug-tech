"use client";

import { CalendarDays, ChevronDown, Search, SlidersHorizontal, Truck } from "lucide-react";
import { useState } from "react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useData } from "@/hooks/use-data";
import type { CaraKirim, DaftarPesanan, StatusBayar } from "@/lib/kontrak";
import { muatDaftarPesanan, type Rentang, type SaringPesanan } from "@/lib/ui/data";
import { JendelaKerja, tombolKedua, tombolUtama } from "./bersama";
import { gantiCara, LABEL_CARA, labelRentang } from "./logika";
import { PilihRentang } from "./pilih-rentang";

export type Saringan = Pick<SaringPesanan, "status" | "cari" | "dari" | "sampai" | "cara">;
type Ubah = (perubahan: Partial<Saringan>) => void;

const TAB: { nilai: StatusBayar | "semua"; label: string; jumlah: keyof DaftarPesanan["jumlahPerStatus"] }[] = [
  { nilai: "semua", label: "Semua", jumlah: "semua" },
  { nilai: "belum_bayar", label: "Belum bayar", jumlah: "belumBayar" },
  { nilai: "dp", label: "DP", jumlah: "dp" },
  { nilai: "lunas", label: "Lunas", jumlah: "lunas" },
];

const CARA: CaraKirim[] = ["diantar", "diambil"];

export function TabStatus({ status, jumlah, onUbah }: {
  status: StatusBayar | undefined;
  jumlah: DaftarPesanan["jumlahPerStatus"] | undefined;
  onUbah: Ubah;
}) {
  return (
    <ToggleGroup
      type="single"
      aria-label="Status bayar"
      value={status ?? "semua"}
      onValueChange={(nilai) => {
        if (nilai) onUbah({ status: nilai === "semua" ? undefined : (nilai as StatusBayar) });
      }}
      spacing={1}
      className="w-full rounded-xl bg-card p-1 md:w-fit md:bg-muted"
    >
      {TAB.map((tab) => (
        <ToggleGroupItem
          key={tab.nilai}
          value={tab.nilai}
          className="h-auto min-h-touch min-w-0 flex-auto flex-col gap-0 rounded-tab px-1.5 py-1 text-caption text-tinta-700 data-[state=on]:bg-accent data-[state=on]:font-bold data-[state=on]:text-foreground data-[state=on]:shadow-current sm:flex-row sm:gap-1.5 md:min-h-9 md:flex-none md:px-3 md:data-[state=on]:bg-card"
        >
          {tab.label}
          <span className="rounded-full px-1.5 text-xs font-semibold text-muted-foreground">
            {jumlah ? jumlah[tab.jumlah] : ""}
          </span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function CariPesanan({ cari, onUbah }: { cari: string; onUbah: Ubah }) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search aria-hidden="true" strokeWidth={1.75} className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label="Cari pelanggan atau menu"
        placeholder="Cari pelanggan atau menu"
        value={cari}
        onChange={(e) => onUbah({ cari: e.target.value })}
        className="h-touch bg-card pl-10 md:h-9 md:bg-muted"
      />
    </div>
  );
}

function useJumlahCocok(saring: Saringan) {
  return useData(
    (signal) => muatDaftarPesanan({ ...saring, hal: 1, per: 1 }, signal),
    { kunci: JSON.stringify(saring) },
  ).data?.total;
}

const teksJumlah = (jumlah: number | undefined) => (jumlah === undefined ? "pesanan" : `${jumlah} pesanan`);

function IsiRentang({ saringan, onTerapkan, onBatal }: {
  saringan: Saringan;
  onTerapkan: (rentang: Rentang | undefined) => void;
  onBatal: () => void;
}) {
  const [rentang, setRentang] = useState<Rentang | undefined>(
    saringan.dari && saringan.sampai ? { dari: saringan.dari, sampai: saringan.sampai } : undefined,
  );
  const jumlah = useJumlahCocok({ ...saringan, dari: rentang?.dari, sampai: rentang?.sampai });

  return (
    <>
      <PilihRentang nilai={rentang} onPilih={setRentang} susunan="samping" />
      <div className="flex items-center gap-2 border-t p-3">
        <p className="mr-auto">
          <span className="font-bold">{labelRentang(rentang?.dari, rentang?.sampai)}</span>{" "}
          <span className="text-muted-foreground">{teksJumlah(jumlah)}</span>
        </p>
        {saringan.dari && (
          <Button type="button" variant="ghost" className="h-9" onClick={() => onTerapkan(undefined)}>
            Semua tanggal
          </Button>
        )}
        <Button type="button" variant="ghost" className="h-9" onClick={onBatal}>Batal</Button>
        <Button type="button" className={tombolUtama} onClick={() => onTerapkan(rentang)}>Terapkan</Button>
      </div>
    </>
  );
}

/** Saring tanggal dan cara di desktop. */
export function SaringDesktop({ saringan, onUbah }: { saringan: Saringan; onUbah: Ubah }) {
  const [buka, setBuka] = useState(false);
  const pemicu = "h-9 gap-2 bg-muted px-3 font-semibold";

  return (
    <>
      <Popover open={buka} onOpenChange={setBuka}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" className={pemicu}>
            <CalendarDays aria-hidden="true" strokeWidth={1.75} />
            {labelRentang(saringan.dari, saringan.sampai)}
            <ChevronDown aria-hidden="true" strokeWidth={1.75} />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" aria-label="Saring tanggal kirim" className="w-auto gap-0 rounded-xl p-0 shadow-popup ring-0">
          <IsiRentang
            saringan={saringan}
            onBatal={() => setBuka(false)}
            onTerapkan={(rentang) => {
              onUbah({ dari: rentang?.dari, sampai: rentang?.sampai });
              setBuka(false);
            }}
          />
        </PopoverContent>
      </Popover>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="ghost" className={pemicu}>
            <Truck aria-hidden="true" strokeWidth={1.75} />
            {saringan.cara ? LABEL_CARA[saringan.cara] : "Semua cara"}
            <ChevronDown aria-hidden="true" strokeWidth={1.75} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 rounded-xl p-1.5 shadow-popup ring-0">
          <DropdownMenuLabel>Cara</DropdownMenuLabel>
          {CARA.map((cara) => (
            <DropdownMenuCheckboxItem
              key={cara}
              checked={!saringan.cara || saringan.cara === cara}
              onCheckedChange={() => onUbah({ cara: gantiCara(saringan.cara, cara) })}
              onSelect={(e) => e.preventDefault()}
              className="h-9 cursor-pointer"
            >
              {LABEL_CARA[cara]}
            </DropdownMenuCheckboxItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => onUbah({ cara: undefined, dari: undefined, sampai: undefined })}
            className="h-9 cursor-pointer"
          >
            Hapus saringan
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function IsiSaringSeluler({ draf, setDraf }: { draf: Saringan; setDraf: (saring: Saringan) => void }) {
  return (
    <>
      <p className="mb-2 font-semibold">Tanggal kirim</p>
      <PilihRentang
        nilai={draf.dari && draf.sampai ? { dari: draf.dari, sampai: draf.sampai } : undefined}
        onPilih={(rentang) => setDraf({ ...draf, ...rentang })}
      />
      <p className="mt-5 mb-2 font-semibold">Cara</p>
      <div role="group" aria-label="Cara" className="flex flex-wrap gap-2">
        {CARA.map((cara) => (
          <Button
            key={cara}
            type="button"
            variant="ghost"
            aria-pressed={!draf.cara || draf.cara === cara}
            onClick={() => setDraf({ ...draf, cara: gantiCara(draf.cara, cara) })}
            className="h-touch rounded-full bg-muted px-4 font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
          >
            {LABEL_CARA[cara]}
          </Button>
        ))}
      </div>
    </>
  );
}

/** Lembar "Saring pesanan" di seluler. */
export function SaringSeluler({ saringan, onUbah }: { saringan: Saringan; onUbah: Ubah }) {
  const [buka, setBuka] = useState(false);
  const [draf, setDraf] = useState<Saringan>(saringan);
  const aktif = Boolean(saringan.dari || saringan.cara);

  return (
    <JendelaKerja
      open={buka}
      onOpenChange={(open) => {
        if (open) setDraf(saringan);
        setBuka(open);
      }}
      judul="Saring pesanan"
      keterangan="Menurut tanggal kirim dan cara."
      pemicu={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={aktif ? "Saring pesanan, saringan aktif" : "Saring pesanan"}
          className={cn("size-touch shrink-0 bg-card", aktif && "bg-pucuk-300")}
        >
          <SlidersHorizontal className="size-5" aria-hidden="true" strokeWidth={1.75} />
        </Button>
      }
      kaki={
        <>
          <Button
            type="button"
            variant="ghost"
            className={tombolKedua}
            onClick={() => setDraf({ ...draf, dari: undefined, sampai: undefined, cara: undefined })}
          >
            Atur ulang
          </Button>
          <TerapkanSaringan draf={draf} onTerapkan={() => {
            onUbah({ dari: draf.dari, sampai: draf.sampai, cara: draf.cara });
            setBuka(false);
          }} />
        </>
      }
    >
      <IsiSaringSeluler draf={draf} setDraf={setDraf} />
    </JendelaKerja>
  );
}

function TerapkanSaringan({ draf, onTerapkan }: { draf: Saringan; onTerapkan: () => void }) {
  const jumlah = useJumlahCocok(draf);
  return (
    <Button type="button" className={cn(tombolUtama, "flex-1")} onClick={onTerapkan}>
      Tampilkan {teksJumlah(jumlah)}
    </Button>
  );
}
