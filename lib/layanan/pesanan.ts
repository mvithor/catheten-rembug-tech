// Daftar dan detail pesanan (Spek 05). Status bayar, dibayar, dan sisa berasal dari pesanan-ringkas.ts.
import { Op, type Attributes, type WhereOptions } from "sequelize";
import type { ModelDb, Order } from "@/db/models";
import {
  PesananDetailSchema,
  type DaftarPesanan,
  type PesananDetail,
  type PesananRingkas,
  type QueryDaftarPesanan,
  type StatusBayar,
} from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { formatTanggal, formatUang } from "@/lib/format";
import { ambilPesananRingkas } from "./pesanan-ringkas";

type Saring = Pick<QueryDaftarPesanan, "status" | "cari" | "hal" | "per">;

/** Hitungan murni. Pesanan batal hanya tampil di "semua": tidak punya tagihan. */
export function susunDaftarPesanan(pesanan: PesananRingkas[], { status, cari, hal, per }: Saring): DaftarPesanan {
  const kunci = cari?.toLowerCase() ?? "";
  const cocok = kunci
    ? pesanan.filter((baris) => [baris.namaTampil, ...baris.item.map((item) => item.namaMenu)]
      .some((teks) => teks.toLowerCase().includes(kunci)))
    : pesanan;
  const berstatus = (nilai: StatusBayar) =>
    cocok.filter((baris) => baris.status !== "batal" && baris.statusBayar === nilai);
  const terpilih = !status || status === "semua" ? cocok : berstatus(status);

  return {
    baris: terpilih.slice((hal - 1) * per, hal * per),
    total: terpilih.length,
    jumlahPerStatus: {
      semua: cocok.length,
      belumBayar: berstatus("belum_bayar").length,
      dp: berstatus("dp").length,
      lunas: berstatus("lunas").length,
    },
  };
}

/** Syarat kolom untuk rentang tanggal kirim; ujung yang kosong tidak membatasi. */
export function saringTanggalKirim(dari?: string, sampai?: string): WhereOptions<Attributes<Order>> {
  if (!dari && !sampai) return {};
  return { tanggalKirim: { ...(dari ? { [Op.gte]: dari } : {}), ...(sampai ? { [Op.lte]: sampai } : {}) } };
}

/** Terurut menurut tanggal kirim lalu jam. Dua kueri untuk berapa pun barisnya. */
export async function daftarPesanan(
  accountId: string,
  saring: QueryDaftarPesanan,
  model?: ModelDb,
): Promise<DaftarPesanan> {
  // Status bayar diturunkan dari pembayaran, jadi disaring dan dipotong per halaman setelah dihitung.
  const pesanan = await ambilPesananRingkas(accountId, {
    ...saringTanggalKirim(saring.dari, saring.sampai),
    ...(saring.cara ? { cara: saring.cara } : {}),
  }, model);
  return susunDaftarPesanan(pesanan, saring);
}

/** Teks yang disalin pemilik untuk menagih. Null bila tidak ada yang ditagih. */
export function teksTagihan(pesanan: PesananRingkas, satuan: Map<string, string> = new Map()): string | null {
  if (pesanan.status === "batal" || pesanan.sisa <= 0) return null;
  const sapa = pesanan.namaTampil === "Tanpa nama" ? "Halo" : `Halo ${pesanan.namaTampil}`;
  const isi = pesanan.item
    .map((item) => `${item.jumlah} ${satuan.get(item.namaMenu) ?? "box"} ${item.namaMenu}`)
    .join(", ");
  const tanggal = formatTanggal(pesanan.tanggalKirim).replace(",", "");
  return `${sapa}, sisa pembayaran ${isi} untuk ${tanggal} sebesar ${formatUang(pesanan.sisa)}. Terima kasih.`;
}

/** Null bila pesanan tidak ada di akun ini. Jumlah kueri tetap. */
export async function detailPesanan(accountId: string, id: string, model?: ModelDb): Promise<PesananDetail | null> {
  const kueri = kueriAkun(accountId, model);
  const pesanan = await kueri.pesanan.findOne({ where: { id }, attributes: ["kutipan"] });
  if (!pesanan) return null;

  const [[ringkas], riwayat, pembayaran, menu] = await Promise.all([
    ambilPesananRingkas(accountId, { id }, model),
    kueri.riwayatPesanan.findAll({ where: { orderId: id }, order: [["createdAt", "ASC"]] }),
    kueri.pembayaran.findAll({ where: { orderId: id }, order: [["tanggal", "ASC"], ["createdAt", "ASC"]] }),
    kueri.menu.findAll({ attributes: ["nama", "satuan"] }),
  ]);
  if (!ringkas) return null;

  // Kutipan lama yang bentuknya tidak dikenal tidak boleh menggagalkan halaman.
  const kutipan = PesananDetailSchema.shape.kutipan.safeParse(pesanan.getDataValue("kutipan"));
  const satuan = new Map<string, string>(menu.map((baris) => [baris.getDataValue("nama"), baris.getDataValue("satuan")]));

  return {
    ...ringkas,
    kutipan: kutipan.success ? kutipan.data : null,
    riwayat: riwayat.map((baris) => ({
      jenis: baris.getDataValue("jenis"),
      keterangan: baris.getDataValue("keterangan"),
      waktu: baris.getDataValue("createdAt").toISOString(),
    })),
    pembayaran: pembayaran.map((baris) => ({
      jumlah: baris.getDataValue("jumlah"),
      cara: baris.getDataValue("cara"),
      tanggal: baris.getDataValue("tanggal"),
      catatan: baris.getDataValue("catatan"),
    })),
    teksTagihan: teksTagihan(ringkas, satuan),
  };
}
