"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useData } from "@/hooks/use-data";
import { UbahPesananSchema, type PesananDetail, type UbahPesanan } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { ambilMenu } from "@/lib/ui/data/usaha";
import { tombolKedua } from "./bersama";

type ItemRiwayat = PesananDetail["item"];
type BarisIsian = { kunci: number; menuItemId: string; jumlah: string };
const batasJumlah = 2_147_483_647;

export function siapkanItemPesanan(item: ItemRiwayat): BarisIsian[] {
  return item.map(({ menuItemId, jumlah }, kunci) => ({ kunci, menuItemId: menuItemId ?? "", jumlah: String(jumlah) }));
}

export function alasanKunciItem(riwayat: ItemRiwayat) {
  const id = riwayat.map(({ menuItemId }) => menuItemId);
  if (id.some((menuItemId) => !menuItemId)) return "Ada item yang belum tertaut ke menu.";
  if (new Set(id).size !== id.length) return "Ada item yang memakai menu yang sama.";
}

export function bacaPerubahanItem(riwayat: ItemRiwayat, isian: BarisIsian[]): { item?: UbahPesanan["item"]; galat?: string } {
  if (alasanKunciItem(riwayat)) return {};
  const jumlahAwal = new Map(riwayat.map(({ menuItemId, jumlah }) => [menuItemId, jumlah]));
  const calon = isian.map(({ menuItemId, jumlah }) => ({ menuItemId, jumlah: Number(jumlah) }));
  const id = new Set(calon.map(({ menuItemId }) => menuItemId));
  if (jumlahAwal.size === calon.length && id.size === calon.length
    && calon.every(({ menuItemId, jumlah }) => jumlahAwal.get(menuItemId) === jumlah)) return {};

  if (!calon.length) return { galat: "Sisakan setidaknya satu menu dalam pesanan." };
  if (id.has("")) return { galat: "Pilih menu untuk setiap item." };
  if (id.size !== calon.length) return { galat: "Tiap menu cukup ditulis satu kali." };
  const hasil = UbahPesananSchema.shape.item.safeParse(calon);
  if (!hasil.success || calon.some(({ jumlah }) => jumlah > batasJumlah)) {
    return { galat: "Isi jumlah dengan angka bulat lebih dari nol dan periksa jumlah yang terlalu besar." };
  }
  return { item: hasil.data };
}

const muatMenu = (signal: AbortSignal) => ambilMenu({ signal });
const gayaKontrol = "h-touch w-full min-w-0 border-input bg-card text-base md:h-10 md:text-sm";

export function IsianItemPesanan({ riwayat, item, onUbah, sibuk }: {
  riwayat: ItemRiwayat;
  item: BarisIsian[];
  onUbah: (item: BarisIsian[]) => void;
  sibuk: boolean;
}) {
  const id = useId();
  const { data, galat, memuat, muatUlang } = useData(muatMenu, { kunci: "menu-ubah-pesanan" });
  const pilihan = new Map<string, { nama: string; harga: number }>();
  for (const menu of data?.baris ?? []) {
    if (menu.aktif) pilihan.set(menu.id, menu);
  }
  // Backend mempertahankan nama dan harga yang tercatat untuk ID yang sudah ada.
  for (const { menuItemId, namaMenu, hargaSatuan } of riwayat) {
    if (menuItemId) pilihan.set(menuItemId, { nama: namaMenu, harga: hargaSatuan });
  }

  function ubah(kunci: number, nilai: Partial<Omit<BarisIsian, "kunci">>) {
    onUbah(item.map((baris) => baris.kunci === kunci ? { ...baris, ...nilai } : baris));
  }

  const terpakai = new Set(item.map(({ menuItemId }) => menuItemId));
  const bisaTambah = !terpakai.has("") && [...pilihan.keys()].some((menuItemId) => !terpakai.has(menuItemId));

  return (
    <>
      {memuat && <p role="status" className="text-caption text-muted-foreground">Memuat pilihan menu…</p>}
      {galat && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-caption text-gagal">Pilihan menu belum bisa dimuat.</p>
          <Button type="button" variant="ghost" className={tombolKedua} onClick={muatUlang}>Coba lagi</Button>
        </div>
      )}
      {!item.length && !memuat && !galat && (
        <p className="text-caption text-muted-foreground">
          {pilihan.size ? "Belum ada item. Pilih menu untuk mulai." : "Belum ada menu yang bisa dipilih. Tambahkan di Menu dan harga."}
        </p>
      )}
      <ul className="grid min-w-0 gap-2">
        {item.map(({ kunci, menuItemId, jumlah }, indeks) => {
          const menu = pilihan.get(menuItemId);
          const label = menu?.nama ?? `item ${indeks + 1}`;
          const subtotal = menu && menu.harga * Number(jumlah);
          return (
            <li key={kunci} className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-lg bg-muted p-3 sm:grid-cols-[minmax(0,1fr)_6rem_auto]">
              <div className="col-span-full grid min-w-0 gap-1.5 sm:col-span-1">
                <Label htmlFor={`${id}-menu-${kunci}`}>Menu {indeks + 1}</Label>
                <Select value={menuItemId} disabled={sibuk} onValueChange={(nilai) => ubah(kunci, { menuItemId: nilai })}>
                  <SelectTrigger id={`${id}-menu-${kunci}`}
                    className={`${gayaKontrol} data-[size=default]:h-touch md:data-[size=default]:h-10`}>
                    <SelectValue placeholder="Pilih menu" />
                  </SelectTrigger>
                  <SelectContent>
                    {[...pilihan].map(([nilai, opsi]) => (
                      <SelectItem key={nilai} value={nilai} disabled={nilai !== menuItemId && terpakai.has(nilai)}
                        className="min-h-touch md:min-h-9">
                        <span className="wrap-anywhere">{opsi.nama}</span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid max-w-28 min-w-0 gap-1.5">
                <Label htmlFor={`${id}-jumlah-${kunci}`}>Jumlah <span className="sr-only">{label}</span></Label>
                <Input id={`${id}-jumlah-${kunci}`} type="number" min={1} max={batasJumlah} inputMode="numeric"
                  required value={jumlah} className={gayaKontrol} onChange={(event) => ubah(kunci, { jumlah: event.target.value })} />
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label={`Hapus ${label}`}
                className="size-touch md:size-10" disabled={sibuk || item.length <= 1}
                onClick={() => onUbah(item.filter((baris) => baris.kunci !== kunci))}>
                <X aria-hidden="true" strokeWidth={1.75} />
              </Button>
              {menu && subtotal !== undefined && Number(jumlah) > 0 && Number.isSafeInteger(subtotal) && (
                <p className="col-span-full text-caption text-muted-foreground">
                  {formatUang(menu.harga)} per satuan · {formatUang(subtotal)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {bisaTambah && (
        <Button type="button" variant="ghost" disabled={sibuk} className={`${tombolKedua} justify-self-start`}
          onClick={() => onUbah([...item, { kunci: Math.max(-1, ...item.map(({ kunci }) => kunci)) + 1, menuItemId: "", jumlah: "1" }])}>
          <Plus aria-hidden="true" strokeWidth={1.75} /> Tambah menu lain
        </Button>
      )}
    </>
  );
}
