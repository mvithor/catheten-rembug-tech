import { describe, expect, it } from "vitest";
import { hitungBayar } from "./pesanan-ringkas";

describe("status bayar dan sisa", () => {
  it("belum bayar, dp, lunas, dan lebih bayar", () => {
    expect(hitungBayar(700000, 0)).toEqual({ dibayar: 0, sisa: 700000, statusBayar: "belum_bayar" });
    expect(hitungBayar(700000, 500000)).toEqual({ dibayar: 500000, sisa: 200000, statusBayar: "dp" });
    expect(hitungBayar(700000, 699999)).toEqual({ dibayar: 699999, sisa: 1, statusBayar: "dp" });
    expect(hitungBayar(700000, 700000)).toEqual({ dibayar: 700000, sisa: 0, statusBayar: "lunas" });
    expect(hitungBayar(700000, 800000)).toEqual({ dibayar: 800000, sisa: 0, statusBayar: "lunas" });
  });
});
