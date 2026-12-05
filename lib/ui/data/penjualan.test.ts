import { afterEach, describe, expect, it, vi } from "vitest";
import type { Penjualan } from "@/lib/kontrak";
import { belumDibayarLainnya, bulanBerjalan, geserBulan, muatPenjualan } from "./penjualan";

const kosong: Penjualan = {
  penjualan: 0, uangMasuk: 0, belumDibayar: 0, jumlahPesanan: 0, jumlahBox: 0, bulanLalu: 0,
  grafik: [], tagihanTerbesar: [], menuTerlaris: [], pelangganTerbesar: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("data penjualan", () => {
  it("memakai bulan WIB, bukan bulan UTC", () => {
    expect(bulanBerjalan(new Date("2026-11-30T17:30:00Z"))).toEqual({ bulan: "2026-12", tanggal: "2026-12-01" });
    expect(bulanBerjalan(new Date("2026-11-30T16:30:00Z"))).toEqual({ bulan: "2026-11", tanggal: "2026-11-30" });
  });

  it("meminta bulan yang dipilih ke API dan memeriksa bentuknya", async () => {
    const tiruan = vi.fn().mockImplementation(async () => Response.json(kosong));
    vi.stubGlobal("fetch", tiruan);
    await expect(muatPenjualan("2026-11")).resolves.toEqual(kosong);
    expect(tiruan).toHaveBeenCalledWith("/api/web/penjualan?bulan=2026-11", expect.anything());

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ penjualan: 1 })));
    await expect(muatPenjualan("2026-11")).rejects.toThrow("Balasan server tidak bisa dibaca.");
  });

  it("menggeser bulan melewati tahun", () => {
    expect(geserBulan("2027-01", -1)).toBe("2026-12");
    expect(geserBulan("2026-12", 1)).toBe("2027-01");
  });

  it("menghitung sisa di luar daftar tagihan terbesar tanpa nilai negatif", () => {
    expect(belumDibayarLainnya({ ...kosong, belumDibayar: 500 })).toBe(500);
    expect(belumDibayarLainnya(kosong)).toBe(0);
  });
});
