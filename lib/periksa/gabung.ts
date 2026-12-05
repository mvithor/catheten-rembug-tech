// Menggabungkan jawaban pemilik (menjawab_draf) ke data draf. Hanya kolom terisi yang menimpa.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { samakan } from "./perubahan";

type Item = EkstraksiV1["item"][number];

function timpa<T extends object>(lama: T, baru: T): T {
  const hasil = { ...lama };
  for (const kunci of Object.keys(baru) as (keyof T)[]) {
    const nilai = baru[kunci];
    if (nilai !== null && nilai !== "") hasil[kunci] = nilai;
  }
  return hasil;
}

const namaItem = (item: Item) => [item.menu, item.teks].filter((n): n is string => Boolean(n)).map(samakan);

function gabungItem(lama: Item[], jawaban: Item[]): Item[] {
  const hasil = lama.map((item) => ({ ...item }));
  for (const j of jawaban) {
    const nama = namaItem(j);
    let posisi = hasil.findIndex((h) => namaItem(h).some((n) => nama.includes(n)));
    if (posisi < 0) {
      // Jawaban tanpa nama menu ("25") atau nama baru untuk menu yang tadinya tidak dikenal.
      const kurang = hasil
        .map((h, i) => ({ h, i }))
        .filter(({ h }) => (nama.length ? h.menu === null : h.jumlah === null && h.selisih === null));
      if (kurang.length === 1) posisi = kurang[0].i;
      else if (!nama.length && hasil.length === 1) posisi = 0;
    }
    if (posisi < 0) hasil.push({ ...j });
    else hasil[posisi] = timpa(hasil[posisi], j);
  }
  return hasil;
}

/** Hasilnya perlu diperiksa ulang dengan `periksa`, memakai gabungan teks lama dan baru. */
export function gabungJawaban(lama: EkstraksiV1, jawaban: EkstraksiV1): EkstraksiV1 {
  const kirim = timpa(lama.kirim, jawaban.kirim);
  // Frasa tanggal lama tidak berlaku untuk tanggal baru.
  if (jawaban.kirim.tanggal !== null) kirim.frasa_tanggal = jawaban.kirim.frasa_tanggal;

  const bayar = timpa(lama.bayar, jawaban.bayar);
  if (jawaban.bayar.status === "belum_bayar") bayar.nominal = null;

  const terjawab = new Set<string>();
  if (jawaban.pelanggan.nama) terjawab.add("pelanggan.nama");
  for (const kunci of ["tanggal", "jam", "cara", "alamat"] as const) {
    if (jawaban.kirim[kunci] !== null) terjawab.add(`kirim.${kunci}`);
  }
  if (jawaban.bayar.status !== null) terjawab.add("bayar.status");
  if (jawaban.bayar.nominal !== null) terjawab.add("bayar.nominal");
  jawaban.item.forEach((_, i) => {
    terjawab.add(`item.${i}.menu`);
    terjawab.add(`item.${i}.jumlah`);
  });

  return {
    versi: "1",
    transkrip: [lama.transkrip, jawaban.transkrip].filter(Boolean).join("\n") || null,
    intent: lama.intent,
    menjawab_draf: false,
    pelanggan: timpa(lama.pelanggan, jawaban.pelanggan),
    item: gabungItem(lama.item, jawaban.item),
    kirim,
    bayar,
    ragu: [...lama.ragu.filter((r) => !terjawab.has(r.kolom)), ...jawaban.ragu],
    pertanyaan: [],
  };
}
