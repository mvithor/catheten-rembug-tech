// Teks bot (Spek 04). Kalimat yang dikunci spek tidak diubah.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { Draf, EkstraksiV1, JenisDraf, PesananRingkas } from "@/lib/kontrak";
import { terapkanPerubahan, type ItemPesanan, type MenuAktif } from "@/lib/periksa/perubahan";
import type { PesananAktif } from "@/lib/periksa/sasaran";

export const TEKS_TOLAK = "Draf dibuang. Tidak ada yang disimpan.";
export const TEKS_BUKAN_PESANAN = "Ini sepertinya bukan pesanan, jadi tidak saya catat.";
export const TEKS_GAGAL_BACA = "Maaf, pesan belum berhasil dibaca. Coba kirim ulang.";
export const TEKS_HARI_INI_KOSONG = "Hari ini belum ada kiriman.";
export const teksUbah = (tautan: string) => `Buka tautan ini untuk membetulkan: ${tautan}`;

const BATAS_KARTU = 1024;
const JUDUL: Record<JenisDraf, string> = {
  pesanan_baru: "Pesanan baru",
  ubah: "Ubah pesanan",
  batal: "Batalkan pesanan",
  info_bayar: "Pembayaran",
};

function labelKolom(kolom: string): string | null {
  // Baris "Bayar:" sudah menulis "belum disebut".
  if (kolom === "bayar.status") return null;
  if (kolom === "sasaran") return "pesanan yang mana";
  if (kolom === "perubahan") return "yang diubah";
  if (kolom.startsWith("pelanggan")) return "nama";
  if (kolom.startsWith("bayar")) return "pembayaran";
  if (kolom === "kirim.jam") return "jam kirim";
  if (kolom === "kirim.tanggal") return "tanggal kirim";
  if (kolom === "kirim.cara") return "diantar atau diambil";
  if (kolom === "kirim.alamat") return "alamat";
  if (kolom.startsWith("kirim")) return "jadwal kirim";
  if (kolom.startsWith("item")) {
    if (kolom.endsWith(".menu")) return "menu";
    return kolom.endsWith(".jumlah") ? "jumlah" : "pesanan";
  }
  return null;
}

const barisItem = (item: ItemPesanan[]) => item.map((i) => `${i.namaMenu} x ${i.jumlah}`);

function barisKirim(
  tanggal: string | null,
  jam: string | null,
  cara: EkstraksiV1["kirim"]["cara"],
  bagianHari: EkstraksiV1["kirim"]["bagian_hari"] = null,
) {
  const label = cara === "diambil" ? "Ambil sendiri" : "Kirim";
  const waktu = jam ? formatJam(jam) : bagianHari ? `? (${bagianHari})` : "?";
  return `${label}: ${tanggal ? formatTanggal(tanggal) : "?"}, jam ${waktu}`;
}

function nilaiBayar({ status, nominal }: EkstraksiV1["bayar"]): string {
  const uang = nominal === null ? null : formatUang(nominal);
  if (status === "dp") return uang ? `DP ${uang}` : "DP, nominal ?";
  if (status === "lunas") return uang ? `Lunas, ${uang}` : "Lunas";
  if (status === "belum_bayar") return "Belum bayar";
  return uang ?? "belum disebut";
}

