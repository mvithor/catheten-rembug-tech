import { Sequelize } from "sequelize";
import { describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { DaftarPesananSchema, PenjualanSchema, type PesananRingkas } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import mockPenjualan from "@/mock/penjualan.json";
import mockPesanan from "@/mock/pesanan.json";
import { ambilPenjualan, susunPenjualan } from "./penjualan";

const akun = "10000000-0000-4000-8000-000000000000";
const contoh = DaftarPesananSchema.parse(mockPesanan).baris;
const harapan = PenjualanSchema.parse(mockPenjualan);
// Lima bulan lampau: satu pesanan lunas senilai bulan itu.
const lampau: PesananRingkas[] = harapan.grafik.slice(0, -1).map(({ bulan, nilai }) => ({
  ...contoh[0], tanggalKirim: `${bulan}-10`, total: nilai, dibayar: nilai,
}));

describe("penjualan", () => {
  it("sama dengan data contoh untuk bulan Desember", () => {
    expect(susunPenjualan("2026-12", [...lampau, ...contoh])).toEqual(harapan);
  });

  it("bulan kosong menghasilkan nol dan grafik melewati batas tahun", () => {
    const hasil = PenjualanSchema.parse(susunPenjualan("2027-02", contoh));
    expect(hasil).toMatchObject({ penjualan: 0, uangMasuk: 0, belumDibayar: 0, jumlahPesanan: 0, bulanLalu: 0 });
    expect(hasil.grafik.map(({ bulan }) => bulan))
      .toEqual(["2026-09", "2026-10", "2026-11", "2026-12", "2027-01", "2027-02"]);
  });

  it("B10 mengelompokkan pelanggan per customerId, lalu nama dinormalkan", () => {
    const satu = (id: string, namaTampil: string): PesananRingkas => ({ ...contoh[0], id, namaTampil, tanggalKirim: "2026-12-06", total: 100000 });
    const pemilik = new Map([["a", { id: "p1", nama: "Bu Rina" }], ["b", { id: "p1", nama: "Bu Rina" }], ["c", { id: "p2", nama: "Bu Rina" }]]);
    const hasil = susunPenjualan("2026-12", [satu("a", "Bu Rina"), satu("b", "bu RT"), satu("c", "Bu Rina"),
      satu("d", "Pak Darto"), satu("e", " pak  darto ")], pemilik);
    expect(hasil.pelangganTerbesar).toEqual([
      { nama: "Bu Rina", pesanan: 2, nilai: 200000 },
      { nama: "Pak Darto", pesanan: 2, nilai: 200000 },
      { nama: "Bu Rina", pesanan: 1, nilai: 100000 },
    ]);
  });

  it("butir 10 menu terlaris mengelompokkan nama menu lain yang dinormalkan", () => {
    const satu = (id: string, namaMenu: string): PesananRingkas => ({ ...contoh[0], id, tanggalKirim: "2026-12-06",
      item: [{ namaMenu, jumlah: 10, hargaSatuan: 30000 }] });
    const hasil = susunPenjualan("2026-12", [satu("a", "Nasi Liwet"), satu("b", "nasi  liwet.")]);
    expect(hasil.menuTerlaris.filter(({ namaMenu }) => /liwet/i.test(namaMenu))).toEqual([
      expect.objectContaining({ namaMenu: "Nasi Liwet", jumlah: 20 }),
    ]);
  });

  it("memakai satu kueri pesanan milik akun, tanpa yang batal, untuk enam bulan", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    const sql: string[] = [];
    vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
      sql.push(perintah);
      return [];
    }) as never);
    await ambilPenjualan(akun, "2026-12", siapkanModel(sequelize));
    expect(sql).toHaveLength(1);
    for (const potongan of [`'${akun}'`, "!= 'batal'", ">= '2026-07-01'", "< '2027-01-01'"]) {
      expect(sql[0]).toContain(potongan);
    }
    await sequelize.close();
  });
});
