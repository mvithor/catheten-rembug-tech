// Pembantu format teks WhatsApp: *tebal*, _miring_, ~coret~. Hanya teks bot yang memakainya.
// Isi dari data pengguna (nama, alamat, menu, kutipan) dibersihkan dari karakter format lebih dulu,
// supaya "Bu *Rina*" atau "nasi_kuning" tidak merusak tampilan pesan.
const KARAKTER_FORMAT = /[*_~`]/g;

/** Membuang karakter format WhatsApp dan merapikan spasi menjadi satu baris. */
export const bersih = (teks: string | number | null | undefined) =>
  String(teks ?? "").replace(KARAKTER_FORMAT, "").replace(/\s+/g, " ").trim();

/** Pembungkus per baris: format WhatsApp tidak melintasi baris baru. Isi kosong menghasilkan teks kosong. */
function bungkus(tanda: string, teks: string | number | null | undefined) {
  return String(teks ?? "").split("\n").map(bersih).filter(Boolean).map((baris) => `${tanda}${baris}${tanda}`).join("\n");
}

export const tebal = (teks: string | number | null | undefined) => bungkus("*", teks);
export const miring = (teks: string | number | null | undefined) => bungkus("_", teks);
export const coret = (teks: string | number | null | undefined) => bungkus("~", teks);

type Bagian = string | null | undefined | false;

/** Menyambung baris yang ada; bagian kosong dibuang. */
export const baris = (...isi: Bagian[]) => isi.filter((satu): satu is string => Boolean(satu)).join("\n");

/** Satu blok = satu hal; antar blok satu baris kosong. */
export const susunBlok = (...blok: Bagian[]) => blok.filter((satu): satu is string => Boolean(satu)).join("\n\n");

/** "*PERLU DICEK · Pesanan baru*": jenis pesan huruf kapital, lalu pokoknya. */
export const judulPesan = (jenis: string, pokok?: string | null) =>
  tebal(bersih(pokok) ? `${jenis} · ${bersih(pokok)}` : jenis);

// Pemanggil membersihkan isi dari data pengguna sendiri; teks yang sudah berformat tidak dirusak.
export const poin = (teks: string) => `• ${teks}`;
export const bernomor = (daftar: string[]) => daftar.map((teks, i) => `${i + 1}. ${teks}`).join("\n");

/** "lama → baru": nilai lama dicoret, nilai baru ditebalkan. Tanpa nilai lama, hanya nilai baru. */
export const dariKe = (lama: string | null | undefined, baru: string) =>
  bersih(lama) ? `${coret(lama)} → ${tebal(baru)}` : tebal(baru);
