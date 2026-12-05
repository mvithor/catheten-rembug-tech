import { PenjualanSchema, type Penjualan } from "@/lib/kontrak";
import { apiWeb } from "../api";
import { waktuWib } from "./pesanan";
import { bacaBalasan } from "./usaha";

/** Bulan berjalan "YYYY-MM" dan tanggal hari ini, keduanya menurut WIB. */
export function bulanBerjalan(sekarang = new Date()): { bulan: string; tanggal: string } {
  const { tanggal } = waktuWib(sekarang.toISOString());
  return { bulan: tanggal.slice(0, 7), tanggal };
}

export function geserBulan(bulan: string, selisih: number): string {
  const [tahun, nomor] = bulan.split("-").map(Number);
  return new Date(Date.UTC(tahun, nomor - 1 + selisih, 1)).toISOString().slice(0, 7);
}

export async function muatPenjualan(bulan: string, signal?: AbortSignal): Promise<Penjualan> {
  const jalur = `penjualan?${new URLSearchParams({ bulan })}`;
  return bacaBalasan(PenjualanSchema, await apiWeb(jalur, { signal }));
}

/** Bagian "belum dibayar" yang tidak masuk daftar terbesar. */
export function belumDibayarLainnya({ belumDibayar, tagihanTerbesar }: Penjualan): number {
  return Math.max(0, belumDibayar - tagihanTerbesar.reduce((jumlah, p) => jumlah + p.sisa, 0));
}
