// Pembayaran menurut tanggal bayarnya. Halaman web menjumlahkan menurut tanggal kirim pesanan,
// jadi hitungan "hari itu" ada di sini.
import { Op } from "sequelize";
import type { ModelDb } from "@/db/models";
import { kueriAkun } from "@/lib/db";

/** `dari` null: semua pembayaran sampai `sampai`. */
export async function ambilUangMasuk(accountId: string, dari: string | null, sampai: string, model?: ModelDb) {
  const kueri = kueriAkun(accountId, model);
  const bayar = (await kueri.pembayaran.findAll({
    attributes: ["orderId", "jumlah"],
    where: { tanggal: dari ? { [Op.between]: [dari, sampai] } : { [Op.lte]: sampai } },
    order: [["tanggal", "ASC"], ["createdAt", "ASC"]],
  })).map((baris) => baris.get({ plain: true }));
  const pesanan = new Map(bayar.length
    ? (await kueri.pesanan.findAll({
      attributes: ["id", "namaTampil", "status"],
      where: { id: { [Op.in]: [...new Set(bayar.map(({ orderId }) => orderId))] } },
    })).map((baris) => baris.get({ plain: true })).map((satu) => [satu.id, satu])
    : []);

  return {
    jumlah: bayar.reduce((total, satu) => total + satu.jumlah, 0),
    /** Bagian yang berasal dari pesanan batal, agar pemilik tahu. */
    dariBatal: bayar.filter(({ orderId }) => pesanan.get(orderId)?.status === "batal")
      .reduce((total, satu) => total + satu.jumlah, 0),
    pembayaran: bayar.map(({ orderId, jumlah }) => ({
      orderId, jumlah, nama: pesanan.get(orderId)?.namaTampil ?? "Tanpa nama",
    })),
  };
}
