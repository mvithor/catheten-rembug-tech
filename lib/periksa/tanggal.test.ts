import { describe, expect, it } from "vitest";
import { hariDisebut } from "./tanggal";

describe("hariDisebut", () => {
  it.each([
    "2 minggu lagi", "2minggu lagi", "dua minggu", "seminggu lagi", "se minggu", "minggu lagi",
    "minggu berikutnya", "minggu mendatang", "minggu depan", "minggu ngarep", "minggu ke depan",
  ])("%j berarti pekan, bukan hari Minggu", (teks) => {
    expect(hariDisebut(teks)).toEqual([]);
  });

  it.each([
    ["hari Minggu", [0]], ["Minggu sore", [0]], ["Minggu, 13 Des", [0]], ["Sabtu minggu depan", [6]],
    ["Ahad", [0]], ["jam 10 Minggu pagi", [0]], ["tgl 13 Minggu", [0]], ["dinten Selasa", [2]],
  ] as const)("%j tetap dibaca sebagai nama hari", (teks, hari) => {
    expect(hariDisebut(teks)).toEqual(hari);
  });
});
