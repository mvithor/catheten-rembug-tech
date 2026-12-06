import { describe, expect, it } from "vitest";
import { buatAntrean, PEMROSESAN_PARALEL, pemrosesanParalel } from "./paralel";

const jeda = (ms: number) => new Promise((lanjut) => setTimeout(lanjut, ms));

describe("pemrosesanParalel", () => {
  it.each([
    [undefined, 4], ["", 4], ["  ", 4], ["abc", 4], ["2.5", 4],
    ["1", 1], ["4", 4], [" 6 ", 6], ["8", 8], ["0", 1], ["-3", 1], ["9", 8], ["100", 8],
  ])("PEMROSESAN_PARALEL=%j dibaca sebagai %i", (nilai, hasil) => {
    expect(PEMROSESAN_PARALEL).toBe(4);
    expect(pemrosesanParalel(nilai)).toBe(hasil);
  });
});

describe("buatAntrean", () => {
  it("menjalankan paling banyak `batas` tugas bersamaan, mulai menurut urutan daftar", async () => {
    const antre = buatAntrean(3);
    let aktif = 0;
    let puncak = 0;
    const mulai: number[] = [];
    const hasil = await Promise.all(Array.from({ length: 10 }, (_, i) => antre(async () => {
      mulai.push(i);
      aktif += 1;
      puncak = Math.max(puncak, aktif);
      await jeda(i % 2 ? 2 : 6);
      aktif -= 1;
      return i * 2;
    })));
    expect(puncak).toBe(3);
    expect(mulai).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(hasil).toEqual([0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  });

  it("tugas yang gagal melepaskan tempatnya dan tidak menghentikan tugas lain", async () => {
    const antre = buatAntrean(1);
    const hasil = await Promise.allSettled([
      antre(async () => "a"),
      antre(async () => { throw new Error("gagal"); }),
      antre(async () => "c"),
    ]);
    expect(hasil.map((satu) => satu.status)).toEqual(["fulfilled", "rejected", "fulfilled"]);
  });
});
