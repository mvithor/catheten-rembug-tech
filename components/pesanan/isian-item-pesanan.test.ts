import { describe, expect, it } from "vitest";
import { alasanKunciItem, bacaPerubahanItem, siapkanItemPesanan } from "./isian-item-pesanan";

const menuItemId = "a44759ac-5ba7-45d7-8b7c-a8aff140e8db";
const item = { menuItemId, namaMenu: "Paket A", jumlah: 2, hargaSatuan: 25_000 };
const awal = [item];

describe("perubahan isi pesanan", () => {
  it("mengirim ID dan jumlah hanya ketika daftar berubah", () => {
    const isian = siapkanItemPesanan(awal);
    expect(bacaPerubahanItem(awal, isian)).toEqual({});
    expect(bacaPerubahanItem(awal, [{ ...isian[0], jumlah: "3" }]))
      .toEqual({ item: [{ menuItemId, jumlah: 3 }] });
  });

  it.each([null, undefined])("baris tanpa ID menu (%s) menjadi menu lain dengan nama dan harga tercatat", (id) => {
    const liwet = { menuItemId: id, namaMenu: "Nasi Liwet", jumlah: 20, hargaSatuan: 30_000 };
    const lama = [item, liwet];
    expect(alasanKunciItem(lama)).toBeUndefined();
    const isian = siapkanItemPesanan(lama);
    expect(isian[1]).toMatchObject({ menuItemId: "menu-lain", namaLain: "Nasi Liwet", hargaLain: "30000" });
    expect(bacaPerubahanItem(lama, isian)).toEqual({});
    expect(bacaPerubahanItem(lama, [isian[0], { ...isian[1], jumlah: "25" }])).toEqual({ item: [
      { menuItemId, jumlah: 2 }, { menuItemId: null, namaMenu: "Nasi Liwet", hargaSatuan: 30_000, jumlah: 25 },
    ] });
  });

  it("menambah menu lain hanya dengan nama dan harga minimal Rp1.000", () => {
    const [baris] = siapkanItemPesanan(awal);
    const lain = { kunci: 1, menuItemId: "menu-lain", jumlah: "5", namaLain: "Nasi Liwet", hargaLain: "500" };
    expect(bacaPerubahanItem(awal, [baris, lain])).toHaveProperty("galat");
    expect(bacaPerubahanItem(awal, [baris, { ...lain, hargaLain: "30000" }])).toEqual({ item: [
      { menuItemId, jumlah: 2 }, { menuItemId: null, namaMenu: "Nasi Liwet", hargaSatuan: 30_000, jumlah: 5 },
    ] });
  });

  it("mempertahankan daftar lama jika ada ID ganda", () => {
    expect(alasanKunciItem([item, item])).toBe("Ada item yang memakai menu yang sama.");
    expect(bacaPerubahanItem([item, item], siapkanItemPesanan(awal))).toEqual({});
  });

  it("menolak daftar pengganti yang kosong atau belum lengkap", () => {
    const [baris] = siapkanItemPesanan(awal);
    expect(bacaPerubahanItem(awal, [])).toHaveProperty("galat");
    expect(bacaPerubahanItem(awal, [{ ...baris, menuItemId: "" }])).toHaveProperty("galat");
    expect(bacaPerubahanItem(awal, [{ ...baris, jumlah: "0" }])).toHaveProperty("galat");
    expect(bacaPerubahanItem(awal, [baris, { ...baris, kunci: 1 }])).toHaveProperty("galat");
  });
});
