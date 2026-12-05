/** Batas ukuran unggahan POST /api/web/tambah. */
export const BATAS_BERKAS = 5 * 1024 * 1024;

export const JENIS_BERKAS = ["audio/wav", "image/jpeg", "image/png", "image/webp"] as const;

export const PESAN_TERLALU_BESAR = "Berkas terlalu besar. Maksimum 5 MB.";
export const PESAN_JENIS_DITOLAK = "Jenis berkas belum didukung.";

/** Pesan galat bila berkas tidak boleh dikirim, atau null bila aman. */
export function periksaBerkas(berkas: Blob): string | null {
  if (berkas.size === 0) return "Berkas kosong. Ulangi rekam atau pilih foto lain.";
  if (berkas.size > BATAS_BERKAS) return PESAN_TERLALU_BESAR;
  if (!(JENIS_BERKAS as readonly string[]).includes(berkas.type)) return PESAN_JENIS_DITOLAK;
  return null;
}

export function namaBerkas(berkas: Blob): string {
  if (typeof File !== "undefined" && berkas instanceof File && berkas.name) return berkas.name;
  switch (berkas.type) {
    case "audio/wav": return "rekaman.wav";
    case "image/png": return "nota.png";
    case "image/webp": return "nota.webp";
    default: return "nota.jpg";
  }
}
