// Konkurensi terbatas untuk pekerjaan yang saling bebas (bacaan AI per sub-kelompok pesan).

/** Banyak bacaan AI yang berjalan bersamaan dalam satu rentetan pesan. */
export const PEMROSESAN_PARALEL = 4;
const PARALEL_MIN = 1;
const PARALEL_MAKS = 8;

/** Dari env PEMROSESAN_PARALEL (bilangan bulat, dibatasi 1–8); selain itu bawaan 4. */
export function pemrosesanParalel(nilai = process.env.PEMROSESAN_PARALEL) {
  const angka = Number(nilai?.trim());
  return nilai?.trim() && Number.isInteger(angka) ? Math.min(PARALEL_MAKS, Math.max(PARALEL_MIN, angka)) : PEMROSESAN_PARALEL;
}

/**
 * Antrean dengan paling banyak `batas` tugas berjalan bersamaan. Tugas dimulai menurut urutan
 * pendaftaran; tugas yang gagal melepaskan tempatnya seperti tugas yang berhasil.
 */
export function buatAntrean(batas: number) {
  let berjalan = 0;
  const menunggu: (() => void)[] = [];
  return async function jalankan<T>(tugas: () => Promise<T>): Promise<T> {
    // Saat penuh, tempat diserahkan langsung dari tugas yang selesai ke penunggu terdepan.
    if (berjalan >= batas) await new Promise<void>((lanjut) => menunggu.push(lanjut));
    else berjalan += 1;
    try {
      return await tugas();
    } finally {
      const berikut = menunggu.shift();
      if (berikut) berikut();
      else berjalan -= 1;
    }
  };
}
