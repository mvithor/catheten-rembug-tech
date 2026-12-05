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

/** Hari yang disebut di teks. "minggu depan" dan "minggu ngarep" berarti pekan, bukan hari. */
export function hariDisebut(teks: string): number[] {
  const bersih = teks
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/\bminggu\s+(depan|ngarep|ngajeng|ini|iki|lalu|wingi)\b/g, " ");
  const hari = new Set<number>();
  for (const kata of bersih.split(/[^a-z]+/)) {
    if (Object.hasOwn(NAMA_HARI, kata)) hari.add(NAMA_HARI[kata]);
  }
  return [...hari];
}
