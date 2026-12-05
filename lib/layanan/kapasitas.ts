// Kapasitas masak harian (box). Angka dari database; aturan peringatannya di lib/periksa/kapasitas.
import { col, fn, literal, Op, type Transaction } from "sequelize";
import { kueriAkun } from "@/lib/db";
import type { KapasitasHarian } from "@/lib/periksa/kapasitas";
import { tanggalJakarta } from "@/lib/periksa/tanggal";

type Kueri = ReturnType<typeof kueriAkun>;

export async function ambilBatasKapasitas(kueri: Kueri, transaction?: Transaction): Promise<number | null> {
  const akun = await kueri.akun.findOne({ attributes: ["kapasitasBoxHarian"], raw: true, ...(transaction ? { transaction } : {}) });
  return (akun as { kapasitasBoxHarian?: number | null } | null)?.kapasitasBoxHarian ?? null;
}

/**
 * Kapasitas akun dan pemakaiannya per tanggal kirim, `dari` sampai `sampai` (atau seterusnya).
 * Kapasitas kosong: satu kueri, tanpa agregat. Selain itu satu kueri agregat, berapa pun banyak
 * pesanannya: jumlah semua item dan tanda ada satuan selain box (join menu_items).
 */
export async function ambilKapasitas(
  kueri: Kueri,
  { dari, sampai }: { dari: string; sampai?: string },
  transaction?: Transaction,
): Promise<KapasitasHarian | null> {
  const batas = await ambilBatasKapasitas(kueri, transaction);
  if (!batas) return null;
  const baris = await kueri.pesanan.findAll({
    attributes: [
      "tanggalKirim",
      [fn("SUM", col("item.jumlah")), "box"],
      [fn("BOOL_OR", literal(`"item->menu"."satuan" <> 'box'`)), "satuanLain"],
    ],
    where: {
      status: { [Op.ne]: "batal" },
      tanggalKirim: sampai ? { [Op.between]: [dari, sampai] } : { [Op.gte]: dari },
    },
    include: [{ association: "item", attributes: [], include: [{ association: "menu", attributes: [] }] }],
    group: [col("Order.tanggal_kirim")],
    raw: true,
    ...(transaction ? { transaction } : {}),
  }) as unknown as { tanggalKirim: string; box: string | number | null; satuanLain: boolean | null }[];
  return {
    batas,
    boxPerTanggal: Object.fromEntries(baris.map(({ tanggalKirim, box }) => [tanggalKirim, Number(box ?? 0)])),
    satuanLainPerTanggal: Object.fromEntries(baris.map(({ tanggalKirim, satuanLain }) => [tanggalKirim, Boolean(satuanLain)])),
  };
}

/** Bahan pemeriksaan kapasitas untuk draf: semua tanggal kirim mulai hari ini. */
export function ambilKapasitasDraf(kueri: Kueri, sekarang: Date, transaction?: Transaction) {
  return ambilKapasitas(kueri, { dari: tanggalJakarta(sekarang) }, transaction);
}

/** Hanya pesanan baru dan perubahan yang menambah box; jenis lain tidak membaca database. */
export function kapasitasUntuk(jenis: string, kueri: Kueri, sekarang: Date, transaction?: Transaction) {
  return jenis === "pesanan_baru" || jenis === "ubah" ? ambilKapasitasDraf(kueri, sekarang, transaction) : Promise.resolve(null);
}
