import { describe, expect, it } from "vitest";
import { bulanTahun, namaBulan } from "./logika";

describe("nama bulan penjualan", () => {
  it("memakai nama bulan pendek dari lib/format", () => {
    expect(namaBulan("2026-07")).toBe("Jul");
    expect(bulanTahun("2026-12")).toBe("Des 2026");
  });
});
