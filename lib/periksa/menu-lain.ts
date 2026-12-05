// Pesanan di luar daftar menu (by request): nama bebas dari pesan, harga wajib dari pesan.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { hargaJawabanSah, hargaPesanSah } from "./angka";
import { kunciCariMenu, sebutanMenu, type MenuAktif } from "./perubahan";

type Item = EkstraksiV1["item"][number];

export const KOLOM_MENU_LAIN = "menu_lain";

// Kata umum dan satuan yang bukan nama menu, walau tertulis di posisi menu.
const KATA_UMUM = new Set([
  "yang", "biasa", "biasanya", "nasi", "lagi", "pax", "pack", "pak", "menu", "pesanan", "pesan", "itu", "ini", "sama",
  "seperti", "kayak", "kemarin", "kemaren", "tadi", "aja", "saja", "juga", "dan", "atau", "box", "porsi", "kotak", "dus",
  "bungkus", "paket", "isi", "lain", "apa", "mana",
]);

/** "nasi liwet" menjadi "Nasi Liwet". Satuan, angka, tanda tanya, dan kata umum bukan nama menu. */
export function namaMenuLain(item: Pick<Item, "menu" | "teks">): string | null {
  const sebutan = sebutanMenu(item);
  if (!sebutan || /\?/.test(sebutan) || !/\p{L}/u.test(sebutan)) return null;
  const kata = kunciCariMenu(sebutan).split(" ").filter(Boolean);
  const huruf = kata.join("").replace(/[^\p{L}]/gu, "").length;
  if (kata.every((satu) => KATA_UMUM.has(satu) || !/\p{L}/u.test(satu))) return null;
  if (kata.length < 2 && huruf < 4) return null;
  return sebutan.trim().replace(/\s+/g, " ").split(" ")
    .map((kata) => kata === kata.toLowerCase() ? kata.charAt(0).toUpperCase() + kata.slice(1) : kata)
    .join(" ");
}

/** Harga menu lain hanya dari harga pesan yang sah (>= Rp1.000 dan berkutipan harga). */
export function hargaMenuLain(item: Pick<Item, "harga_satuan" | "bukti_harga">): number | null {
  return hargaPesanSah(item) || hargaJawabanSah(item) ? item.harga_satuan! : null;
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

function jarakSatu(a: string, b: string) {
  if (a === b || Math.abs(a.length - b.length) > 1) return a === b;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const sisaA = a.slice(i);
  const sisaB = b.slice(i);
  return sisaA.slice(1) === sisaB.slice(1) || sisaA.slice(1) === sisaB || sisaA === sisaB.slice(1)
    // Dua huruf bertukar tempat ("Snakc").
    || (sisaA.length > 1 && sisaA[0] === sisaB[1] && sisaA[1] === sisaB[0] && sisaA.slice(2) === sisaB.slice(2));
}

/** Menu daftar yang berbeda satu huruf dari sebutan ("Snak Box" untuk Snack Box). Hanya bila satu. */
export function menuMirip(sebutan: string | null, menu: MenuAktif[]): MenuAktif | null {
  const kunci = sebutan ? kunciCariMenu(sebutan) : "";
  if (kunci.replace(/\s/g, "").length < 4) return null;
  const calon = menu.filter((satu) => [satu.nama, ...satu.alias].some((nama) => {
    const lain = kunciCariMenu(nama);
    return lain !== kunci && lain.replace(/\s/g, "").length >= 4 && jarakSatu(kunci, lain);
  }));
  return calon.length === 1 ? calon[0] : null;
}

export const tanyaMenuMirip = (menu: Pick<MenuAktif, "nama">) => `Maksudnya ${menu.nama}?`;
