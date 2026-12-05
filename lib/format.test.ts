import { describe, expect, it } from "vitest";
import { formatJam, formatTanggal, formatUang } from "./format";

describe("format K6", () => {
  it("menulis tanggal, jam, dan uang", () => {
    expect(formatTanggal("2026-12-11")).toBe("Jumat, 11 Des");
    expect(formatTanggal("2026-12-06")).toBe("Minggu, 6 Des");
    expect(formatJam("10:00")).toBe("10.00");
    expect(formatJam("07:30:00")).toBe("07.30");
    expect(formatUang(500000)).toBe("Rp500.000");
    expect(formatUang(1500000)).toBe("Rp1.500.000");
    expect(formatUang(0)).toBe("Rp0");
  });
});
