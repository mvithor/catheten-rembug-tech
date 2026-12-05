// Balasan satu kata atas kartu draf: teks atau transkrip suara.
export type KataAksi = "setujui" | "tolak";

const PERSIS = new Map<string, KataAksi>([["ya", "setujui"], ["setujui", "setujui"], ["setuju", "setujui"], ["tolak", "tolak"]]);
// Salah ketik atau salah dengar hanya diterima untuk kata panjang berawalan "s", dan hanya untuk
// menyetujui: tolak membuang draf, jadi harus persis. Awalan menyaring kata seperti "ketujuh".
const MIRIP_SETUJUI = ["setujui", "setuju"];
const PANJANG_MIN_MIRIP = 6;
const JARAK_MAKS = 1;

function jarakEdit(a: string, b: string): number {
  let sebelumnya = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const baris = [i];
    for (let j = 1; j <= b.length; j++) {
      baris[j] = Math.min(sebelumnya[j] + 1, baris[j - 1] + 1, sebelumnya[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    sebelumnya = baris;
  }
  return sebelumnya[b.length];
}

/**
 * "setujui" atau "tolak" bila seluruh pesan hanya satu kata aksi. Kalimat lebih panjang, pertanyaan
 * ("Setuju?"), dan kata berangka tidak pernah menjadi aksi. Pesan terusan disaring pemanggil.
 */
export function kenaliKataAksi(teks: string | null | undefined): KataAksi | null {
  if (!teks || /[?？]/.test(teks) || /\p{N}/u.test(teks)) return null;
  const kata = teks.toLowerCase().replace(/[^\p{L}\s]/gu, " ").trim().split(/\s+/);
  if (kata.length !== 1 || !kata[0]) return null;
  const [satu] = kata;
  const persis = PERSIS.get(satu);
  if (persis) return persis;
  if (satu.length < PANJANG_MIN_MIRIP || !satu.startsWith("s")) return null;
  return MIRIP_SETUJUI.some((acuan) => jarakEdit(satu, acuan) <= JARAK_MAKS) ? "setujui" : null;
}
