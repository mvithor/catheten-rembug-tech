// Pesanan di luar daftar menu (by request): nama bebas dari pesan, harga wajib dari pesan.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { hargaPesanSah } from "./angka";
import { sebutanMenu } from "./perubahan";

type Item = EkstraksiV1["item"][number];

export const KOLOM_MENU_LAIN = "menu_lain";

/** "nasi liwet" menjadi "Nasi Liwet". Satuan atau angka saja bukan nama menu. */
export function namaMenuLain(item: Pick<Item, "menu" | "teks">): string | null {
  const sebutan = sebutanMenu(item);
  if (!sebutan) return null;
  return sebutan.trim().replace(/\s+/g, " ").split(" ")
    .map((kata) => kata === kata.toLowerCase() ? kata.charAt(0).toUpperCase() + kata.slice(1) : kata)
    .join(" ");
}

/** Harga menu lain hanya dari harga pesan yang sah (>= Rp1.000 dan berkutipan harga). */
export function hargaMenuLain(item: Pick<Item, "harga_satuan" | "bukti_harga">): number | null {
  return hargaPesanSah(item) ? item.harga_satuan! : null;
}

export const tanyaHargaMenuLain = (nama: string, satuan = "box") => `Berapa harga per ${satuan} untuk ${nama}?`;
export const peringatanMenuLain = (nama: string, harga: number) =>
  `Menu di luar daftar: ${nama} ${formatUang(harga)}. Periksa.`;
export const pesanMenuLainTanpaHarga = (nama: string) => `Menu di luar daftar: ${nama}. Harga belum disebut.`;

/** Kutipan harga untuk isian manual di web, agar lolos aturan harga yang sama. */
export const buktiHargaManual = (harga: number) => formatUang(harga);

/** Baris siap simpan untuk item di luar daftar, atau null bila nama atau harganya belum sah. */
export function itemMenuLain(item: Item): { menuItemId: null; namaMenu: string; hargaSatuan: number } | null {
  const namaMenu = namaMenuLain(item);
  const hargaSatuan = hargaMenuLain(item);
  return namaMenu && hargaSatuan !== null ? { menuItemId: null, namaMenu, hargaSatuan } : null;
}
