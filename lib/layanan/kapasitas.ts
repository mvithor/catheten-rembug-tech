// Kapasitas masak harian (box). Angka dari database; aturan peringatannya di lib/periksa/kapasitas.
import { col, fn, Op, type Transaction } from "sequelize";
import { kueriAkun } from "@/lib/db";
import type { KapasitasHarian } from "@/lib/periksa/kapasitas";
import { tanggalJakarta } from "@/lib/periksa/tanggal";

type Kueri = ReturnType<typeof kueriAkun>;

export async function ambilBatasKapasitas(kueri: Kueri, transaction?: Transaction): Promise<number | null> {
  const akun = await kueri.akun.findOne({ attributes: ["kapasitasBoxHarian"], raw: true, ...(transaction ? { transaction } : {}) });
  return (akun as { kapasitasBoxHarian?: number | null } | null)?.kapasitasBoxHarian ?? null;
}

/**
 * Bahan pemeriksaan kapasitas untuk draf. Kapasitas kosong: satu kueri, tanpa agregat.
 * Selain itu satu kueri agregat box per tanggal kirim (mulai hari ini), berapa pun banyak pesanannya.
 */
export async function ambilKapasitasDraf(
  kueri: Kueri,
  sekarang: Date,
  transaction?: Transaction,
): Promise<KapasitasHarian | null> {
  const batas = await ambilBatasKapasitas(kueri, transaction);
  if (!batas) return null;
  const baris = await kueri.pesanan.findAll({
    attributes: ["tanggalKirim", [fn("SUM", col("item.jumlah")), "box"]],
    where: { status: { [Op.ne]: "batal" }, tanggalKirim: { [Op.gte]: tanggalJakarta(sekarang) } },
    include: [{ association: "item", attributes: [] }],
    group: [col("Order.tanggal_kirim")],
    raw: true,
    ...(transaction ? { transaction } : {}),
  }) as unknown as { tanggalKirim: string; box: string | number | null }[];
  return { batas, boxPerTanggal: Object.fromEntries(baris.map(({ tanggalKirim, box }) => [tanggalKirim, Number(box ?? 0)])) };
}

/** Hanya pesanan baru dan perubahan yang menambah box; jenis lain tidak membaca database. */
export function kapasitasUntuk(jenis: string, kueri: Kueri, sekarang: Date, transaction?: Transaction) {
  return jenis === "pesanan_baru" || jenis === "ubah" ? ambilKapasitasDraf(kueri, sekarang, transaction) : Promise.resolve(null);
}
