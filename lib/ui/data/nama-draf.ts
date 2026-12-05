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
  if (draf.data.perubahanUsaha) return draf.data.perubahanUsaha.nama;
  return draf.data.pelanggan.nama?.trim() || draf.sasaran?.namaTampil || cadangan;
}

/**
 * Judul kartu keputusan. Nama yang ditandai tidak dibaca seperti nama orang:
 * "Pesanan baru · nama belum jelas", bukan "Pesanan baru dari Nama belum jelas".
 */
export function judulKartuDraf(judul: string, nama: string, namaBelumJelas: boolean): string {
  return namaBelumJelas ? `${judul} · nama belum jelas` : `${judul} dari ${nama}`;
}

/** Nama yang layak disebut di kalimat tanya; null bila kosong, belum jelas, atau "Tanpa nama". */
export function namaUntukKalimat(nama: string | null | undefined): string | null {
  const rapi = nama?.trim();
  return !rapi || rapi === "Tanpa nama" || rapi === NAMA_BELUM_JELAS ? null : rapi;
}

/** "Tolak pesanan Bu Rina?" atau "Tolak pesanan ini?" bila nama tidak bisa disebut. */
export function tanyaPesanan(kerja: string, nama: string | null | undefined): string {
  return `${kerja} pesanan ${namaUntukKalimat(nama) ?? "ini"}?`;
}
