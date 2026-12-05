// Teks bot untuk menandai pesanan selesai. Gaya mengikuti kartu batal dan info bayar di teks.ts.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { PesananAktif } from "@/lib/periksa/sasaran";

const PENUTUP = "Periksa, lalu ketuk tombol.";

/** Sisa tagihan dari sasaran kartu. Null bila belum diketahui. */
function sisaSasaran(sasaran: PesananAktif): number | null {
  if (sasaran.dibayar === undefined) return null;
  return Math.max(sasaran.total - sasaran.dibayar, 0);
}

/** Kartu "Tandai selesai": pelanggan, tanggal, menu ringkas, dan sisa tagihan bila ada. */
export function teksKartuSelesai(sasaran: PesananAktif | null | undefined, nama: string | null): string {
  if (!sasaran) {
    return ["Tandai selesai", `Atas nama: ${nama ?? "belum jelas"}`, "Pesanan tidak ditemukan. Tolak kartu ini lalu kirim ulang."].join("\n");
  }
  const label = sasaran.cara === "diambil" ? "Ambil sendiri" : "Kirim";
  const waktu = [formatTanggal(sasaran.tanggalKirim), sasaran.jamKirim ? `jam ${formatJam(sasaran.jamKirim)}` : null]
    .filter(Boolean).join(", ");
  const sisa = sisaSasaran(sasaran);
  return [
    "Tandai selesai",
    `Atas nama: ${sasaran.namaTampil}`,
    sasaran.item.map((i) => `${i.namaMenu} x ${i.jumlah}`).join(", "),
    `${label}: ${waktu}`,
    sisa ? `Sisa tagihan: ${formatUang(sisa)}` : sisa === 0 ? "Bayar: Lunas" : null,
    "Setelah selesai, pesanan tidak bisa diubah. Pembayaran tetap bisa dicatat.",
    PENUTUP,
  ].filter(Boolean).join("\n").slice(0, 1024);
}

/** Balasan setelah Setujui. */
export function teksSelesaiTersimpan(masukan: { nama: string | null; sisa: number; tautan: string }): string {
  const { nama, sisa, tautan } = masukan;
  return [
    `Pesanan ${nama ?? "ini"} ditandai selesai.`,
    sisa > 0 ? `Sisa tagihan ${formatUang(sisa)}. Pembayaran tetap bisa dicatat.` : null,
    `Lihat pesanan: ${tautan}`,
  ].filter(Boolean).join("\n");
}

/** Balasan untuk kartu selesai yang sudah disetujui sebelumnya. `jam` berformat "HH:MM". */
export const teksSelesaiSudahTersimpan = (masukan: { nama: string | null; jam: string; tautan: string }) =>
  `Pesanan ${masukan.nama ?? "ini"} sudah ditandai selesai pukul ${formatJam(masukan.jam)}. Lihat: ${masukan.tautan}`;
