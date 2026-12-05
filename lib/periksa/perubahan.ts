// Menerapkan item pesan "ubah" ke item pesanan lama, tanpa menyentuh database.
import type { DataDraf, EkstraksiV1, PesananRingkas } from "@/lib/kontrak";

export type MenuAktif = {
  id: string;
  nama: string;
  alias: string[];
  harga: number;
  satuan: string;
  aktif?: boolean;
};

export type ItemPesanan = PesananRingkas["item"][number];

export const samakan = (teks: string) => teks.trim().toLowerCase().replace(/\s+/g, " ");

const SATUAN_SAJA = /^(?:\d+(?:[.,]\d+)?\s*)?(?:box|boks|porsi|dus|kotak|bungkus|paket|pcs|buah|lusin|loyang|pax|pack|pak)$/i;
const namaMenu = (teks: string | null) => {
  const rapi = teks?.trim() ?? "";
  return rapi && !SATUAN_SAJA.test(rapi) && !/^\d+$/.test(rapi) ? rapi : null;
};

export function sebutanMenu(item: Pick<EkstraksiV1["item"][number], "menu" | "teks">) {
  return namaMenu(item.menu) ?? namaMenu(item.teks);
}

/** Kunci pencarian menu: tanpa tanda baca dan beda huruf besar ("Paket-A", "pkt. a"). */
export const kunciCariMenu = (teks: string) => samakan(teks.replace(/[^\p{L}\p{N}]+/gu, " "));

/** Kunci kelompok rekap per menu: "Nasi liwet" dan "nasi  Liwet." satu kelompok. */
export const kunciRekapMenu = (namaMenu: string) => kunciCariMenu(namaMenu);

export function cariMenu(sebutan: string | null, menu: MenuAktif[]): MenuAktif | undefined {
  const nama = namaMenu(sebutan);
  if (!nama) return undefined;
  const kunci = samakan(nama);
  const longgar = kunciCariMenu(nama);
  return (
    menu.find((m) => samakan(m.nama) === kunci) ??
    menu.find((m) => m.alias.some((a) => samakan(a) === kunci)) ??
    menu.find((m) => kunciCariMenu(m.nama) === longgar) ??
    menu.find((m) => m.alias.some((a) => kunciCariMenu(a) === longgar))
  );
}

/** Menu nonaktif hanya bisa dipakai lagi bila sudah ada di draf atau pesanan yang sedang diedit. */
export function menuUntukDraf<M extends MenuAktif>(
  menu: M[], draf?: Pick<EkstraksiV1, "item">, pesanan: ItemPesanan[] = [],
): M[] {
  const idLama = new Set([
    ...(draf?.item.map(({ menu: nama }) => cariMenu(nama, menu)?.id) ?? []),
    ...pesanan.map(({ menuItemId, namaMenu }) => menuItemId ?? cariMenu(namaMenu, menu)?.id),
  ]);
  return menu.filter(({ aktif, id }) => aktif !== false || idLama.has(id));
}

/** Harga dan status yang ditampilkan web, untuk menolak persetujuan dari tampilan yang basi. */
export function versiMenuDraf(data: Pick<DataDraf, "item" | "menuDiperbarui">, menu: MenuAktif[]): string {
  const isian = data.item.map(({ menu: nama, teks }) => {
    const cocok = cariMenu(nama, menu) ?? cariMenu(teks, menu);
    return cocok ? [cocok.id, cocok.harga, cocok.aktif !== false] : null;
  });
  return JSON.stringify([data.menuDiperbarui ?? null, isian]);
}

export const TEKS_MENU_DRAF_DIPERBARUI = "Menu diperbarui. Periksa harga dan jumlah di kartu ini.";
export const PESAN_MENU_NONAKTIF = "Menu sudah tidak bisa dipesan.";

/** Identitas baris pesanan: ID menu bila ada (nama bisa diganti), selain itu nama tercatat. */
export const kunciMenu = ({ menuItemId, namaMenu }: Pick<ItemPesanan, "menuItemId" | "namaMenu">) =>
  menuItemId ?? samakan(namaMenu);

/** Menu yang disebut dicocokkan lewat ID; nama hanya bila salah satu pihak tidak punya ID. */
const barisCocok = (baris: ItemPesanan, nama: string, cocok?: MenuAktif) =>
  cocok && baris.menuItemId ? baris.menuItemId === cocok.id : samakan(baris.namaMenu) === samakan(nama);

/**
 * Baris lama tanpa ID menu mendapat ID dari namanya: dari baris senama di pesanan yang sama, atau
 * dari daftar menu. Hanya bila hasilnya satu; selain itu dibiarkan.
 */
export function lengkapiId<T extends ItemPesanan>(item: T[], menu: MenuAktif[] = []): T[] {
  return item.map((satu) => {
    if (satu.menuItemId) return satu;
    const nama = samakan(satu.namaMenu);
    let id = new Set(item.flatMap((h) => h.menuItemId && samakan(h.namaMenu) === nama ? [h.menuItemId] : []));
    if (!id.size) id = new Set(menu.flatMap((m) => samakan(m.nama) === nama ? [m.id] : []));
    return id.size === 1 ? { ...satu, menuItemId: [...id][0] } : satu;
  });
}

