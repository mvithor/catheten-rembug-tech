// Peringatan pesanan ganda (program, bukan AI). Fungsi murni.
import { formatTanggal } from "@/lib/format";
import type { Draf, EkstraksiV1 } from "@/lib/kontrak";
import { namaCocok, namaDalamBukti, rapikan, tanpaSapaan, type PesananAktif } from "./sasaran";

export type DrafMenunggu = { id: string; data: EkstraksiV1; orderId?: string | null; pemeriksaan?: Draf["pemeriksaan"] };
export const PERINGATAN_SASARAN_GANDA = {
  kolom: "sasaran.ganda", lulus: false,
  pesan: "Ada kartu perubahan atau pembayaran lain untuk pesanan ini. Cek keduanya sebelum menyetujui.",
};

type Calon = { nama: string[]; tanggal: string | null; item: { menu: string | null; jumlah: number | null }[] };

const namaTerisi = (daftar: (string | null)[]) => daftar.filter((nama): nama is string =>
  Boolean(nama && tanpaSapaan(nama) && rapikan(nama) !== "tanpa nama"));

/** Kunci himpunan menu dan jumlah; null bila ada item yang belum jelas. */
function kunciItem(item: Calon["item"]): string | null {
  if (item.length === 0 || item.some((i) => !i.menu?.trim() || i.jumlah === null)) return null;
  return item.map((i) => `${rapikan(i.menu!)}|${i.jumlah}`).sort().join(";");
}

const itemSama = (a: Calon, b: Calon) => {
  const kunci = kunciItem(a.item);
  return kunci !== null && kunci === kunciItem(b.item);
};

/**
 * Tanggal sama: nama cocok, atau menu dan jumlah sama bila ada nama yang kosong.
 * Salah satu tanggal kosong: nama cocok DAN menu dan jumlah sama.
 * Kedua tanggal terisi dan berbeda: bukan ganda.
 */
const mirip = (a: Calon, b: Calon) => {
  const namaKosong = !a.nama.length || !b.nama.length;
  if (!namaKosong && !a.nama.some((nama) => namaCocok(nama, b.nama))) return false;
  if (a.tanggal && b.tanggal) return a.tanggal === b.tanggal && (!namaKosong || itemSama(a, b));
  return !namaKosong && itemSama(a, b);
};

const tulisItem = (item: Calon["item"]) => item.map((i) => `${i.menu ?? "menu ?"} ${i.jumlah ?? "?"}`).join(" + ");

/** Pesan peringatan bila pesanan baru mirip pesanan aktif atau draf menunggu lain. */
export function cariGanda(masukan: {
  data: EkstraksiV1;
  pesananAktif: PesananAktif[];
  drafMenunggu?: DrafMenunggu[];
  drafId?: string | null;
}): string | null {
  const { data, pesananAktif, drafMenunggu = [], drafId } = masukan;
  if (data.intent !== "pesanan_baru") return null;
  const ini: Calon = {
    nama: namaTerisi([data.pelanggan.nama]),
    tanggal: data.kirim.tanggal,
    item: data.item.map((i) => ({ menu: i.menu ?? i.teks, jumlah: i.jumlah })),
  };

  const aktif = pesananAktif.find((p) => mirip(ini, {
    nama: namaTerisi([p.namaTampil, ...(p.namaLain ?? [])]),
    tanggal: p.tanggalKirim,
    item: p.item.map((i) => ({ menu: i.namaMenu, jumlah: i.jumlah })),
  }));
  if (aktif) {
    const item = aktif.item.map((i) => ({ menu: i.namaMenu, jumlah: i.jumlah }));
    return teksGanda(aktif.namaTampil, aktif.tanggalKirim, item, "disetujui");
  }

  for (const draf of drafMenunggu) {
    if (draf.id === drafId || draf.data.intent !== "pesanan_baru") continue;
    if (draf.pemeriksaan?.some(({ kolom, lulus }) => kolom === "pelanggan.nama" && !lulus)
      || draf.data.ragu.some(({ kolom }) => kolom === "pelanggan.nama")) continue;
    const { nama, bukti } = draf.data.pelanggan;
    const lain: Calon = {
      nama: namaTerisi([nama && bukti ? namaDalamBukti(nama, bukti) ?? nama : nama]),
      tanggal: draf.data.kirim.tanggal,
      item: draf.data.item.map((i) => ({ menu: i.menu ?? i.teks, jumlah: i.jumlah })),
    };
    if (mirip(ini, lain)) return teksGanda(lain.nama.length ? nama : null, lain.tanggal, lain.item, "menunggu dicek");
  }
  return null;
}

function teksGanda(nama: string | null, tanggal: string | null, item: Calon["item"], status: string): string {
  const waktu = tanggal ? formatTanggal(tanggal) : "tanggal belum disebut";
  const bagian = [nama, waktu, tulisItem(item)].filter(Boolean).join(", ");
  return `Mungkin ganda. Mirip pesanan ${bagian} (${status}).`;
}
