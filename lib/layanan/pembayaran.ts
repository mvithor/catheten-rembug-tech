// Catat pembayaran (Spek 05), dan galat usaha yang dipakai layanan tulis dasbor.
import type { Attributes, Transaction } from "sequelize";
import type { Order } from "@/db/models";
import type { CatatPembayaran, PesananRingkas, StatusGalatApi } from "@/lib/kontrak";
import { getDb, kueriAkun } from "@/lib/db";
import { formatUang } from "@/lib/format";
import { ambilPesananRingkas, hitungBayar } from "./pesanan-ringkas";

/** Galat yang pesannya aman dan memang untuk dibaca pengguna. */
export class GalatLayanan extends Error {
  constructor(readonly status: StatusGalatApi, readonly galat: string, pesan: string) {
    super(pesan);
    this.name = "GalatLayanan";
  }
}

export const MAKS_INTEGER = 2_147_483_647;

/** Kolom varchar menolak lebih dari 255 karakter. */
export function periksaPanjang(label: string, teks: string) {
  if (teks.length > 255) throw new GalatLayanan(400, "terlalu_panjang", `${label} paling panjang 255 karakter.`);
  return teks;
}

export type DbTulis = Pick<ReturnType<typeof getDb>, "sequelize" | "model">;

/** Kunci baris pesanan sampai transaksi selesai, agar dua tulisan tidak saling menimpa. */
export async function kunciPesanan(
  kueri: ReturnType<typeof kueriAkun>,
  id: string,
  transaction: Transaction,
): Promise<Attributes<Order>> {
  const baris = await kueri.pesanan.findOne({ where: { id }, transaction, lock: transaction.LOCK.UPDATE });
  if (!baris) throw new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
  const pesanan = baris.get({ plain: true });
  if (pesanan.status === "batal") {
    throw new GalatLayanan(409, "pesanan_batal", "Pesanan ini sudah dibatalkan.");
  }
  return pesanan;
}

/** Sequelize melewati update updatedAt saja. Tulis total yang sama bila hanya item/pembayaran berubah. */
export function tulisPerubahanPesanan(
  kueri: ReturnType<typeof kueriAkun>, pesanan: Pick<Attributes<Order>, "id" | "total" | "updatedAt">,
  ubah: Partial<Attributes<Order>>, transaction: Transaction,
) {
  const data = Object.keys(ubah).length ? ubah : { total: pesanan.total };
  const waktuLama = new Date(pesanan.updatedAt ?? 0).getTime() || 0;
  const updatedAt = new Date(Math.max(Date.now(), waktuLama + 1));
  return kueri.pesanan.update({ ...data, updatedAt }, { where: { id: pesanan.id }, transaction, silent: true });
}

export async function ringkasSatu(accountId: string, id: string, db: DbTulis): Promise<PesananRingkas> {
  const [pesanan] = await ambilPesananRingkas(accountId, { id }, db.model);
  if (!pesanan) throw new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
  return pesanan;
}

export async function catatPembayaran(
  accountId: string,
  orderId: string,
  { jumlah, cara, tanggal, catatan }: CatatPembayaran,
  db: DbTulis = getDb(),
): Promise<PesananRingkas> {
  const catatanRapi = periksaPanjang("Catatan", catatan?.trim() ?? "") || null;
  const kueri = kueriAkun(accountId, db.model);

  await db.sequelize.transaction(async (transaction) => {
    const pesanan = await kunciPesanan(kueri, orderId, transaction);
    const lama = await kueri.pembayaran.findAll({ attributes: ["jumlah"], where: { orderId }, transaction });
    const { dibayar, sisa } = hitungBayar(
      pesanan.total,
      lama.reduce((total, baris) => total + baris.getDataValue("jumlah"), 0),
    );
    // Sama dengan Setujui: pembayaran tidak boleh melebihi sisa. Ini juga menahan kirim ganda pelunasan.
    if (sisa === 0) throw new GalatLayanan(409, "sudah_lunas", "Pesanan ini sudah lunas.");
    if (jumlah > sisa) {
      throw new GalatLayanan(409, "melebihi_sisa", `Nominal melebihi sisa pembayaran ${formatUang(sisa)}.`);
    }

    await kueri.pembayaran.create(
      { orderId, jumlah, cara: cara ?? null, tanggal, catatan: catatanRapi, draftId: null },
      { transaction },
    );
    await tulisPerubahanPesanan(kueri, pesanan, {}, transaction);
    await kueri.riwayatPesanan.create({
      orderId,
      draftId: null,
      jenis: "bayar",
      keterangan: `Pembayaran ${formatUang(jumlah)} dicatat.`,
      sebelum: { dibayar },
      sesudah: { dibayar: dibayar + jumlah },
    }, { transaction });
  });

  return ringkasSatu(accountId, orderId, db);
}
