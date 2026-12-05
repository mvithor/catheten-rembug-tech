// Tanggal kalender "YYYY-MM-DD" dan nama hari. Semua "hari ini" dihitung di Asia/Jakarta.

const formatJakarta = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function tanggalJakarta(sekarang: Date): string {
  return formatJakarta.format(sekarang);
}

/** 0 = Minggu sampai 6 = Sabtu. */
export function hariDari(tanggal: string): number {
  return new Date(`${tanggal}T00:00:00Z`).getUTCDay();
}

const NAMA_HARI: Record<string, number> = {
  minggu: 0, ahad: 0, ngahad: 0, mgg: 0, mgu: 0,
  senin: 1, senen: 1, senik: 1, sen: 1,
  selasa: 2, seloso: 2, slasa: 2, sel: 2,
  rabu: 3, rebo: 3, rab: 3,
  kamis: 4, kemis: 4, kam: 4,
  jumat: 5, jemuah: 5, jum: 5,
  sabtu: 6, setu: 6, saptu: 6, sab: 6,
};

/**
 * Hari yang disebut di teks. "minggu" berarti pekan, bukan hari, bila diawali bilangan
 * ("2 minggu", "se minggu") atau diikuti penanda waktu ("minggu depan", "minggu lagi").
 */
export function hariDisebut(teks: string): number[] {
  const bersih = teks
    .toLowerCase()
    .replace(/['’]/g, "")
    // Angka sesudah jam atau tanggal bukan bilangan pekan: "jam 10 Minggu" tetap hari Minggu.
    .replace(/(?<!\b(?:jam|pukul|pkl|tanggal|tgl)\s*)\b\d+\s*minggu\b/g, " ")
    .replace(/\b(?:se|satu|dua|tiga|empat|lima|beberapa|sekian)\s*minggu\b/g, " ")
    .replace(/(?<![a-z])minggu\s+(depan|ngarep|ngajeng|ini|iki|lalu|wingi|lagi|berikutnya|mendatang|selanjutnya|kemarin|ke\s+depan)\b/g, " ");
  const hari = new Set<number>();
  for (const kata of bersih.split(/[^a-z]+/)) {
    if (Object.hasOwn(NAMA_HARI, kata)) hari.add(NAMA_HARI[kata]);
  }
  return [...hari];
}

const formatJamJakarta = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Jam "HH:MM" di Asia/Jakarta. Tampilan tetap lewat `formatJam`. */
export function jamJakarta(waktu: Date): string {
  return formatJamJakarta.format(waktu);
}
