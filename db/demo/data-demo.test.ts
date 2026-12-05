import { describe, expect, it } from "vitest";
import { EkstraksiV1Schema } from "../../lib/kontrak";
import { bangunDataDemo, hariIniWib } from "./data-demo";

describe("data demo K7", () => {
  it("menggeser jadwal dan kedua draf dari tanggal dasar, termasuk lintas tahun", () => {
    const demo = bangunDataDemo("2026-12-29");
    expect(demo.pesanan.map((row) => row.tanggalKirim)).toEqual([
      "2026-12-28", "2026-12-29", "2026-12-29", "2026-12-29",
      "2026-12-30", "2026-12-30", "2026-12-30", "2027-01-01",
    ]);
    expect(demo.draf.map((row) => row.data.kirim.tanggal)).toEqual(["2027-01-05", "2027-01-04"]);
    expect(demo.draf.map((row) => row.status)).toEqual(["menunggu", "menunggu"]);
    expect(demo.draf[0].data.transkrip).toContain("tujuh hari lagi");
    for (const draf of demo.draf) expect(EkstraksiV1Schema.safeParse(draf.data).success).toBe(true);
  });

  it("mempertahankan total dan pembayaran dari item K7", () => {
    const demo = bangunDataDemo("2026-12-06");
    expect(demo.menu).toHaveLength(4);
    expect(demo.pesanan.map((row) => [row.total, row.dibayar])).toEqual([
      [875000, 875000], [700000, 500000], [750000, 750000], [180000, 0],
      [600000, 300000], [525000, 525000], [500000, 0], [525000, 0],
    ]);
    for (const pesanan of [...demo.pesanan, ...demo.riwayat]) {
      expect(pesanan.item.reduce((total, item) => total + item.jumlah * item.hargaSatuan, 0)).toBe(pesanan.total);
    }
  });

  it.each([
    ["2026-12-06", ["2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]],
    ["2027-01-01", ["2026-08", "2026-09", "2026-10", "2026-11", "2026-12"]],
  ])("menghasilkan lima bulan penjualan deterministik untuk %s", (tanggal, bulan) => {
    const demo = bangunDataDemo(tanggal);
    expect(demo).toEqual(bangunDataDemo(tanggal));
    const nilaiBulan = bulan.map((periode) => [...demo.riwayat, ...demo.pesanan]
      .filter((row) => row.tanggalKirim.startsWith(periode))
      .reduce((total, row) => total + row.total, 0));
    expect(nilaiBulan).toEqual([18350000, 20800000, 22450000, 24700000, 26950000]);
    expect(demo.riwayat.every((row) => row.tanggalKirim < tanggal)).toBe(true);
  });

  it("menghitung hari ini pada tengah malam WIB dan menolak tanggal dasar tak sah", () => {
    expect(hariIniWib(new Date("2026-12-05T16:59:59Z"))).toBe("2026-12-05");
    expect(hariIniWib(new Date("2026-12-05T17:00:00Z"))).toBe("2026-12-06");
    expect(() => bangunDataDemo("2026-02-30")).toThrow();
  });
});
