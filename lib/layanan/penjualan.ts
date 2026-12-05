// Penjualan (Spek 05): total pesanan tidak batal pada bulan kirim; uang masuk = pembayaran pesanan itu.
import { Op } from "sequelize";
import type { ModelDb } from "@/db/models";
import type { Penjualan, PesananRingkas } from "@/lib/kontrak";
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

/** Hitungan murni. `pesanan` tidak memuat yang batal. */
export function susunPenjualan(bulan: string, pesanan: PesananRingkas[]): Penjualan {
  const padaBulan = (satu: string) => pesanan.filter((baris) => baris.tanggalKirim.startsWith(satu));
  const bulanIni = padaBulan(bulan);

  const menu = new Map<string, { namaMenu: string; jumlah: number; nilai: number }>();
  for (const { namaMenu, jumlah, hargaSatuan } of bulanIni.flatMap((baris) => baris.item)) {
    const satu = menu.get(namaMenu) ?? { namaMenu, jumlah: 0, nilai: 0 };
    satu.jumlah += jumlah;
    satu.nilai += jumlah * hargaSatuan;
    menu.set(namaMenu, satu);
  }
  const pelanggan = new Map<string, { nama: string; pesanan: number; nilai: number }>();
  for (const { namaTampil, total } of bulanIni) {
    if (namaTampil === "Tanpa nama") continue;
    const satu = pelanggan.get(namaTampil) ?? { nama: namaTampil, pesanan: 0, nilai: 0 };
    satu.pesanan += 1;
    satu.nilai += total;
    pelanggan.set(namaTampil, satu);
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

/** `bulan` "YYYY-MM"; bawaan bulan berjalan WIB. Dua kueri untuk berapa pun pesanannya. */
export async function ambilPenjualan(
  accountId: string,
  bulan = tanggalJakarta(new Date()).slice(0, 7),
  model?: ModelDb,
): Promise<Penjualan> {
  const pesanan = await ambilPesananRingkas(accountId, {
    status: { [Op.ne]: "batal" },
    tanggalKirim: {
      [Op.gte]: `${geserBulan(bulan, 1 - BULAN_GRAFIK)}-01`,
      [Op.lt]: `${geserBulan(bulan, 1)}-01`,
    },
  }, model);
  return susunPenjualan(bulan, pesanan);
}
