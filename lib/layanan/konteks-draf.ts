import { col, fn, Op, type Attributes, type Transaction } from "sequelize";
import type { Customer, InboxMessage, Order, OrderItem } from "@/db/models";
import type { JenisDraf, StatusPesanan, SumberPesanan } from "@/lib/kontrak";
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

/**
 * Bawaan: pesanan aktif mulai hari ini (sasaran ubah dan batal). `status` menambah pesanan selesai
 * untuk info bayar; `dari` memundurkan batas tanggal untuk kartu selesai.
 */
export async function ambilSasaranDraf(
  kueri: Kueri, sekarang: Date, transaction?: Transaction,
  opsi: { status?: StatusPesanan[]; dari?: string } = {},
): Promise<PesananAktif[]> {
  const status = opsi.status ?? ["aktif"];
  const baris = await kueri.pesanan.findAll({
    where: {
      status: status.length === 1 ? status[0] : { [Op.in]: status },
      tanggalKirim: { [Op.gte]: opsi.dari ?? tanggalJakarta(sekarang) },
    },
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
  return pesanan.map(({ id, namaTampil, tanggalKirim, jamKirim, total, item, pelanggan, cara, alamat, status }) => {
    return {
      id, namaTampil, tanggalKirim, status, jamKirim: jamKirim?.slice(0, 5) ?? null, total, cara, alamat,
      ...hitungBayar(total, dibayar.get(id) ?? 0),
      item: (item ?? []).map(({ menuItemId, namaMenu, jumlah, hargaSatuan }) =>
        ({ namaMenu, jumlah, hargaSatuan, ...(menuItemId ? { menuItemId } : {}) })),
      namaLain: pelanggan ? [pelanggan.nama, ...pelanggan.namaLain] : [],
    };
  });
}

/** Batas mundur tanggal kirim untuk kartu selesai: pesanan lama yang belum ditandai tetap bisa dipilih. */
export const HARI_MUNDUR_SELESAI = 14;

export function tanggalMundur(tanggal: string, hari: number) {
  const hasil = new Date(`${tanggal}T00:00:00Z`);
  hasil.setUTCDate(hasil.getUTCDate() - hari);
  return hasil.toISOString().slice(0, 10);
}

/** Sasaran yang ditampilkan di kartu menurut jenis draf. Info bayar boleh menunjuk pesanan selesai. */
export function ambilSasaranKartu(kueri: Kueri, jenis: JenisDraf, sekarang: Date, transaction?: Transaction) {
  if (jenis === "pesanan_baru") return Promise.resolve([]);
  if (jenis === "selesai") {
    return ambilSasaranDraf(kueri, sekarang, transaction, {
      dari: tanggalMundur(tanggalJakarta(sekarang), HARI_MUNDUR_SELESAI),
    });
  }
  if (jenis !== "info_bayar") return ambilSasaranDraf(kueri, sekarang, transaction);
  // Bayar setelah antar: pesanan selesai sampai 14 hari ke belakang; pesanan aktif tetap mulai hari ini.
  const hariIni = tanggalJakarta(sekarang);
  return ambilSasaranDraf(kueri, sekarang, transaction, {
    status: ["aktif", "selesai"], dari: tanggalMundur(hariIni, HARI_MUNDUR_SELESAI),
  }).then((daftar) => daftar.filter((p) => p.tanggalKirim >= hariIni || p.status === "selesai"));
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
