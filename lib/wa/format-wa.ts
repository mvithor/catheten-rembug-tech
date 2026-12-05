// Pembantu format teks WhatsApp: *tebal*, _miring_, ~coret~. Hanya teks bot yang memakainya.
// Isi dari data pengguna (nama, alamat, menu, kutipan) dibersihkan dari karakter format lebih dulu,
// supaya "Bu *Rina*" atau "nasi_kuning" tidak merusak tampilan pesan.
const KARAKTER_FORMAT = /[*_~`]/g;

/** Membuang karakter format WhatsApp dan merapikan spasi menjadi satu baris. */
export const bersih = (teks: string | number | null | undefined) =>
  String(teks ?? "").replace(KARAKTER_FORMAT, "").replace(/\s+/g, " ").trim();

/** Pembungkus satu baris: baris baru dari data pengguna diratakan lebih dulu, jadi format tidak melintasi baris. Isi kosong menghasilkan teks kosong. */
function bungkus(tanda: string, teks: string | number | null | undefined) {
  const rapi = bersih(teks);
  return rapi ? `${tanda}${rapi}${tanda}` : "";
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

// Tanda format WhatsApp yang berdiri di tepi kata: pembuka ("*Bu") atau penutup ("Rina*"). "t_abc" pada tautan tidak dihitung.
const TANDA_TEPI = /(?<![\p{L}\p{N}])[*_~](?=\S)|(?<=\S)[*_~](?![\p{L}\p{N}])/gu;
const ujungSampah = /[\s,;·+×→:\-–—]+$/u;

/** True bila tiap tanda format (*, _, ~) berpasangan: tidak ada pembungkus yang menggantung. */
export function formatSeimbang(teks: string) {
  const hitung: Record<string, number> = {};
  for (const tanda of teks.match(TANDA_TEPI) ?? []) hitung[tanda] = (hitung[tanda] ?? 0) + 1;
  return Object.values(hitung).every((n) => n % 2 === 0);
}

/**
 * Memotong teks sampai `batas` karakter (termasuk penanda). Hanya dipotong di batas spasi atau baris,
 * jadi angka dan kata tidak terbelah, dan tidak pernah di dalam *...*, _..._, atau ~...~.
 */
export function potongAman(teks: string, batas: number, penanda = "…") {
  if (teks.length <= batas) return teks;
  const ruang = Math.max(batas - penanda.length, 0);
  for (let i = Math.min(ruang, teks.length - 1); i > 0; i--) {
    if (!/\s/.test(teks[i])) continue;
    const awal = teks.slice(0, i).replace(ujungSampah, "");
    if (awal && formatSeimbang(awal)) return `${awal}${penanda}`;
  }
  return `${teks.slice(0, ruang).replace(KARAKTER_FORMAT, "").replace(ujungSampah, "")}${penanda}`;
}
