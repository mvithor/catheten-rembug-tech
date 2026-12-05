// Item di luar daftar menu (menuItemId null) ikut dihitung di penjualan, daftar masak, dan Excel.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { DaftarPesananSchema, type PesananRingkas } from "@/lib/kontrak";
import mockPesanan from "@/mock/pesanan.json";
import { susunEkspor } from "./ekspor";
import { susunHariIni } from "./hari-ini";
import { susunPenjualan } from "./penjualan";

const dasar = DaftarPesananSchema.parse(mockPesanan).baris[0];
const liwet: PesananRingkas = {
  ...dasar, id: "7a1f0c3e-2b4d-4e5f-8a9b-0c1d2e3f4a5b", namaTampil: "Bu Ani", tanggalKirim: "2026-12-08", status: "aktif",
  item: [{ menuItemId: null, namaMenu: "Nasi Liwet", jumlah: 20, hargaSatuan: 30000 }],
  totalBox: 20, total: 600000, dibayar: 0, sisa: 600000, statusBayar: "belum_bayar",
};

describe("menu di luar daftar ikut dihitung", () => {
  it("penjualan dan menu terlaris", () => {
    const hasil = susunPenjualan("2026-12", [liwet]);
    expect(JSON.stringify(hasil)).toContain("Nasi Liwet");
    expect(hasil.menuTerlaris).toContainEqual(expect.objectContaining({ namaMenu: "Nasi Liwet", jumlah: 20 }));
  });

  it("daftar masak hari itu", () => {
    const hasil = susunHariIni("2026-12-08", [liwet], [], []);
    expect(hasil.daftarMasak).toEqual([{ namaMenu: "Nasi Liwet", jumlah: 20 }]);
  });

  it("Excel daftar pesanan dan daftar masak", async () => {
    const buku = new ExcelJS.Workbook();
    await buku.xlsx.load((await susunEkspor([liwet], ["pesanan", "masak"])).buffer as ArrayBuffer);
    const isi = buku.worksheets.flatMap((lembar) => {
      const sel: unknown[] = [];
      lembar.eachRow((baris) => baris.eachCell((satu) => sel.push(satu.value)));
      return sel;
    });
    expect(isi).toContain("Nasi Liwet x 20");
    expect(isi).toContain("Nasi Liwet");
    expect(isi).toContain(20);
  });
});
