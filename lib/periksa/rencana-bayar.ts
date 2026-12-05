import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";

const TANDA_SEBELUM_NOMINAL = /\b(?:pelunasan\b|(?:bayar|dp|pembayaran|transfer|setor)\s+(?:lagi|tambah|ditambah|nambah|tambahan|menambah)\b|(?:tambah|ditambah|nambah|tambahan|menambah)\s+(?=(?:bayar|pembayaran|dp|transfer|setor)\b|rp\.?\s*\d|\d+\s*(?:rb|ribu|k|[.,]000)\b))/i;
const TANDA_SESUDAH_NOMINAL = /\b(?:(?:bayar|dp|pembayaran|transfer|setor)\s+(?:rp\.?\s*)?\d[\d.,]*\s*(?:rb|ribu|k)?|\d+\s*(?:rb|ribu|k|[.,]000))\s+lagi\b/i;
export const adaTandaBayarTambahan = (teks: string) => TANDA_SEBELUM_NOMINAL.test(teks) || TANDA_SESUDAH_NOMINAL.test(teks);

export const PESAN_LUNAS_KURANG = "Lunas disebut, tetapi nominal kurang dari sisa. Betulkan.";
export const PESAN_LEBIH_SISA = "Nominal melebihi sisa pembayaran.";

/**
 * Nominal yang akan ditulis saat Setujui. Dipakai juga oleh pemeriksa dan kartu.
 * `jumlah` negatif berarti nominalnya bertentangan, sehingga transaksi Setujui menolaknya.
 */
export function rencanaBayarDraf(data: Pick<EkstraksiV1, "intent" | "bayar">, total: number, dibayar = 0) {
  const { bayar, intent } = data;
  const nominal = bayar.nominal ?? 0;
  if (bayar.status === "belum_bayar") return { jumlah: 0 };
  const sisa = Math.max(total - dibayar, 0);
  // Kutipan tanpa angka ("lunas") berarti nominalnya sisa isian lama, bukan ucapan pesan ini.
  const nominalDikutip = !bayar.bukti || /\d|\b(?:ribu|juta|ewu)\b/i.test(bayar.bukti);
  if (bayar.status === "lunas" && nominal > 0 && nominalDikutip && intent !== "batal") {
    // Nominal kumulatif dibandingkan dengan total, selain itu dengan sisa.
    if (intent === "ubah" && bayar.kumulatif ? nominal < total : nominal < sisa) {
      return { jumlah: -1, peringatan: PESAN_LUNAS_KURANG };
    }
  }
  if ((intent === "info_bayar" || (intent === "ubah" && bayar.tambahan && !bayar.kumulatif)) && nominal > sisa) {
    return { jumlah: -1, peringatan: PESAN_LEBIH_SISA };
  }
  if (intent === "ubah" && nominal > 0) {
    if (bayar.kumulatif) {
      if (nominal === dibayar) return { jumlah: 0, catatan: bayar.status === "dp" ? "DP sudah tercatat." : "Pembayaran sudah tercatat." };
      if (nominal < dibayar) return { jumlah: 0, peringatan: `Nominal ${formatUang(nominal)} lebih kecil dari pembayaran tercatat ${formatUang(dibayar)}. Pembayaran tidak diubah.` };
      return { jumlah: nominal - dibayar };
    }
    if (bayar.tambahan) return { jumlah: nominal };
    const rujukan = nominal <= dibayar ? `Nominal ${formatUang(nominal)} tidak melebihi pembayaran tercatat ${formatUang(dibayar)}.`
      : "Nominal belum jelas sebagai pembayaran tambahan.";
    return { jumlah: 0, peringatan: `${rujukan} Pembayaran tidak diubah. Sebut tambah pembayaran jika ini pembayaran baru.` };
  }
  if (bayar.status === "lunas") return { jumlah: Math.max(total - dibayar, 0) };
  return { jumlah: intent === "info_bayar" || bayar.status === "dp" ? nominal : 0 };
}
