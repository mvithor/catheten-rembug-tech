export const SISI_FOTO_MAKS = 1600;
export const MUTU_JPEG = 0.85;

/** Ukuran baru dengan sisi terpanjang paling banyak `maks`; foto kecil tidak diperbesar. */
export function ukuranFoto(lebar: number, tinggi: number, maks = SISI_FOTO_MAKS) {
  const sisi = Math.max(lebar, tinggi);
  if (sisi <= maks) return { lebar, tinggi };
  const skala = maks / sisi;
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

type Gambar = { sumber: CanvasImageSource; lebar: number; tinggi: number; lepas: () => void };

/**
 * Memperkecil foto ke sisi terpanjang 1600 px dan menyimpannya sebagai JPEG.
 * Orientasi EXIF dihormati: createImageBitmap dengan imageOrientation "from-image",
 * atau elemen <img> (browser modern memutar sesuai EXIF secara bawaan).
 */
export async function kecilkanFoto(berkas: Blob): Promise<{ berkas: Blob; lebar: number; tinggi: number }> {
  if (!berkas.type.startsWith("image/")) throw new Error("Berkas ini bukan gambar. Pilih foto nota.");
  const gambar = await bukaGambar(berkas);
  try {
    const { lebar, tinggi } = ukuranFoto(gambar.lebar, gambar.tinggi);
    const kanvas = document.createElement("canvas");
    kanvas.width = lebar;
    kanvas.height = tinggi;
    const konteks = kanvas.getContext("2d");
    if (!konteks) throw new Error("Foto belum bisa diproses di browser ini.");
    // Latar putih agar PNG transparan tidak menjadi hitam di JPEG.
    konteks.fillStyle = "#ffffff";
    konteks.fillRect(0, 0, lebar, tinggi);
    konteks.drawImage(gambar.sumber, 0, 0, lebar, tinggi);
    const hasil = await new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, "image/jpeg", MUTU_JPEG));
    if (!hasil) throw new Error("Foto belum bisa diproses. Coba foto lain.");
    return { berkas: hasil, lebar, tinggi };
  } finally {
    gambar.lepas();
  }
}

async function bukaGambar(berkas: Blob): Promise<Gambar> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(berkas, { imageOrientation: "from-image" });
      return { sumber: bitmap, lebar: bitmap.width, tinggi: bitmap.height, lepas: () => bitmap.close() };
    } catch {
      // Lanjut ke <img>, misalnya Safari lama yang menolak opsi ini.
    }
  }
  const url = URL.createObjectURL(berkas);
  const img = new Image();
  img.src = url;
  try {
    await img.decode();
  } catch {
    URL.revokeObjectURL(url);
    throw new Error("Foto tidak bisa dibuka. Pilih berkas gambar lain.");
  }
  return { sumber: img, lebar: img.naturalWidth, tinggi: img.naturalHeight, lepas: () => URL.revokeObjectURL(url) };
}
