"use client";

import { useId } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useData } from "@/hooks/use-data";
import { MAKS_NAMA_MENU_LAIN, UbahPesananSchema, type PesananDetail, type UbahPesanan } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { ambilMenu } from "@/lib/ui/data/usaha";
import { tombolKedua } from "./bersama";

type ItemRiwayat = PesananDetail["item"];
/** Nilai pilihan untuk menu di luar daftar; nama dan harganya diisi pemilik. */
const MENU_LAIN = "menu-lain";
type BarisIsian = { kunci: number; menuItemId: string; jumlah: string; namaLain?: string; hargaLain?: string };
const batasJumlah = 2_147_483_647;

// Baris tanpa ID menu adalah menu di luar daftar: identitasnya nama dan harga.
const kunciBaris = (baris: Pick<BarisIsian, "menuItemId" | "namaLain" | "hargaLain">) => baris.menuItemId === MENU_LAIN
  ? `${MENU_LAIN}:${baris.namaLain?.trim().toLowerCase()}:${Number(baris.hargaLain)}` : baris.menuItemId;

export function siapkanItemPesanan(item: ItemRiwayat): BarisIsian[] {
  return item.map(({ menuItemId, namaMenu, hargaSatuan, jumlah }, kunci) => menuItemId
    ? { kunci, menuItemId, jumlah: String(jumlah) }
    : { kunci, menuItemId: MENU_LAIN, jumlah: String(jumlah), namaLain: namaMenu, hargaLain: String(hargaSatuan) });
}

export function alasanKunciItem(riwayat: ItemRiwayat) {
  const id = riwayat.flatMap(({ menuItemId }) => menuItemId ? [menuItemId] : []);
  if (new Set(id).size !== id.length) return "Ada item yang memakai menu yang sama.";
}

export function bacaPerubahanItem(riwayat: ItemRiwayat, isian: BarisIsian[]): { item?: UbahPesanan["item"]; galat?: string } {
  if (alasanKunciItem(riwayat)) return {};
  const jumlahAwal = new Map(siapkanItemPesanan(riwayat).map((baris) => [kunciBaris(baris), Number(baris.jumlah)]));
  const kunci = new Set(isian.map(kunciBaris));
  if (jumlahAwal.size === isian.length && kunci.size === isian.length
    && isian.every((baris) => jumlahAwal.get(kunciBaris(baris)) === Number(baris.jumlah))) return {};

  if (!isian.length) return { galat: "Sisakan setidaknya satu menu dalam pesanan." };
  if (isian.some(({ menuItemId }) => !menuItemId)) return { galat: "Pilih menu untuk setiap item." };
  const lain = isian.filter(({ menuItemId }) => menuItemId === MENU_LAIN);
  if (lain.some(({ namaLain, hargaLain }) => !namaLain?.trim() || !(Number(hargaLain) >= 1000))) {
    return { galat: "Isi nama dan harga (minimal Rp1.000) untuk menu lain." };
  }
  const nama = isian.map((baris) => baris.menuItemId === MENU_LAIN ? `${MENU_LAIN}:${baris.namaLain?.trim().toLowerCase()}` : baris.menuItemId);
  if (new Set(nama).size !== isian.length) return { galat: "Tiap menu cukup ditulis satu kali." };
  const calon = isian.map(({ menuItemId, jumlah, namaLain, hargaLain }) => menuItemId === MENU_LAIN
    ? { menuItemId: null, namaMenu: namaLain?.trim() ?? "", hargaSatuan: Number(hargaLain), jumlah: Number(jumlah) }
    : { menuItemId, jumlah: Number(jumlah) });
  const hasil = UbahPesananSchema.shape.item.safeParse(calon);
  if (!hasil.success || calon.some(({ jumlah }) => jumlah > batasJumlah)) {
    return { galat: "Isi jumlah dan harga dengan angka bulat lebih dari nol dan periksa angka yang terlalu besar." };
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
  // Menu lain selalu bisa ditambah, jadi baris baru tetap mungkin walau semua menu terpakai.
  const bisaTambah = !terpakai.has("");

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
        {item.map(({ kunci, menuItemId, jumlah, namaLain, hargaLain }, indeks) => {
          const lain = menuItemId === MENU_LAIN;
          const menu = lain ? (Number(hargaLain) > 0 ? { nama: namaLain?.trim() || "Menu lain", harga: Number(hargaLain) } : undefined)
            : pilihan.get(menuItemId);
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
                    <SelectItem value={MENU_LAIN} className="min-h-touch md:min-h-9">Menu lain (di luar daftar)</SelectItem>
                  </SelectContent>
                </Select>
                {lain && (
                  <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem]">
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor={`${id}-nama-lain-${kunci}`}>Nama menu</Label>
                      <Input id={`${id}-nama-lain-${kunci}`} required maxLength={MAKS_NAMA_MENU_LAIN} value={namaLain ?? ""}
                        placeholder="Misalnya Nasi Liwet" className={gayaKontrol} disabled={sibuk}
                        onChange={(event) => ubah(kunci, { namaLain: event.target.value })} />
                    </div>
                    <div className="grid min-w-0 gap-1.5">
                      <Label htmlFor={`${id}-harga-lain-${kunci}`}>Harga per satuan</Label>
                      <Input id={`${id}-harga-lain-${kunci}`} required inputMode="numeric" value={hargaLain ?? ""}
                        aria-describedby={`${id}-harga-lain-${kunci}-petunjuk`} className={gayaKontrol} disabled={sibuk}
                        onChange={(event) => ubah(kunci, { hargaLain: event.target.value.replace(/\D/g, "") })} />
                      <p id={`${id}-harga-lain-${kunci}-petunjuk`} className="text-caption text-muted-foreground">Minimal Rp1.000.</p>
                    </div>
                  </div>
                )}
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
