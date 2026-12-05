import type { Penjualan } from "@/lib/kontrak";
import contoh from "@/mock/penjualan.json";
import hariIni from "@/mock/hari-ini.json";

// Selama /api/web belum ada, data berasal dari mock/penjualan.json.
// Penggantinya memakai apiWeb("penjualan?bulan=...") dari lib/ui/api.ts, hanya di berkas ini.

/** Mock hanya memuat satu bulan. Ubah ke true setelah GET /api/web/penjualan ada. */
export const PILIH_BULAN_TERSEDIA: boolean = false;

/** Bulan berjalan "YYYY-MM" dan tanggal acuannya. */
export function bulanBerjalan(): { bulan: string; tanggal: string } {
  return { bulan: hariIni.tanggal.slice(0, 7), tanggal: hariIni.tanggal };
}

export function geserBulan(bulan: string, selisih: number): string {
  const [tahun, nomor] = bulan.split("-").map(Number);
  return new Date(Date.UTC(tahun, nomor - 1 + selisih, 1)).toISOString().slice(0, 7);
}

/** null berarti belum ada data untuk bulan itu. */
export async function muatPenjualan(bulan: string, signal?: AbortSignal): Promise<Penjualan | null> {
  signal?.throwIfAborted();
  return bulan === bulanBerjalan().bulan ? (contoh as Penjualan) : null;
}

/** Bagian "belum dibayar" yang tidak masuk daftar terbesar. */
export function belumDibayarLainnya({ belumDibayar, tagihanTerbesar }: Penjualan): number {
  return Math.max(0, belumDibayar - tagihanTerbesar.reduce((jumlah, p) => jumlah + p.sisa, 0));
}
