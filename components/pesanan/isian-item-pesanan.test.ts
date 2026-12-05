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

  it.each([null, undefined])("mempertahankan item lama ketika ID menu %s", (id) => {
    const lama = [item, { ...item, menuItemId: id }];
    expect(alasanKunciItem(lama)).toBe("Ada item yang belum tertaut ke menu.");
    expect(bacaPerubahanItem(lama, siapkanItemPesanan(awal))).toEqual({});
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
