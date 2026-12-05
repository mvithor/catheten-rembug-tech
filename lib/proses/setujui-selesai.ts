// Setujui kartu "selesai": memanggil inti layanan yang sama dengan tombol web, di transaksi putuskanDraf.
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import type { kueriAkun } from "@/lib/db";
import { GalatLayanan } from "@/lib/layanan/pembayaran";
import { terapkanSelesai } from "@/lib/layanan/pesanan-selesai";
import type { Perubahan } from "./setujui";

type KonteksSelesai = {
  kueri: ReturnType<typeof kueriAkun>;
  draf: Pick<Attributes<Draft>, "id" | "orderId">;
  transaction: Transaction;
};

export async function setujuiSelesai(
  { kueri, draf, transaction }: KonteksSelesai,
): Promise<Perubahan | { status: "belum_lengkap"; pesan: string }> {
  if (!draf.orderId) return { status: "belum_lengkap", pesan: "Pilih pesanan yang dimaksud sebelum menyetujui." };
  try {
    // Galat dilempar sebelum ada tulisan, jadi transaksi tetap bersih saat dijawab belum lengkap.
    const { sebelum, sesudah } = await terapkanSelesai(kueri, draf.orderId, transaction, { kecualiDraf: draf.id });
    return { orderId: draf.orderId, jenis: "ubah", sebelum, sesudah };
  } catch (galat) {
    if (galat instanceof GalatLayanan) return { status: "belum_lengkap", pesan: galat.message };
    throw galat;
  }
}