/** Kartu draf, paling panjang 1024 karakter. `sasaran` diisi untuk ubah, batal, dan info bayar. */
export function teksKartu(masukan: {
  jenis: JenisDraf;
  data: EkstraksiV1;
  pemeriksaan: Draf["pemeriksaan"];
  sasaran?: PesananAktif | null;
  menu?: MenuAktif[];
}): string {
  const { jenis, data, pemeriksaan, sasaran, menu } = masukan;
  const { kirim, bayar } = data;
  const baris = [JUDUL[jenis], `Atas nama: ${data.pelanggan.nama ?? sasaran?.namaTampil ?? "belum disebut"}`];
  const itemPesan = data.item.map(
    (i) =>
      `${i.menu ?? i.teks ?? "menu ?"} x ${
        i.jumlah ?? (i.selisih ? `${i.selisih > 0 ? "+" : ""}${i.selisih}` : "?")
      }`,
  );

  if (jenis === "pesanan_baru") {
    baris.push(...itemPesan, barisKirim(kirim.tanggal, kirim.jam, kirim.cara, kirim.bagian_hari));
    if (kirim.alamat) baris.push(`Alamat: ${kirim.alamat}`);
    baris.push(`Bayar: ${nilaiBayar(bayar)}`);
  } else if (jenis === "ubah" && sasaran) {
    // Cara lama tidak ada di data sasaran, jadi baris "Lama" memakai label "Kirim".
    baris.push("Lama:", ...barisItem(sasaran.item), barisKirim(sasaran.tanggalKirim, sasaran.jamKirim, null));
    const item = terapkanPerubahan(sasaran.item, data.item, menu);
    baris.push(
      "Baru:",
      ...(item.length ? barisItem(item) : ["Tanpa item"]),
      barisKirim(kirim.tanggal ?? sasaran.tanggalKirim, kirim.jam ?? sasaran.jamKirim, kirim.cara, kirim.jam ? null : kirim.bagian_hari),
    );
    if (kirim.alamat) baris.push(`Alamat: ${kirim.alamat}`);
    if (bayar.status || bayar.nominal !== null) baris.push(`Bayar: ${nilaiBayar(bayar)}`);
  } else if (jenis === "ubah") {
    // Sasaran belum ketemu: hanya nilai baru yang disebut.
    baris.push("Baru:", ...itemPesan);
    if (kirim.tanggal || kirim.jam || kirim.cara || kirim.bagian_hari) {
      baris.push(barisKirim(kirim.tanggal, kirim.jam, kirim.cara, kirim.bagian_hari));
    }
    if (kirim.alamat) baris.push(`Alamat: ${kirim.alamat}`);
    if (bayar.status || bayar.nominal !== null) baris.push(`Bayar: ${nilaiBayar(bayar)}`);
  } else {
    if (sasaran) {
      baris.push(...barisItem(sasaran.item), barisKirim(sasaran.tanggalKirim, sasaran.jamKirim, null));
    }
    if (jenis === "info_bayar") baris.push(`Bayar: ${nilaiBayar(bayar)}`);
  }

  const belumJelas = [...new Set(pemeriksaan.filter((p) => !p.lulus).map((p) => labelKolom(p.kolom)))]
    .filter((label) => label !== null);
  if (belumJelas.length) baris.push(`Belum jelas: ${belumJelas.join(", ")}.`);

  const penutup = pemeriksaan.some((p) => !p.lulus)
    ? "Balas dengan jawabannya, atau ketuk tombol."
    : "Periksa, lalu ketuk tombol.";
  const isi = baris.join("\n");
  const sisaRuang = BATAS_KARTU - penutup.length - 1;
  return `${isi.length > sisaRuang ? `${isi.slice(0, sisaRuang - 3)}...` : isi}\n${penutup}`;
}

/** Balasan setelah Setujui. `pelanggan` hanya diisi untuk pesanan baru. */
export function teksTersimpan(masukan: {
  tanggalKirim: string;
  jumlahPesanan: number;
  totalBox: number;
  tautan: string;
  pelanggan?: { nama: string | null; item: { namaMenu: string; jumlah: number; satuan?: string }[] } | null;
}): string {
  const { tanggalKirim, jumlahPesanan, totalBox, tautan, pelanggan } = masukan;
  const tanggal = formatTanggal(tanggalKirim);
  const baris = ["Tersimpan.", `${tanggal}: ${jumlahPesanan} pesanan, ${totalBox} box.`];
  if (pelanggan) {
    const sapa = pelanggan.nama ? `Baik ${pelanggan.nama}` : "Baik";
    const item = pelanggan.item.map((i) => `${i.namaMenu} ${i.jumlah} ${i.satuan ?? "box"}`).join(" dan ");
    baris.push(`Teks untuk pelanggan: "${sapa}, pesanan ${item} untuk ${tanggal.replace(",", "")} sudah kami catat."`);
  }
  baris.push(`Lihat jadwal: ${tautan}`);
  return baris.join("\n");
}

export type PesananHariIni = Pick<
  PesananRingkas,
  "namaTampil" | "jamKirim" | "item" | "sisa" | "statusBayar"
> & { status?: PesananRingkas["status"] };

/** Balasan perintah "hari ini". Pesanan berstatus batal dilewati. */
export function teksHariIni(tanggal: string, pesanan: PesananHariIni[]): string {
  const jalan = pesanan
    .filter((p) => p.status !== "batal")
    .sort((a, b) => (a.jamKirim ?? "99").localeCompare(b.jamKirim ?? "99"));
  if (jalan.length === 0) return TEKS_HARI_INI_KOSONG;

  const box = jalan.reduce((t, p) => t + p.item.reduce((n, i) => n + i.jumlah, 0), 0);
  const baris = jalan.map((p) => {
    const item = p.item.map((i) => `${i.namaMenu} ${i.jumlah}`).join(" + ");
    const bayar =
      p.statusBayar === "lunas"
        ? "lunas"
        : `${p.statusBayar === "dp" ? "sisa" : "belum bayar"} ${formatUang(p.sisa)}`;
    return `${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} ${p.namaTampil}, ${item}, ${bayar}`;
  });
  return [`${formatTanggal(tanggal)}: ${jalan.length} pesanan, ${box} box`, ...baris].join("\n");
}
