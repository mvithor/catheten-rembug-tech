// Teks bot untuk menandai pesanan selesai. Tata letak mengikuti kartu batal dan info bayar di teks.ts.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import { cariMenu, type MenuAktif } from "@/lib/periksa/perubahan";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import { baris, bersih, judulPesan, miring, susunBlok, tebal } from "./format-wa";

const PENUTUP = "Periksa, lalu ketuk tombol.";

/** Sisa tagihan dari sasaran kartu. Null bila belum diketahui. */
function sisaSasaran(sasaran: PesananAktif): number | null {
  if (sasaran.dibayar === undefined) return null;
  return Math.max(sasaran.total - sasaran.dibayar, 0);
}

/** Kartu "Tandai selesai": pelanggan, tanggal, menu ringkas, dan sisa tagihan bila ada. */
export function teksKartuSelesai(sasaran: PesananAktif | null | undefined, nama: string | null, menu: MenuAktif[] = []): string {
  const judul = judulPesan("PERLU DICEK", "Tandai selesai");
  if (!sasaran) {
    return susunBlok(
      baris(judul, `Atas nama: ${nama ? tebal(nama) : "belum jelas"}`, "Pesanan tidak ditemukan."),
      miring("Tolak kartu ini, lalu kirim ulang."),
    );
  }
  const cara = sasaran.cara === "diambil" ? "Ambil sendiri" : sasaran.cara === "diantar" ? "Diantar" : "Kirim";
  const sisa = sisaSasaran(sasaran);
  return susunBlok(
    baris(judul),
    baris(
      `${tebal(sasaran.namaTampil)} · ${tebal(formatTanggal(sasaran.tanggalKirim))}`,
      sasaran.item.map((i) => `${bersih(i.namaMenu)} × ${tebal(`${i.jumlah} ${cariMenu(i.namaMenu, menu)?.satuan ?? "box"}`)}`).join(", "),
      `${cara}${sasaran.jamKirim ? `, jam ${tebal(formatJam(sasaran.jamKirim))}` : ""}`,
    ),
    sisa ? `Sisa tagihan ${tebal(formatUang(sisa))}` : sisa === 0 ? "Pembayaran sudah lunas." : null,
    "Setelah selesai, pesanan tidak bisa diubah. Pembayaran tetap bisa dicatat.",
    miring(PENUTUP),
  ).slice(0, 1024);
}

/** Balasan setelah Setujui. */
export function teksSelesaiTersimpan(masukan: { nama: string | null; sisa: number; tautan: string }): string {
  const { nama, sisa, tautan } = masukan;
  return susunBlok(
    baris(
      judulPesan("SELESAI", `Pesanan ${nama ?? ""}`.trim()),
      sisa > 0 && `Sisa tagihan ${tebal(formatUang(sisa))}. Pembayaran tetap bisa dicatat.`,
    ),
    `Lihat pesanan: ${tautan}`,
  );
}

/** Balasan untuk kartu selesai yang sudah disetujui sebelumnya. `jam` berformat "HH:MM". */
export const teksSelesaiSudahTersimpan = (masukan: { nama: string | null; jam: string; tautan: string }) =>
  susunBlok(
    baris(
      judulPesan("SUDAH SELESAI", `Pesanan ${masukan.nama ?? ""}`.trim()),
      `Ditandai selesai pukul ${formatJam(masukan.jam)}.`,
    ),
    `Lihat pesanan: ${masukan.tautan}`,
  );