/** Baris dengan menu dan harga yang sama dijumlahkan. Harga yang berbeda tetap baris terpisah. */
export function gabungItem<T extends ItemPesanan>(item: T[]): T[] {
  const hasil = new Map<string, T>();
  for (const satu of lengkapiId(item)) {
    const kunci = JSON.stringify([kunciMenu(satu), satu.hargaSatuan]);
    const ada = hasil.get(kunci);
    if (ada) ada.jumlah += satu.jumlah;
    else hasil.set(kunci, { ...satu });
  }
  return [...hasil.values()];
}

/** Menu yang masih tertulis di dua baris setelah digabung, artinya harganya berbeda. */
export function menuDuaHarga(item: ItemPesanan[]): string | null {
  const dilihat = new Set<string>();
  for (const satu of gabungItem(item)) {
    if (dilihat.has(kunciMenu(satu))) return satu.namaMenu;
    dilihat.add(kunciMenu(satu));
  }
  return null;
}

/** Menu yang dalam satu perubahan diberi dua harga berbeda. */
export function hargaBentrok(lama: ItemPesanan[], ubah: EkstraksiV1["item"], menu: MenuAktif[] = []): string | null {
  const harga = new Map<string, number>();
  const tunggal = gabungItem(lama);
  for (const u of ubah) {
    if (u.harga_satuan == null) continue;
    const cocok = cariMenu(u.menu, menu) ?? cariMenu(u.teks, menu);
    const nama = cocok?.nama ?? sebutanMenu(u);
    const baris = nama ? tunggal.find((h) => barisCocok(h, nama, cocok)) : tunggal.length === 1 ? tunggal[0] : undefined;
    // Nama lama dan nama baru menu yang sama bertemu di ID yang sama.
    const kunci = cocok?.id ?? (baris ? kunciMenu(baris) : nama && samakan(nama));
    if (!kunci) continue;
    if (harga.has(kunci) && harga.get(kunci) !== u.harga_satuan) return nama ?? baris!.namaMenu;
    harga.set(kunci, u.harga_satuan);
  }
  return null;
}

export const teksHargaBentrok = (namaMenu: string) =>
  `${namaMenu} tertulis dengan dua harga. Samakan dulu sebelum menyetujui.`;

/**
 * `jumlah` mengganti, `selisih` menambah atau mengurangi. Hasil <= 0 menghapus item.
 * Item tanpa nama menu hanya diterapkan bila pesanan lama berisi tepat satu item.
 */
export function terapkanPerubahan(
  lama: ItemPesanan[],
  ubah: EkstraksiV1["item"],
  menu: MenuAktif[] = [],
): ItemPesanan[] {
  // Baris ganda dari catatan lama digabung dulu; pratinjau dan simpan memakai hasil yang sama.
  const hasil = gabungItem(lama);
  for (const u of ubah) {
    const sebutan = sebutanMenu(u);
    const cocok = cariMenu(u.menu, menu) ?? cariMenu(u.teks, menu);
    const nama = cocok?.nama ?? sebutan;
    const posisi = nama
      ? hasil.findIndex((h) => barisCocok(h, nama, cocok))
      : hasil.length === 1 ? 0 : -1;
    const ada = hasil[posisi];
    const jumlah = u.jumlah ?? (u.selisih === null ? null : (ada?.jumlah ?? 0) + u.selisih);
    if (ada) {
      if (jumlah !== null) ada.jumlah = jumlah;
      if (u.harga_satuan != null) ada.hargaSatuan = u.harga_satuan;
    } else if (jumlah !== null && cocok) {
      hasil.push({ namaMenu: cocok.nama, jumlah, hargaSatuan: u.harga_satuan ?? cocok.harga });
    }
  }
  return hasil.filter((item) => item.jumlah > 0);
}

export function tanyaMenu(menu: MenuAktif[]) {
  const aktif = menu.filter(({ nama, harga }) => namaMenu(nama) && harga > 0).sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const pilihan = aktif.slice(0, 6).map(({ nama }) => nama.slice(0, 60));
  if (!pilihan.length) return "Menu yang mana? Tambahkan menu dan harganya di web.";
  const daftar = pilihan.length === 1 ? pilihan[0] : `${pilihan.slice(0, -1).join(", ")} atau ${pilihan.at(-1)}`;
  return `Menu yang mana? Pilih ${daftar}${aktif.length > pilihan.length ? ", atau cek menu lain di web" : ""}.`;
}

export const totalItem = (item: ItemPesanan[]) =>
  item.reduce((jumlah, i) => jumlah + i.jumlah * i.hargaSatuan, 0);

/** Null jika masih ada menu atau jumlah yang belum dapat dihitung. */
export function totalItemDraf(item: EkstraksiV1["item"], menu: MenuAktif[]) {
  if (!item.length) return null;
  let total = 0;
  for (const i of item) {
    const harga = i.harga_satuan ?? (cariMenu(i.menu, menu) ?? cariMenu(i.teks, menu))?.harga;
    if (i.jumlah === null || harga === undefined) return null;
    total += i.jumlah * harga;
  }
  return total;
}

export function itemSama(a: ItemPesanan[], b: ItemPesanan[]) {
  const kunci = (item: ItemPesanan[]) => gabungItem(item).map(({ namaMenu, jumlah, hargaSatuan }) =>
    JSON.stringify([samakan(namaMenu), jumlah, hargaSatuan])).sort();
  return JSON.stringify(kunci(a)) === JSON.stringify(kunci(b));
}
