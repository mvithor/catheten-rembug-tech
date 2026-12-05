import { describe, expect, it, vi } from "vitest";
import type { Draf, Menu } from "@/lib/kontrak";
import { isianItem, itemLainSah, MENU_LAIN } from "./kartu-keputusan";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/cek",
}));

const idAyam = "a44759ac-5ba7-45d7-8b7c-a8aff140e8db";
// Nama menu sudah diganti sejak pesanan dicatat.
const menu = [{ id: idAyam, nama: "Paket ayam bakar", alias: [], satuan: "box", harga: 25_000 }] as unknown as Menu[];
const lama = (jumlah: number) => ({ menuItemId: idAyam, namaMenu: "Nasi box ayam", jumlah, hargaSatuan: 25_000 });

const ubah = (item: ReturnType<typeof lama>[], nama: string | null, selisih: number) => ({
  jenis: "ubah",
  sasaran: { item },
  data: { item: [{ menu: nama, teks: null, jumlah: null, selisih, harga_satuan: null }] },
}) as unknown as Draf;

describe("isianItem untuk revisi", () => {
  it("mengisi jumlah tambah N setelah nama menu berganti", () => {
    expect(isianItem(ubah([lama(10)], "Paket ayam bakar", 5), menu))
      .toEqual([{ id: 0, menuItemId: idAyam, jumlah: "15" }]);
  });

  it("mengenali satu-satunya menu lewat ID saat revisi tidak menyebut nama", () => {
    expect(isianItem(ubah([lama(10)], null, 5), menu))
      .toEqual([{ id: 0, menuItemId: idAyam, jumlah: "15" }]);
  });

  it("menjumlahkan baris menu ganda lama sebelum menambah", () => {
    expect(isianItem(ubah([lama(10), lama(4)], null, 5), menu))
      .toEqual([{ id: 0, menuItemId: idAyam, jumlah: "19" }]);
  });

  it("2 menu nonaktif milik sasaran tetap dipilih, menu nonaktif lain tidak dapat dipilih", () => {
    const katalog = [{ ...menu[0], aktif: false }, {
      ...menu[0], id: "621c7311-e3f9-412f-adec-fad03f844edb", nama: "Snack box", aktif: false,
    }];
    expect(isianItem(ubah([lama(10)], "Paket ayam bakar", 5), katalog))
      .toEqual([{ id: 0, menuItemId: idAyam, jumlah: "15" }]);
    const tidakDikenal = ubah([lama(10)], null, 5);
    tidakDikenal.data.item[0].teks = "Snack box";
    expect(isianItem(tidakDikenal, katalog)[0].menuItemId).toBe("");
  });
});

describe("isianItem untuk menu di luar daftar", () => {
  it("pesanan baru dengan sebutan di luar daftar menjadi Menu lain beserta nama dan harganya", () => {
    const draf = {
      jenis: "pesanan_baru", sasaran: null,
      data: { item: [{ menu: null, teks: "Nasi Liwet", jumlah: 20, selisih: null, harga_satuan: 30_000 }] },
    } as unknown as Draf;
    const [baris] = isianItem(draf, menu);
    expect(baris).toEqual({ id: 0, menuItemId: MENU_LAIN, jumlah: "20", namaLain: "Nasi Liwet", hargaLain: "30000" });
    expect(itemLainSah(baris)).toBe(true);
    expect(itemLainSah({ ...baris, hargaLain: "500" })).toBe(false);
    expect(itemLainSah({ ...baris, namaLain: " " })).toBe(false);
  });
});
