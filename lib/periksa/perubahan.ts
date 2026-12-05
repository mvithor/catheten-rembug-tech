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
    const nama = u.menu ?? u.teks;
    const posisi = nama
      ? hasil.findIndex((h) => samakan(h.namaMenu) === samakan(nama))
      : hasil.length === 1 ? 0 : -1;
    const ada = hasil[posisi];
    const jumlah = u.jumlah ?? (u.selisih === null ? null : (ada?.jumlah ?? 0) + u.selisih);
    if (jumlah === null) continue;
    if (ada) {
      ada.jumlah = jumlah;
    } else if (u.menu) {
      hasil.push({ namaMenu: u.menu, jumlah, hargaSatuan: cariMenu(u.menu, menu)?.harga ?? 0 });
    }
  }
  return hasil.filter((item) => item.jumlah > 0);
}

export const totalItem = (item: ItemPesanan[]) =>
  item.reduce((jumlah, i) => jumlah + i.jumlah * i.hargaSatuan, 0);
