import { ApiWebError } from "@/lib/ui/api";

export { PESAN_BATAS_PEMAKAIAN } from "@/lib/ui/api";

/** Batas teks POST /api/web/tambah; server menolak lebih dari ini dengan 400. */
export const BATAS_TEKS = 2000;
/** Penghitung sisa karakter baru tampil saat sisa sebanyak ini atau kurang. */
export const AMBANG_SISA = 200;

export const PESAN_BUKAN_PESANAN = "CATHETEN hanya mencatat pesanan. Tempel chat pesanan pelanggan.";
const PESAN_GAGAL_BACA_ULANG = "Pesanan belum berhasil dibaca. Coba kirim ulang.";
const PESAN_CADANGAN = "Pesanan belum bisa dibaca. Coba lagi.";

/** Teks penghitung, atau null bila sisa masih lebih dari AMBANG_SISA. */
export function teksSisa(panjang: number): string | null {
  const sisa = Math.max(0, BATAS_TEKS - panjang);
  if (sisa > AMBANG_SISA) return null;
  return sisa === 0 ? `Batas ${BATAS_TEKS} karakter tercapai.` : `Sisa ${sisa} karakter`;
}

/**
 * Memetakan galat kirim ke kalimat yang ditampilkan. Hanya `gagal_baca` yang
 * menambah hitungan percobaan; bukan_pesanan dan batas pemakaian tidak.
 */
export function galatTambah(sebab: unknown, gagalBaca: number): { pesan: string; gagalBaca: number } {
  if (sebab instanceof ApiWebError) {
    if (sebab.galat === "bukan_pesanan") return { pesan: PESAN_BUKAN_PESANAN, gagalBaca };
    if (sebab.galat === "batas_pemakaian" || sebab.status === 429) {
      return { pesan: sebab.message, gagalBaca }; // pesan server apa adanya; cadangan diisi lib/ui/api
    }
    if (sebab.galat === "gagal_baca") {
      const jumlah = gagalBaca + 1;
      return { pesan: jumlah >= 3 ? PESAN_GAGAL_BACA_ULANG : sebab.message, gagalBaca: jumlah };
    }
  }
  return { pesan: sebab instanceof Error ? sebab.message : PESAN_CADANGAN, gagalBaca };
}
