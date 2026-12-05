import { describe, expect, it } from "vitest";
import { DaftarDrafSchema, DaftarPesananSchema, HariIniSchema } from "@/lib/kontrak";
import mockDraf from "@/mock/draf.json";
import mockHariIni from "@/mock/hari-ini.json";
import mockPesanan from "@/mock/pesanan.json";
import { susunHariIni } from "./hari-ini";

const contoh = HariIniSchema.parse(mockHariIni);
const pesanan = DaftarPesananSchema.parse(mockPesanan).baris.filter(({ status }) => status !== "batal");
const draf = DaftarDrafSchema.parse(mockDraf).draf;

describe("hitungan hari ini", () => {
  const hasil = HariIniSchema.parse(susunHariIni(contoh.tanggal, pesanan, draf, contoh.perubahan));

  it("sama dengan data contoh untuk jadwal, pita, daftar masak, dan pembayaran", () => {
    expect(hasil.jadwal).toEqual(contoh.jadwal);
    expect(hasil.pita).toEqual(contoh.pita);
    expect(hasil.daftarMasak).toEqual(contoh.daftarMasak);
    expect(hasil.pembayaran).toEqual({ nilai: 1630000, masuk: 1250000, belum: 380000 });
  });

  it("menyusun perlu tindakan: cek, tagih, lalu besok", () => {
    const rujukan = (daftar: typeof hasil.perluTindakan) =>
      daftar.map(({ jenis, orderId, draftId }) => ({ jenis, orderId, draftId }));
    expect(rujukan(hasil.perluTindakan)).toEqual(rujukan(contoh.perluTindakan));
    expect(hasil.perluTindakan[2]).toMatchObject({
      judul: "Sisa bayar Bu Rina", keterangan: "Rp200.000 untuk Paket A 20.",
    });
    expect(hasil.perluTindakan.at(-1)?.keterangan).toBe("85 box dari 3 pesanan.");
  });

  it("hari tanpa kiriman kosong tetapi tetap memuat draf yang menunggu", () => {
    const kosong = susunHariIni("2027-01-01", pesanan, draf, []);
    expect(kosong.jadwal).toEqual([]);
    expect(kosong.daftarMasak).toEqual([]);
    expect(kosong.pembayaran).toEqual({ nilai: 0, masuk: 0, belum: 0 });
    expect(kosong.perluTindakan.map(({ jenis }) => jenis)).toEqual(["cek", "cek"]);
  });
});
