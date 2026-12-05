import type { Draf } from "@/lib/kontrak";

export const NAMA_BELUM_JELAS = "Nama belum jelas";

/** Benar bila pemeriksaan program menandai nama pelanggan gagal. */
export function namaDitandai(pemeriksaan: Draf["pemeriksaan"]): boolean {
  return pemeriksaan.some(({ kolom, lulus }) => kolom === "pelanggan.nama" && !lulus);
}

/**
 * Nama pelanggan untuk label tampilan (judul, daftar, dialog, ringkasan).
 * Nama yang ditandai program tidak dipakai; kolom isian tetap memakai nilai aslinya.
 */
export function namaTampilDraf(
  draf: Pick<Draf, "data" | "pemeriksaan" | "sasaran">,
  cadangan = "Pelanggan",
): string {
  if (namaDitandai(draf.pemeriksaan)) return NAMA_BELUM_JELAS;
  return draf.data.pelanggan.nama?.trim() || draf.sasaran?.namaTampil || cadangan;
}
