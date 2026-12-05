import { Op, type Attributes, type Transaction } from "sequelize";
import type { Customer, InboxMessage, Order, OrderItem } from "@/db/models";
import type { SumberPesanan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { tanggalJakarta, type DrafMenunggu, type MenuAktif, type PesananAktif } from "@/lib/periksa";

type Kueri = ReturnType<typeof kueriAkun>;
type BarisSasaran = Attributes<Order> & {
  item?: Attributes<OrderItem>[];
  pelanggan?: Pick<Attributes<Customer>, "nama" | "namaLain"> | null;
};

export async function ambilMenuDraf(kueri: Kueri, transaction?: Transaction): Promise<MenuAktif[]> {
  const baris = await kueri.menu.findAll({
    where: { aktif: true },
    attributes: ["id", "nama", "alias", "harga", "satuan"],
    transaction,
  });
  return baris.map((satu) => satu.get({ plain: true }));
}

export async function ambilSasaranDraf(kueri: Kueri, sekarang: Date, transaction?: Transaction): Promise<PesananAktif[]> {
  const baris = await kueri.pesanan.findAll({
    where: { status: "aktif", tanggalKirim: { [Op.gte]: tanggalJakarta(sekarang) } },
    include: [
      { association: "item", attributes: ["id", "namaMenu", "jumlah", "hargaSatuan"] },
      { association: "pelanggan", attributes: ["id", "nama", "namaLain"] },
    ],
    transaction,
  });
  return baris.map((satu) => {
    const { id, namaTampil, tanggalKirim, jamKirim, total, item, pelanggan } = satu.get({ plain: true }) as BarisSasaran;
    return {
      id, namaTampil, tanggalKirim, jamKirim: jamKirim?.slice(0, 5) ?? null, total,
      item: (item ?? []).map(({ namaMenu, jumlah, hargaSatuan }) => ({ namaMenu, jumlah, hargaSatuan })),
      namaLain: pelanggan ? [pelanggan.nama, ...pelanggan.namaLain] : [],
    };
  });
}

/** Draf pesanan baru yang menunggu, untuk peringatan ganda. Satu kueri. */
export async function ambilDrafMenunggu(kueri: Kueri, transaction?: Transaction): Promise<DrafMenunggu[]> {
  const baris = await kueri.draf.findAll({
    where: { status: "menunggu", jenis: "pesanan_baru" },
    attributes: ["id", "data"],
    transaction,
  });
  return baris.map((satu) => {
    const { id, data } = satu.get({ plain: true });
    return { id, data };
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

export function teksPesanDraf(pesan: { isi: string | null; transkrip?: string | null }[]): string {
  return pesan.map(({ isi, transkrip }) => [isi, transkrip].filter(Boolean).join("\n")).filter(Boolean).join("\n");
}
