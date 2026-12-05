// Perakit kartu WhatsApp: kartu paling panjang 1024 karakter. Daftar item diringkas ("dan N lainnya") lebih dulu;
// total, sisa, peringatan, pertanyaan, dan penutup tetap utuh, dan format tidak pernah terpotong di tengah.
import { baris as susunBaris, bernomor, miring, poin, potongAman, susunBlok, tebal } from "./format-wa";
import { BATAS_KARTU_WA } from "./teks-data-usaha";

export type Baris = { teks: string; /** Baris daftar item yang boleh diringkas bila kartu kepanjangan. */ daftar?: boolean };
export type Blok = { baris: Baris[] };
export const polos = (teks: string): Baris => ({ teks });
export const blok = (...isi: (Baris | null | false | undefined)[]): Blok => ({ baris: isi.filter((b): b is Baris => Boolean(b)) });

export type Kartu = {
  kepala: Baris[];
  isi: Blok[];
  cek: string[];
  belumJelas: string[];
  penutup: string | null;
};

/** Merakit kartu. Baris daftar yang berlebih diringkas lebih dulu; peringatan dan pertanyaan tetap utuh. */
export function rakit({ kepala, isi, cek, belumJelas, penutup }: Kartu, maksDaftar = Infinity) {
  const teksBlok = (b: Blok) => {
    // Hanya `maksDaftar` baris daftar pertama yang dicetak; sisanya diringkas "dan N lainnya" tepat di bawah daftar.
    const keluar: string[] = [];
    let urut = 0;
    let lewat = 0;
    let akhirDaftar = -1;
    for (const { teks, daftar } of b.baris) {
      if (daftar && ++urut > Math.max(maksDaftar, 1)) { lewat++; continue; }
      keluar.push(teks);
      if (daftar) akhirDaftar = keluar.length;
    }
    if (lewat > 0) keluar.splice(akhirDaftar, 0, `dan ${lewat} lainnya`);
    return susunBaris(...keluar);
  };
  return susunBlok(
    teksBlok({ baris: kepala }),
    ...isi.map(teksBlok),
    cek.length > 0 && susunBaris(tebal("Cek dulu"), ...cek.map(poin)),
    belumJelas.length > 0 && susunBaris(tebal("Belum jelas"), bernomor(belumJelas)),
    penutup && miring(penutup),
  );
}

/** Kartu paling panjang 1024 karakter: daftar item diringkas ("dan N lainnya"), isi lain tidak dipotong acak. */
export function muatkan(kartu: Kartu, batas = BATAS_KARTU_WA) {
  const penuh = rakit(kartu);
  if (penuh.length <= batas) return penuh;
  const panjangDaftar = Math.max(0, ...kartu.isi.map((b) => b.baris.filter((satu) => satu.daftar).length));
  for (let maks = panjangDaftar - 1; maks >= 1; maks--) {
    const teks = rakit(kartu, maks);
    if (teks.length <= batas) return teks;
  }
  // Terakhir: baris yang kepanjangan dipotong di batas kata (tidak di dalam format), lalu baris sebelum penutup dilepas.
  const garis = rakit(kartu, 1).split("\n").map((satu) => potongAman(satu, 140));
  while (garis.length > 2 && garis.join("\n").length > batas) garis.splice(garis.length - 2, 1);
  return garis.join("\n").replace(/\n{3,}/g, "\n\n");
}
