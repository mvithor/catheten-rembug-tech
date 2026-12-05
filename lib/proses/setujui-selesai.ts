// Setujui kartu "selesai": memanggil inti layanan yang sama dengan tombol web, di transaksi putuskanDraf.
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import type { kueriAkun } from "@/lib/db";
import { GalatLayanan } from "@/lib/layanan/pembayaran";
import { terapkanSelesai } from "@/lib/layanan/pesanan-selesai";
import { formatTanggal } from "@/lib/format";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import type { Perubahan } from "./setujui";

type KonteksSelesai = {
  kueri: ReturnType<typeof kueriAkun>;
  draf: Pick<Attributes<Draft>, "id" | "orderId" | "createdAt">;
  transaction: Transaction;
  sekarang: Date;
};

export const PESAN_SELESAI_BERUBAH = "Pesanan ini sudah berubah sejak kartu dibuat. Teruskan ulang pesannya.";
export const pesanSelesaiMendatang = (tanggal: string) =>
  `Pesanan ini sekarang dijadwalkan ${formatTanggal(tanggal)}, jadi belum bisa ditandai selesai.`;

/** Postgres menyimpan mikrodetik, Date hanya milidetik: berubah bila paling sedikit 1 ms sesudah kartu dibuat. */
export function berubahSejak(updatedAt: Date | string | null | undefined, sejak: Date | string) {
  if (!updatedAt) return false;
  return new Date(updatedAt).getTime() >= new Date(sejak).getTime() + 1;
}

export async function setujuiSelesai(
  { kueri, draf, transaction, sekarang }: KonteksSelesai,
): Promise<Perubahan | { status: "belum_lengkap"; pesan: string }> {
  if (!draf.orderId) return { status: "belum_lengkap", pesan: "Pilih pesanan yang dimaksud sebelum menyetujui." };
  try {
    // Galat dilempar sebelum ada tulisan, jadi transaksi tetap bersih saat dijawab belum lengkap.
    // Kartu lama: pesanan dijadwal ulang ke tanggal mendatang atau diubah sesudah kartu dibuat.
    const syarat = (pesanan: { tanggalKirim: string; updatedAt?: Date | null }) => {
      if (pesanan.tanggalKirim > tanggalJakarta(sekarang)) return pesanSelesaiMendatang(pesanan.tanggalKirim);
      return berubahSejak(pesanan.updatedAt, draf.createdAt) ? PESAN_SELESAI_BERUBAH : null;
    };
    const { sebelum, sesudah } = await terapkanSelesai(kueri, draf.orderId, transaction, { kecualiDraf: draf.id, syarat });
    return { orderId: draf.orderId, jenis: "ubah", sebelum, sesudah };
  } catch (galat) {
    if (galat instanceof GalatLayanan) return { status: "belum_lengkap", pesan: galat.message };
    throw galat;
  }
}
