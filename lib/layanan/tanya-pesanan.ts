// "Tanya ke bot": AI hanya mengisi formulir pencarian; program mencari dan menjawab dengan templat.
// Pencarian memakai ulang pesanan-ringkas.ts, jadi status bayar dan sisa dihitung di tempat yang sama.
import { Op, type Attributes, type WhereOptions } from "sequelize";
import type { ModelDb, Order } from "@/db/models";
import type { PesananRingkas, StatusBayarTanya, TanyaPesanan, TopikTanya } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { rapikan, tanpaSapaan } from "@/lib/periksa/sasaran";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { saringTanggalKirim, urutkanTerdekat } from "./pesanan";
import { ambilPesananRingkas } from "./pesanan-ringkas";

export const MAKS_HASIL_TANYA = 5;
/** Tanpa rentang tanggal, pesanan lampau dicari sejauh ini saja. */
const HARI_LAMPAU = 90;

export type SaringTanya = {
  nama: string | null;
  dari: string | null;
  sampai: string | null;
  statusBayar: StatusBayarTanya | null;
  topik: TopikTanya | null;
};

export type HasilTanya = {
  saring: SaringTanya;
  /** Paling banyak lima, urut tanggal kirim. */
  pesanan: PesananRingkas[];
  /** Jumlah semua yang cocok, termasuk yang tidak ditampilkan. */
  total: number;
};

const geserHari = (tanggal: string, hari: number) =>
  new Date(Date.parse(`${tanggal}T00:00:00Z`) + hari * 86_400_000).toISOString().slice(0, 10);

/** Rapikan formulir dari AI: nama kosong jadi null, rentang terbalik ditukar. */
export function rapikanTanya(tanya: TanyaPesanan | null | undefined): SaringTanya {
  const nama = tanya?.nama?.trim() || null;
  let dari = tanya?.tanggal_dari ?? null;
  let sampai = tanya?.tanggal_sampai ?? null;
  if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
  return {
    nama: nama && rapikan(nama) ? nama : null,
    dari,
    sampai,
    statusBayar: tanya?.status_bayar ?? null,
    topik: tanya?.topik ?? null,
  };
}

/** Cocok bila semua kata inti nama yang dicari (tanpa sapaan) ada di salah satu nama. */
export function namaCocok(cari: string, nama: string[]): boolean {
  const inti = (tanpaSapaan(cari) || rapikan(cari)).split(" ").filter(Boolean);
  if (!inti.length) return false;
  return nama.some((satu) => {
    const kata = new Set(rapikan(satu).split(" "));
    return inti.every((k) => kata.has(k));
  });
}

export function statusCocok(statusBayar: PesananRingkas["statusBayar"], saring: StatusBayarTanya | null): boolean {
  if (!saring) return true;
  if (saring === "belum_lunas") return statusBayar !== "lunas";
  return statusBayar === saring;
}

/** Fungsi murni: saring status bayar, urutkan, potong lima. Pesanan batal tidak ikut. */
export function susunHasilTanya(pesanan: PesananRingkas[], saring: SaringTanya, hariIni: string): HasilTanya {
  const cocok = pesanan.filter((p) => p.status !== "batal" && statusCocok(p.statusBayar, saring.statusBayar));
  // Dengan rentang: naik menurut tanggal. Tanpa rentang: yang akan datang dulu, lalu yang terbaru lewat.
  const urut = saring.dari || saring.sampai ? cocok : urutkanTerdekat(cocok, hariIni);
  return { saring, pesanan: urut.slice(0, MAKS_HASIL_TANYA), total: urut.length };
}

/**
 * Cari pesanan milik akun. Tanpa nama: dua kueri. Dengan nama: empat kueri, berapa pun barisnya
 * (pelanggan, calon pesanan, lalu ringkasan pesanan yang cocok beserta pembayarannya).
 */
export async function cariPesananTanya(
  accountId: string,
  tanya: TanyaPesanan | null | undefined,
  sekarang = new Date(),
  model?: ModelDb,
): Promise<HasilTanya> {
  const saring = rapikanTanya(tanya);
  const hariIni = tanggalJakarta(sekarang);
  const rentang = saring.dari || saring.sampai
    ? saringTanggalKirim(saring.dari ?? undefined, saring.sampai ?? undefined)
    : saringTanggalKirim(geserHari(hariIni, -HARI_LAMPAU));
  const where: WhereOptions<Attributes<Order>> = { ...rentang, status: { [Op.ne]: "batal" } };

  if (!saring.nama) {
    return susunHasilTanya(await ambilPesananRingkas(accountId, where, model), saring, hariIni);
  }

  const kueri = kueriAkun(accountId, model);
  const pelanggan = await kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain"] });
  const idPelanggan = new Set(pelanggan
    .map((baris) => baris.get({ plain: true }))
    .filter((satu) => namaCocok(saring.nama!, [satu.nama, ...satu.namaLain]))
    .map((satu) => satu.id));
  const calon = await kueri.pesanan.findAll({ where, attributes: ["id", "namaTampil", "customerId"] });
  const id = calon
    .map((baris) => baris.get({ plain: true }))
    .filter((satu) => (satu.customerId && idPelanggan.has(satu.customerId)) || namaCocok(saring.nama!, [satu.namaTampil]))
    .map((satu) => satu.id);
  if (!id.length) return { saring, pesanan: [], total: 0 };
  return susunHasilTanya(await ambilPesananRingkas(accountId, { id: { [Op.in]: id } }, model), saring, hariIni);
}
