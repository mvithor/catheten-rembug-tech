// Kapasitas masak harian: peringatan saja, tidak memblokir Setujui. Fungsi murni.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatTanggal } from "@/lib/format";
import { cariMenu, type ItemPesanan, type MenuAktif } from "./perubahan";
import type { PesananAktif } from "./sasaran";

export const KOLOM_KAPASITAS = "kapasitas";

/**
 * `boxPerTanggal`: jumlah semua item (box, porsi, dus) pesanan aktif dan selesai (bukan batal) per tanggal kirim.
 * `satuanLainPerTanggal`: true bila ada item bersatuan selain box di tanggal itu.
 */
export type KapasitasHarian = {
  batas: number;
  boxPerTanggal: Record<string, number>;
  satuanLainPerTanggal?: Record<string, boolean>;
};

/** Kapasitas menghitung semua item; label "box" hanya bila semuanya box. */
export type SatuanKapasitas = "box" | "box/porsi";
export const satuanKapasitas = (adaSatuanLain: boolean | null | undefined): SatuanKapasitas =>
  adaSatuanLain ? "box/porsi" : "box";

export const jumlahBox = (item: { jumlah: number | null }[]) => item.reduce((total, { jumlah }) => total + (jumlah ?? 0), 0);

export const pesanKapasitas = (tanggal: string, totalBox: number, batas: number, satuan: SatuanKapasitas = "box") =>
  `${formatTanggal(tanggal)} jadi ${totalBox} ${satuan}, kapasitas ${batas}.`;

/** "160 dari kapasitas 150 box (lewat 10)". Dipakai jawaban bot. */
export function teksKapasitas(
  totalBox: number,
  batas: number | null | undefined,
  satuan: SatuanKapasitas = "box",
): string | null {
  if (!batas) return null;
  return `${totalBox} dari kapasitas ${batas} ${satuan}${totalBox > batas ? ` (lewat ${totalBox - batas})` : ""}`;
}

/** Menu di luar daftar tidak punya satuan tercatat; dianggap box seperti tampilan lain. */
function bukanBox(item: { menuItemId?: string | null; namaMenu?: string | null; menu?: string | null; teks?: string | null }, menu: MenuAktif[]) {
  const cocok = (item.menuItemId ? menu.find(({ id }) => id === item.menuItemId) : undefined)
    ?? cariMenu(item.namaMenu ?? item.menu ?? null, menu) ?? cariMenu(item.teks ?? null, menu);
  return Boolean(cocok && cocok.satuan !== "box");
}

/**
 * Pesan peringatan bila draf membuat total box di tanggal kirimnya melewati kapasitas.
 * Perubahan yang tidak menambah box di tanggal itu tidak ditandai. Tanggal kosong dilewati.
 */
export function periksaKapasitas({ data, sasaran, itemAkhir, kapasitas, menu = [] }: {
  data: Pick<EkstraksiV1, "intent" | "item" | "kirim">;
  sasaran: Pick<PesananAktif, "tanggalKirim" | "item"> | null;
  itemAkhir: ItemPesanan[] | null;
  kapasitas: KapasitasHarian | null | undefined;
  /** Untuk membaca satuan item draf. */
  menu?: MenuAktif[];
}): string | null {
  if (!kapasitas?.batas) return null;
  const terpakai = (tanggal: string) => kapasitas.boxPerTanggal[tanggal] ?? 0;
  let tanggal: string | null;
  let sebelum: number;
  let sesudah: number;
  let itemDraf: Parameters<typeof bukanBox>[0][];
  if (data.intent === "pesanan_baru") {
    tanggal = data.kirim.tanggal;
    if (!tanggal) return null;
    sebelum = terpakai(tanggal);
    sesudah = sebelum + jumlahBox(data.item);
    itemDraf = data.item;
  } else if (data.intent === "ubah" && sasaran) {
    tanggal = data.kirim.tanggal ?? sasaran.tanggalKirim;
    if (!tanggal) return null;
    const boxLama = jumlahBox(sasaran.item);
    sebelum = terpakai(tanggal);
    // Pesanan lama sudah terhitung di tanggal lamanya; bila pindah, tanggal lama justru berkurang.
    itemDraf = itemAkhir ?? sasaran.item;
    sesudah = sebelum - (sasaran.tanggalKirim === tanggal ? boxLama : 0) + jumlahBox(itemDraf as ItemPesanan[]);
  } else {
    return null;
  }
  if (sesudah <= kapasitas.batas || sesudah <= sebelum) return null;
  const satuanLain = Boolean(kapasitas.satuanLainPerTanggal?.[tanggal]) || itemDraf.some((item) => bukanBox(item, menu));
  return pesanKapasitas(tanggal, sesudah, kapasitas.batas, satuanKapasitas(satuanLain));
}
