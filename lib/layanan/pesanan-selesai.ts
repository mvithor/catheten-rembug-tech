// Tandai pesanan selesai (sudah diantar atau diambil). Dipakai tombol web dan Setujui kartu WhatsApp.
import { Op, type Attributes, type Transaction } from "sequelize";
import type { Order } from "@/db/models";
import { KETERANGAN_SELESAI, type PesananRingkas } from "@/lib/kontrak";
import { getDb, kueriAkun } from "@/lib/db";
import { GalatLayanan, ringkasSatu, tulisPerubahanPesanan, type DbTulis } from "./pembayaran";

export { KETERANGAN_SELESAI };
export const ALASAN_TOLAK_PESANAN_SELESAI = "Pesanan sudah selesai";
export const PESAN_SUDAH_SELESAI = "Pesanan ini sudah ditandai selesai.";
export const PESAN_SELESAI_BATAL = "Pesanan yang sudah dibatalkan tidak bisa ditandai selesai.";

type Kueri = ReturnType<typeof kueriAkun>;
type Perubahan = { pesanan: Attributes<Order>; sebelum: { status: "aktif" }; sesudah: { status: "selesai" } };

/**
 * Inti tandai selesai di dalam transaksi pemanggil: aktif menjadi selesai, selain itu 409.
 * Draf ubah, batal, dan selesai yang menunggu untuk pesanan ini ditolak, karena pesanan selesai
 * tidak bisa diubah atau dibatalkan. Draf info bayar dibiarkan: bayar setelah antar itu wajar.
 * Urutan kunci draf (urut id) lalu pesanan, sama dengan batalkanPesanan dan putuskanDraf.
 * `syarat` dijalankan setelah pesanan terkunci; pesan yang dikembalikannya menjadi 409 tanpa tulisan.
 */
export async function terapkanSelesai(
  kueri: Kueri,
  id: string,
  transaction: Transaction,
  { kecualiDraf, syarat }: { kecualiDraf?: string; syarat?: (pesanan: Attributes<Order>) => string | null } = {},
): Promise<Perubahan> {
  const drafSasaran = {
    orderId: id,
    status: "menunggu" as const,
    jenis: { [Op.in]: ["ubah", "batal", "selesai"] as ("ubah" | "batal" | "selesai")[] },
    ...(kecualiDraf ? { id: { [Op.ne]: kecualiDraf } } : {}),
  };
  const drafMenunggu = await kueri.draf.findAll({
    attributes: ["id"], where: drafSasaran, order: [["id", "ASC"]], transaction, lock: transaction.LOCK.UPDATE,
  });
  const baris = await kueri.pesanan.findOne({ where: { id }, transaction, lock: transaction.LOCK.UPDATE });
  if (!baris) throw new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
  const pesanan = baris.get({ plain: true });
  if (pesanan.status === "batal") throw new GalatLayanan(409, "pesanan_batal", PESAN_SELESAI_BATAL);
  if (pesanan.status === "selesai") throw new GalatLayanan(409, "pesanan_selesai", PESAN_SUDAH_SELESAI);
  const alasan = syarat?.(pesanan);
  if (alasan) throw new GalatLayanan(409, "kartu_lama", alasan);

  if (drafMenunggu.length) {
    await kueri.draf.update({
      status: "ditolak", ditolakPada: new Date(), alasanTolak: ALASAN_TOLAK_PESANAN_SELESAI,
    }, { where: drafSasaran, transaction });
  }
  await tulisPerubahanPesanan(kueri, pesanan, { status: "selesai" }, transaction);
  return { pesanan, sebelum: { status: "aktif" }, sesudah: { status: "selesai" } };
}

/** Dari web. Satu transaksi: status, penolakan draf yang tidak berlaku lagi, dan satu baris riwayat. */
export async function tandaiSelesai(accountId: string, id: string, db: DbTulis = getDb()): Promise<PesananRingkas> {
  const kueri = kueriAkun(accountId, db.model);
  await db.sequelize.transaction(async (transaction) => {
    // Kunci akun dulu, sama dengan putuskanDraf dan ubahPesanan, agar kunci draf tidak saling menunggu.
    await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    const { sebelum, sesudah } = await terapkanSelesai(kueri, id, transaction);
    // Riwayat memakai jenis "ubah" agar enum order_events tidak perlu diubah; keterangannya jelas.
    await kueri.riwayatPesanan.create({
      orderId: id, draftId: null, jenis: "ubah", keterangan: KETERANGAN_SELESAI, sebelum, sesudah,
    }, { transaction });
  });
  return ringkasSatu(accountId, id, db);
}
