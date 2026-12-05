import { describe, expect, it } from "vitest";
import { bacaIsianMenu, isianAwalMenu, tambahSebutan } from "./logika";

describe("isian menu", () => {
  it("memecah sebutan per koma dan membuang yang kembar", () => {
    expect(tambahSebutan(["naskun"], " Naskun, nasi kuning ,, nasi kuning")).toEqual(["naskun", "nasi kuning"]);
  });

  it("menyusun isian lengkap, termasuk sebutan yang belum ditekan Enter", () => {
    const hasil = bacaIsianMenu({
      ...isianAwalMenu(), nama: " Nasi Kuning ", harga: "25.000", sebutanBaru: "naskun", isi: "  ",
    });
    expect(hasil).toEqual({
      data: { nama: "Nasi Kuning", harga: 25_000, satuan: "box", alias: ["naskun"], isi: null, aktif: true },
    });
  });

  it("menunjuk kolom yang salah", () => {
    expect(bacaIsianMenu(isianAwalMenu())).toEqual({ galat: { nama: "Nama menu wajib diisi", harga: "Harga wajib diisi" } });
    expect(bacaIsianMenu({ ...isianAwalMenu(), nama: "A", harga: "25,5" }))
      .toEqual({ galat: { harga: "Isi harga dengan angka bulat" } });
  });
});
