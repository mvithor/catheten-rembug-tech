// Satu-satunya tempat status bayar, dibayar, dan sisa dihitung (Spek 02).
// Dua kueri untuk berapa pun barisnya: pesanan beserta item, lalu satu agregat pembayaran.
import { col, fn, Op, type Attributes, type Transaction, type WhereOptions } from "sequelize";
import type { ModelDb, Order, OrderItem } from "@/db/models";
import type { PesananRingkas } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";

export function hitungBayar(total: number, dibayar: number): Pick<PesananRingkas, "dibayar" | "sisa" | "statusBayar"> {
  const statusBayar = dibayar >= total ? "lunas" : dibayar > 0 ? "dp" : "belum_bayar";
  return { dibayar, sisa: Math.max(total - dibayar, 0), statusBayar };
}

type BarisPesanan = Attributes<Order> & { item?: Attributes<OrderItem>[] };

/** Terurut menurut tanggal kirim lalu jam; pesanan tanpa jam di belakang. */
export async function ambilPesananRingkas(
  accountId: string,
  where: WhereOptions<Attributes<Order>>,
  model?: ModelDb,
  transaction?: Transaction,
): Promise<PesananRingkas[]> {
  const kueri = kueriAkun(accountId, model);
  const pesanan = (await kueri.pesanan.findAll({ where, include: [{ association: "item" }], ...(transaction ? { transaction } : {}) }))
    .map((baris) => baris.get({ plain: true }) as BarisPesanan);
  if (!pesanan.length) return [];

  const jumlahBayar = await kueri.pembayaran.findAll({
    attributes: ["orderId", [fn("SUM", col("jumlah")), "dibayar"]],
    where: { orderId: { [Op.in]: pesanan.map(({ id }) => id) } },
    group: [col("order_id")],
    raw: true,
    ...(transaction ? { transaction } : {}),
  }) as unknown as { orderId: string; dibayar: string | number }[];
  const dibayar = new Map(jumlahBayar.map((baris) => [baris.orderId, Number(baris.dibayar)]));

  const urutan = (baris: BarisPesanan) => `${baris.tanggalKirim} ${baris.jamKirim ?? "99"}`;
  return pesanan
    .sort((a, b) => urutan(a).localeCompare(urutan(b)) || a.namaTampil.localeCompare(b.namaTampil))
    .map((baris) => {
      const item = (baris.item ?? []).map(({ namaMenu, jumlah, hargaSatuan }) => ({ namaMenu, jumlah, hargaSatuan }));
      return {
        id: baris.id,
        namaTampil: baris.namaTampil,
        tanggalKirim: baris.tanggalKirim,
        jamKirim: baris.jamKirim?.slice(0, 5) ?? null,
        cara: baris.cara,
        alamat: baris.alamat,
        status: baris.status,
        sumber: baris.sumber,
        item,
        totalBox: item.reduce((jumlah, satu) => jumlah + satu.jumlah, 0),
        total: baris.total,
        ...hitungBayar(baris.total, dibayar.get(baris.id) ?? 0),
      };
    });
}
