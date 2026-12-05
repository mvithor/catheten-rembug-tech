// Penjualan (Spek 05): total pesanan tidak batal pada bulan kirim; uang masuk = pembayaran pesanan itu.
import { Op, type Attributes, type WhereOptions } from "sequelize";
import type { ModelDb, Order } from "@/db/models";
import type { Penjualan, PesananRingkas } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { kunciRekapMenu, samakan } from "@/lib/periksa/perubahan";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { ambilPesananRingkas } from "./pesanan-ringkas";

const BULAN_GRAFIK = 6;
const BANYAK_TAGIHAN = 5;
const BANYAK_MENU = 5;
const BANYAK_PELANGGAN = 10;

function geserBulan(bulan: string, selisih: number) {
  const [tahun, nomor] = bulan.split("-").map(Number);
  return new Date(Date.UTC(tahun, nomor - 1 + selisih, 1)).toISOString().slice(0, 7);
}

const jumlahkan = <T>(daftar: T[], nilai: (satu: T) => number) => daftar.reduce((total, satu) => total + nilai(satu), 0);

/** Id pesanan ke pelanggannya (id dan nama terkini). */
type PelangganPesanan = ReadonlyMap<string, { id: string; nama: string }>;

/**
 * Hitungan murni. `pesanan` tidak memuat yang batal. Pelanggan terbesar dikelompokkan per pelanggan
 * seperti halaman Pelanggan; pesanan tanpa data pelanggan dikelompokkan menurut nama dinormalkan.
 */
export function susunPenjualan(
  bulan: string, pesanan: PesananRingkas[], pemilik: PelangganPesanan = new Map(),
): Penjualan {
  const padaBulan = (satu: string) => pesanan.filter((baris) => baris.tanggalKirim.startsWith(satu));
  const bulanIni = padaBulan(bulan);

  const menu = new Map<string, { namaMenu: string; jumlah: number; nilai: number }>();
  for (const { namaMenu, jumlah, hargaSatuan } of bulanIni.flatMap((baris) => baris.item)) {
    const kunci = kunciRekapMenu(namaMenu);
    const satu = menu.get(kunci) ?? { namaMenu, jumlah: 0, nilai: 0 };
    satu.jumlah += jumlah;
    satu.nilai += jumlah * hargaSatuan;
    menu.set(kunci, satu);
  }
  const pelanggan = new Map<string, { nama: string; pesanan: number; nilai: number }>();
  for (const { id, namaTampil, total } of bulanIni) {
    const milik = pemilik.get(id);
    if (!milik && namaTampil === "Tanpa nama") continue;
    const kunci = milik?.id ?? `nama:${samakan(namaTampil)}`;
    const satu = pelanggan.get(kunci) ?? { nama: milik?.nama ?? namaTampil, pesanan: 0, nilai: 0 };
    satu.pesanan += 1;
    satu.nilai += total;
    pelanggan.set(kunci, satu);
  }

  return {
    penjualan: jumlahkan(bulanIni, (baris) => baris.total),
    uangMasuk: jumlahkan(bulanIni, (baris) => baris.dibayar),
    belumDibayar: jumlahkan(bulanIni, (baris) => baris.sisa),
    jumlahPesanan: bulanIni.length,
    jumlahBox: jumlahkan(bulanIni, (baris) => baris.totalBox),
    bulanLalu: jumlahkan(padaBulan(geserBulan(bulan, -1)), (baris) => baris.total),
    grafik: Array.from({ length: BULAN_GRAFIK }, (_, urutan) => {
      const satu = geserBulan(bulan, urutan - BULAN_GRAFIK + 1);
      return { bulan: satu, nilai: jumlahkan(padaBulan(satu), (baris) => baris.total) };
    }),
    tagihanTerbesar: bulanIni.filter((baris) => baris.sisa > 0)
      .sort((a, b) => b.sisa - a.sisa).slice(0, BANYAK_TAGIHAN),
    menuTerlaris: [...menu.values()].sort((a, b) => b.jumlah - a.jumlah || b.nilai - a.nilai).slice(0, BANYAK_MENU),
    pelangganTerbesar: [...pelanggan.values()].sort((a, b) => b.nilai - a.nilai).slice(0, BANYAK_PELANGGAN),
  };
}

async function pelangganPerPesanan(
  accountId: string, where: WhereOptions<Attributes<Order>>, model?: ModelDb,
): Promise<PelangganPesanan> {
  const baris = await kueriAkun(accountId, model).pesanan.findAll({
    attributes: ["id", "customerId"],
    where,
    include: [{ association: "pelanggan", attributes: ["nama"], required: true }],
  });
  return new Map(baris.flatMap((satu) => {
    const { id, customerId, pelanggan } = satu.get({ plain: true }) as
      { id: string; customerId: string | null; pelanggan?: { nama: string } | null };
    return customerId && pelanggan ? [[id, { id: customerId, nama: pelanggan.nama }] as const] : [];
  }));
}

/** `bulan` "YYYY-MM"; bawaan bulan berjalan WIB. Tiga kueri untuk berapa pun pesanannya. */
export async function ambilPenjualan(
  accountId: string,
  bulan = tanggalJakarta(new Date()).slice(0, 7),
  model?: ModelDb,
): Promise<Penjualan> {
  const where = {
    status: { [Op.ne]: "batal" as const },
    tanggalKirim: {
      [Op.gte]: `${geserBulan(bulan, 1 - BULAN_GRAFIK)}-01`,
      [Op.lt]: `${geserBulan(bulan, 1)}-01`,
    },
  };
  const pesanan = await ambilPesananRingkas(accountId, where, model);
  return susunPenjualan(bulan, pesanan, pesanan.length ? await pelangganPerPesanan(accountId, where, model) : undefined);
}
