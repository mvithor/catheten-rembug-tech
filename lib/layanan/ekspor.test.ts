import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { DaftarPesananSchema } from "@/lib/kontrak";
import mockPesanan from "@/mock/pesanan.json";
import { amankanTeks, susunEkspor } from "./ekspor";

const contoh = DaftarPesananSchema.parse(mockPesanan).baris;

async function buka(berkas: Uint8Array) {
  const buku = new ExcelJS.Workbook();
  await buku.xlsx.load(berkas.buffer as ArrayBuffer);
  return buku;
}

describe("unduhan Excel", () => {
  it("mengamankan teks yang bisa dibaca sebagai rumus", () => {
    for (const teks of ["=1+1", "+62", "-5", "@SUM(A1)", "\t=1"]) expect(amankanTeks(teks)).toBe(`'${teks}`);
    expect(amankanTeks("Bu Rina = lunas")).toBe("Bu Rina = lunas");
  });

  it("membuat lembar sesuai isi dengan nilai yang bisa dijumlahkan", async () => {
    const jahat = { ...contoh[1], namaTampil: '=HYPERLINK("x")', alamat: "@rumah" };
    const buku = await buka(await susunEkspor([jahat, contoh[2]], ["pesanan", "masak", "bayar"]));
    expect(buku.worksheets.map((lembar) => lembar.name))
      .toEqual(["Daftar pesanan", "Daftar masak", "Pembayaran dan sisa"]);

    const baris = buku.worksheets[0].getRow(2);
    expect(baris.getCell(1).value).toEqual(new Date("2026-12-06T00:00:00Z"));
    expect(baris.getCell(2).value).toBe("10.00");
    expect(baris.getCell(3).value).toBe(`'=HYPERLINK("x")`);
    expect(baris.getCell(6).value).toBe(700000);
    expect(baris.getCell(8).value).toBe(200000);
    expect(baris.getCell(9).value).toBe("DP");
    expect(baris.getCell(11).value).toBe("'@rumah");
    for (const lembar of buku.worksheets) {
      lembar.eachRow((satu) => satu.eachCell((sel) => expect(sel.type).not.toBe(ExcelJS.ValueType.Formula)));
    }
  });

  it("menjumlahkan daftar masak per tanggal dan menu; hanya lembar yang diminta", async () => {
    const buku = await buka(await susunEkspor([contoh[1], { ...contoh[1], id: contoh[2].id }], ["masak"]));
    expect(buku.worksheets).toHaveLength(1);
    expect(buku.worksheets[0].rowCount).toBe(2);
    expect(buku.worksheets[0].getRow(2).getCell(3).value).toBe(40);
  });
});
