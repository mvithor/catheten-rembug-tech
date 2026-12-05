import { describe, expect, it } from "vitest";
import { formatJam, formatTanggal, formatUang } from "./format";

describe("format tampilan CATHETEN", () => {
  it("menulis hari, tanggal, dan singkatan bulan sesuai spek", () => {
    expect(formatTanggal("2026-12-11")).toBe("Jumat, 11 Des");
  });

  it("menjaga tanggal kalender pada pergantian tahun dan hari kabisat", () => {
    expect(formatTanggal("2027-01-01")).toBe("Jumat, 1 Jan");
    expect(formatTanggal("2028-02-29")).toBe("Selasa, 29 Feb");
  });

  it("menjaga dua digit jam dan menit", () => {
    expect(formatJam("00:05")).toBe("00.05");
    expect(formatJam("10:00")).toBe("10.00");
  });

  it("menulis rupiah bulat dengan pemisah ribuan dan tanpa spasi", () => {
    expect(formatUang(500_000)).toBe("Rp500.000");
    expect(formatUang(0)).toBe("Rp0");
    expect(formatUang(1_125_500)).toBe("Rp1.125.500");
  });

  it("mempertahankan tanda pada nominal negatif", () => {
    expect(formatUang(-20_000)).toBe("-Rp20.000");
  });
});
