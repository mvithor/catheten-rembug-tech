// Kapasitas masak harian: peringatan saja, tidak memblokir Setujui. Fungsi murni.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatTanggal } from "@/lib/format";
import type { ItemPesanan } from "./perubahan";
import type { PesananAktif } from "./sasaran";

export const KOLOM_KAPASITAS = "kapasitas";

/** `boxPerTanggal`: total box pesanan aktif dan selesai (bukan batal) per tanggal kirim. */
export type KapasitasHarian = { batas: number; boxPerTanggal: Record<string, number> };

export const jumlahBox = (item: { jumlah: number | null }[]) => item.reduce((total, { jumlah }) => total + (jumlah ?? 0), 0);

export const pesanKapasitas = (tanggal: string, totalBox: number, batas: number) =>
  `${formatTanggal(tanggal)} jadi ${totalBox} box, kapasitas ${batas}.`;

/** "160 dari kapasitas 150 box (lewat 10)". Dipakai jawaban bot. */
export function teksKapasitas(totalBox: number, batas: number | null | undefined): string | null {
  if (!batas) return null;
  return `${totalBox} dari kapasitas ${batas} box${totalBox > batas ? ` (lewat ${totalBox - batas})` : ""}`;
}

/**
 * Pesan peringatan bila draf membuat total box di tanggal kirimnya melewati kapasitas.
 * Perubahan yang tidak menambah box di tanggal itu tidak ditandai. Tanggal kosong dilewati.
 */
export function periksaKapasitas({ data, sasaran, itemAkhir, kapasitas }: {
  data: Pick<EkstraksiV1, "intent" | "item" | "kirim">;
  sasaran: Pick<PesananAktif, "tanggalKirim" | "item"> | null;
  itemAkhir: ItemPesanan[] | null;
  kapasitas: KapasitasHarian | null | undefined;
}): string | null {
  if (!kapasitas?.batas) return null;
  const terpakai = (tanggal: string) => kapasitas.boxPerTanggal[tanggal] ?? 0;
  let tanggal: string | null;
  let sebelum: number;
  let sesudah: number;
  if (data.intent === "pesanan_baru") {
    tanggal = data.kirim.tanggal;
    if (!tanggal) return null;
    sebelum = terpakai(tanggal);
    sesudah = sebelum + jumlahBox(data.item);
  } else if (data.intent === "ubah" && sasaran) {
    tanggal = data.kirim.tanggal ?? sasaran.tanggalKirim;
    if (!tanggal) return null;
    const boxLama = jumlahBox(sasaran.item);
    sebelum = terpakai(tanggal);
    // Pesanan lama sudah terhitung di tanggal lamanya; bila pindah, tanggal lama justru berkurang.
    sesudah = sebelum - (sasaran.tanggalKirim === tanggal ? boxLama : 0) + jumlahBox(itemAkhir ?? sasaran.item);
  } else {
    return null;
  }
  return sesudah > kapasitas.batas && sesudah > sebelum ? pesanKapasitas(tanggal, sesudah, kapasitas.batas) : null;
}
