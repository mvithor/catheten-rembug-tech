import { describe, expect, it } from "vitest";
import kamus from "@/docs/data/kamus.json";
import { bacaAngka } from "./angka";
import { hariDisebut, tanggalJakarta } from "./tanggal";

const nilai = (teks: string) => bacaAngka(teks).map((a) => a.nilai);

describe("bacaAngka", () => {
  it("membaca semua angka dan uang bernilai di kamus", () => {
    const entri = kamus.filter(
      (e) => (e.kategori === "Angka" || e.kategori === "Uang") && typeof e.nilai === "number" && e.nilai > 0,
    );
    // "rb", "k", "jt" adalah pengali, bukan angka berdiri sendiri.
    for (const e of entri.filter((e) => !["rb", "k", "jt"].includes(e.kata))) {
      expect(nilai(e.kata), e.kata).toEqual([e.nilai]);
    }
  });

  it.each([
    ["rong puluh lima box", 25],
    ["kalih puluh snack box", 20],
    ["telu likur", 23],
    ["dua puluh lima", 25],
    ["DP-ne satus ewu", 100000],
    ["satu juta lima ratus ribu", 1500000],
    ["sakjuta setengah", 1500000],
    ["setengah juta", 500000],
    ["DP 500rb", 500000],
    ["Rp500.000", 500000],
    ["1,5 jt", 1500000],
    ["150k", 150000],
  ])("%s", (teks, harapan) => expect(nilai(teks)).toEqual([harapan]));

  it("memisahkan angka berurutan dan melewati jam setengah", () => {
    expect(nilai("paket A sepuluh lima box")).toEqual([10, 5]);
    expect(nilai("jam setengah wolu")).toEqual([]);
  });

  it("menandai angka yang ditulis dengan kata", () => {
    expect(bacaAngka("20 box")[0].kata).toBe(false);
    expect(bacaAngka("rong puluh box")[0].kata).toBe(true);
  });
});

describe("tanggal", () => {
  it("memakai zona Asia/Jakarta", () => {
    expect(tanggalJakarta(new Date("2026-12-05T18:00:00Z"))).toBe("2026-12-06");
  });

  it("mengenali hari Jawa dan Indonesia, bukan 'minggu ngarep'", () => {
    expect(hariDisebut("dinten Kemis")).toEqual([4]);
    expect(hariDisebut("Jum'at ngarep")).toEqual([5]);
    expect(hariDisebut("minggu ngarep dina Rebo")).toEqual([3]);
  });
});
