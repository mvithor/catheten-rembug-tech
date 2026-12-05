import { col, fn, Op, type Attributes, type Transaction } from "sequelize";
import type { Customer, InboxMessage, Order, OrderItem } from "@/db/models";
import type { SumberPesanan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { tanggalJakarta, type DrafMenunggu, type MenuAktif, type PelangganTersimpan, type PesananAktif } from "@/lib/periksa";
import { hitungBayar } from "./pesanan-ringkas";

type Kueri = ReturnType<typeof kueriAkun>;
type BarisSasaran = Attributes<Order> & {
  item?: Attributes<OrderItem>[];
  pelanggan?: Pick<Attributes<Customer>, "nama" | "namaLain"> | null;
};

export async function ambilMenuDraf(kueri: Kueri, transaction?: Transaction): Promise<MenuAktif[]> {
  const baris = await kueri.menu.findAll({
    attributes: ["id", "nama", "alias", "harga", "satuan", "aktif"],
    order: [["createdAt", "ASC"], ["nama", "ASC"]],
    transaction,
  });
  return baris.map((satu) => satu.get({ plain: true }));
}

export async function ambilSasaranDraf(kueri: Kueri, sekarang: Date, transaction?: Transaction): Promise<PesananAktif[]> {
  const baris = await kueri.pesanan.findAll({
    where: { status: "aktif", tanggalKirim: { [Op.gte]: tanggalJakarta(sekarang) } },
    include: [
      { association: "item", attributes: ["id", "menuItemId", "namaMenu", "jumlah", "hargaSatuan"] },
      { association: "pelanggan", attributes: ["id", "nama", "namaLain"] },
    ],
    transaction,
  });
  if (!baris.length) return [];
  const pesanan = baris.map((satu) => satu.get({ plain: true }) as BarisSasaran);
  const pembayaran = await kueri.pembayaran.findAll({
    attributes: ["orderId", [fn("SUM", col("jumlah")), "dibayar"]],
    where: { orderId: { [Op.in]: pesanan.map(({ id }) => id) } },
    group: [col("order_id")], raw: true, transaction,
  }) as unknown as { orderId: string; dibayar: number | string }[];
  const dibayar = new Map(pembayaran.map((p) => [p.orderId, Number(p.dibayar)]));
  return pesanan.map(({ id, namaTampil, tanggalKirim, jamKirim, total, item, pelanggan, cara, alamat }) => {
    return {
      id, namaTampil, tanggalKirim, jamKirim: jamKirim?.slice(0, 5) ?? null, total, cara, alamat,
      ...hitungBayar(total, dibayar.get(id) ?? 0),
      item: (item ?? []).map(({ menuItemId, namaMenu, jumlah, hargaSatuan }) =>
        ({ namaMenu, jumlah, hargaSatuan, ...(menuItemId ? { menuItemId } : {}) })),
      namaLain: pelanggan ? [pelanggan.nama, ...pelanggan.namaLain] : [],
    };
  });
}

/** Satu kueri: pembanding saran pembeda bila nama sama tetapi alamat/telepon beda. */
export async function ambilPelangganDraf(kueri: Kueri, transaction?: Transaction): Promise<PelangganTersimpan[]> {
  const baris = await kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain", "alamat", "telepon"], transaction });
  return baris.map((satu) => satu.get({ plain: true }));
}

/** Satu kueri untuk pembanding pesanan baru dan perubahan/pembayaran bersasaran sama. */
export async function ambilDrafMenunggu(kueri: Kueri, transaction?: Transaction): Promise<DrafMenunggu[]> {
  const baris = await kueri.draf.findAll({
    where: { status: "menunggu", jenis: { [Op.in]: ["pesanan_baru", "ubah", "info_bayar"] } },
    attributes: ["id", "data", "pemeriksaan", "orderId"],
    transaction,
  });
  return baris.map((satu) => {
    const { id, data, pemeriksaan, orderId } = satu.get({ plain: true });
    return { id, data, pemeriksaan, orderId };
  });
}

export async function ambilPesanDraf(kueri: Kueri, draftId: string, transaction?: Transaction) {
  const baris = await kueri.pesanMasuk.findAll({
    where: { draftId, tipe: { [Op.ne]: "tombol" } },
    order: [["diterimaPada", "ASC"], ["createdAt", "ASC"], ["id", "ASC"]],
    transaction,
  });
  return baris.map((pesan) => pesan.get({ plain: true }));
}

export function sumberDraf(pesan: Pick<Attributes<InboxMessage>, "sumber" | "tipe">[]): SumberPesanan {
  if (pesan.some(({ tipe }) => tipe === "suara")) return "suara";
  if (pesan.some(({ tipe }) => tipe === "foto")) return "foto";
  return pesan.some(({ sumber }) => sumber === "web") ? "web" : "chat";
}

export function sumberMediaDraf(pesan: Pick<Attributes<InboxMessage>, "tipe">[]) {
  return pesan.flatMap(({ tipe }) => tipe === "foto" || tipe === "suara" ? [tipe] : []);
}

export function teksPesanDraf(pesan: { isi: string | null; transkrip?: string | null }[]): string {
  return pesan.map(({ isi, transkrip }) => [isi, transkrip].filter(Boolean).join("\n")).filter(Boolean).join("\n");
}
