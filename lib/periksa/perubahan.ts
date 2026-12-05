// Menerapkan item pesan "ubah" ke item pesanan lama, tanpa menyentuh database.
import type { EkstraksiV1, PesananRingkas } from "@/lib/kontrak";

export type MenuAktif = {
  id: string;
  nama: string;
  alias: string[];
  harga: number;
  satuan: string;
};

export type ItemPesanan = PesananRingkas["item"][number];

export const samakan = (teks: string) => teks.trim().toLowerCase().replace(/\s+/g, " ");

export function cariMenu(sebutan: string | null, menu: MenuAktif[]): MenuAktif | undefined {
  if (!sebutan?.trim()) return undefined;
  const kunci = samakan(sebutan);
  return (
    menu.find((m) => samakan(m.nama) === kunci) ??
    menu.find((m) => m.alias.some((a) => samakan(a) === kunci))
  );
}

/**
 * `jumlah` mengganti, `selisih` menambah atau mengurangi. Hasil <= 0 menghapus item.
 * Item tanpa nama menu hanya diterapkan bila pesanan lama berisi tepat satu item.
 */
export function terapkanPerubahan(
  lama: ItemPesanan[],
  ubah: EkstraksiV1["item"],
  menu: MenuAktif[] = [],
): ItemPesanan[] {
  const hasil = lama.map((item) => ({ ...item }));
  for (const u of ubah) {
    const sebutan = u.menu ?? u.teks;
    const cocok = cariMenu(u.menu, menu) ?? cariMenu(u.teks, menu);
    const nama = cocok?.nama ?? sebutan;
    const posisi = nama
      ? hasil.findIndex((h) => samakan(h.namaMenu) === samakan(nama))
      : hasil.length === 1 ? 0 : -1;
    const ada = hasil[posisi];
    const jumlah = u.jumlah ?? (u.selisih === null ? null : (ada?.jumlah ?? 0) + u.selisih);
    if (ada) {
      if (jumlah !== null) ada.jumlah = jumlah;
      if (u.harga_satuan != null) ada.hargaSatuan = u.harga_satuan;
    } else if (jumlah !== null && nama && (cocok || u.menu)) {
      hasil.push({ namaMenu: nama, jumlah, hargaSatuan: u.harga_satuan ?? cocok?.harga ?? 0 });
    }
  }
  return hasil.filter((item) => item.jumlah > 0);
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
  const kunci = (item: ItemPesanan[]) => item.map(({ namaMenu, jumlah, hargaSatuan }) =>
    JSON.stringify([samakan(namaMenu), jumlah, hargaSatuan])).sort();
  return JSON.stringify(kunci(a)) === JSON.stringify(kunci(b));
}
