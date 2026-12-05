import { describe, expect, it } from "vitest";
import { DaftarPesananSchema, DrafDitambahSchema, PenjualanSchema, PesananDetailSchema } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import { belumDibayarLainnya, bulanBerjalan, geserBulan, muatPenjualan } from "./penjualan";
import {
  muatDaftarPesanan,
  muatDetailPesanan,
  rentangCepat,
  tambahPesanan,
  urlEkspor,
  waktuWib,
} from "./pesanan";

const dasar = { hal: 1, per: 10 };

describe("data pesanan", () => {
  it("mengembalikan bentuk kontrak dengan jumlah per status", async () => {
    const hasil = DaftarPesananSchema.parse(await muatDaftarPesanan(dasar));
    expect(hasil.total).toBe(8);
    expect(hasil.jumlahPerStatus).toEqual(contoh.jumlahPerStatus);
  });

  it("menyaring cari, status, cara, dan tanggal; hitungan tab mengabaikan status", async () => {
    const menu = await muatDaftarPesanan({ ...dasar, cari: " snack ", status: "dp" });
    expect(menu.baris.map((p) => p.namaTampil)).toEqual(["Bu Wulan"]);
    expect(menu.jumlahPerStatus.semua).toBe(2);

    const ambil = await muatDaftarPesanan({ ...dasar, cara: "diambil", dari: "2026-12-07", sampai: "2026-12-07" });
    expect(ambil.baris.map((p) => p.namaTampil)).toEqual(["Pak Bayu"]);
  });

  it("membagi halaman", async () => {
    const hasil = await muatDaftarPesanan({ hal: 2, per: 5 });
    expect(hasil.baris).toHaveLength(3);
    expect(hasil.total).toBe(8);
  });

  it("memberi detail sesuai kontrak untuk semua baris, tanpa riwayat karangan", async () => {
    for (const { id } of contoh.baris) PesananDetailSchema.parse(await muatDetailPesanan(id));
    const lunas = await muatDetailPesanan(contoh.baris[0].id);
    expect(lunas?.teksTagihan).toBeNull();
    expect(lunas?.riwayat).toEqual([]);
    const belum = await muatDetailPesanan(contoh.baris[7].id);
    expect(belum?.teksTagihan).toContain("Rp525.000");
    expect(await muatDetailPesanan("tidak-ada")).toBeNull();
  });

  it("menambah pesanan membuka kartu contoh dan menolak teks kosong", async () => {
    DrafDitambahSchema.parse(await tambahPesanan("Pesan snack 10"));
    await expect(tambahPesanan("   ")).rejects.toThrow("Isi teks pesanan");
  });

  it("menghitung rentang cepat melewati batas bulan", () => {
    expect(rentangCepat("tujuh_hari", "2026-12-29")).toEqual({ dari: "2026-12-29", sampai: "2027-01-04" });
    expect(rentangCepat("bulan_lalu", "2026-12-06")).toEqual({ dari: "2026-11-01", sampai: "2026-11-30" });
  });

  it("mengubah waktu ke WIB, termasuk yang dikirim sebagai UTC", () => {
    expect(waktuWib("2026-12-05T15:10:00+07:00")).toEqual({ tanggal: "2026-12-05", jam: "15:10" });
    expect(waktuWib("2026-12-05T20:00:00Z")).toEqual({ tanggal: "2026-12-06", jam: "03:00" });
  });

  it("menyusun alamat ekspor", () => {
    expect(urlEkspor({ dari: "2026-12-01", isi: ["pesanan", "masak"] }))
      .toBe("/api/web/ekspor.xlsx?dari=2026-12-01&isi=pesanan%2Cmasak");
  });
});

describe("data penjualan", () => {
  it("hanya memberi data contoh untuk bulan berjalan", async () => {
    const data = PenjualanSchema.parse(await muatPenjualan(bulanBerjalan().bulan));
    expect(belumDibayarLainnya(data)).toBe(0);
    expect(await muatPenjualan("2026-11")).toBeNull();
  });

  it("menggeser bulan melewati tahun", () => {
    expect(geserBulan("2027-01", -1)).toBe("2026-12");
    expect(geserBulan("2026-12", 1)).toBe("2027-01");
  });
});
