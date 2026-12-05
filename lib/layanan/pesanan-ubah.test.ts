import { beforeEach, describe, expect, it, vi } from "vitest";
import { ubahPesanan } from "./pesanan";
import { tambahMenu, ubahMenu } from "./menu";

const { kueri, transaction } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanan: { findOne: vi.fn(), update: vi.fn(), findAll: vi.fn() },
    itemPesanan: { findAll: vi.fn(), destroy: vi.fn(), bulkCreate: vi.fn() },
    menu: { findAll: vi.fn(), create: vi.fn(), update: vi.fn() },
    pembayaran: { findAll: vi.fn() },
    riwayatPesanan: { create: vi.fn() },
  },
  transaction: { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } },
}));
vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri, getDb: vi.fn() }));

const model = <T extends object>(nilai: T) => ({
  get: () => nilai,
  getDataValue: (kolom: keyof T) => nilai[kolom],
});
const db = {
  sequelize: { transaction: (lakukan: (tx: typeof transaction) => unknown) => lakukan(transaction) },
  model: {},
} as never;

beforeEach(() => {
  vi.resetAllMocks();
  kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", status: "aktif", total: 300000, jamKirim: null }));
  kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000 })]);
  kueri.menu.findAll.mockResolvedValue([model({ id: "m2", nama: "Snack Box", harga: 12000 })]);
  kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 100000 })]);
  kueri.pesanan.findAll.mockResolvedValue([]);
});

describe("ubah pesanan dari web", () => {
  it("mengunci akun sebelum pesanan saat mengganti pelanggan", async () => {
    kueri.pelanggan.findAll.mockResolvedValue([model({ id: "pelanggan-rina", nama: "Bu Rina", namaLain: [], alamat: null })]);
    await ubahPesanan("akun-a", "pesanan-1", { namaPelanggan: "Bu Rina", alasan: "Koreksi" }, db).catch(() => undefined);
    expect(kueri.akun.findOne.mock.invocationCallOrder[0]).toBeLessThan(kueri.pesanan.findOne.mock.invocationCallOrder[0]);
    expect(kueri.pesanan.update).toHaveBeenCalledWith(expect.objectContaining({ customerId: "pelanggan-rina" }), expect.anything());
  });

  it("T1 menolak harga Rp0 dari item lama, item baru, dan formulir menu", async () => {
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 0 })]);
    kueri.menu.findAll.mockResolvedValue([model({ id: "m1", nama: "Paket A", harga: 0 })]);
    for (const menuItemId of ["m1", "m2"]) {
      await expect(ubahPesanan("akun-a", "pesanan-1", { item: [{ menuItemId, jumlah: 20 }], alasan: "Uji" }, db))
        .rejects.toMatchObject({ status: 400, galat: "harga_tidak_sah" });
    }
    const menu = { nama: "Paket A", harga: 0, satuan: "box" as const, alias: [], aktif: true };
    await expect(tambahMenu("akun-a", menu)).rejects.toMatchObject({ status: 400, galat: "harga_tidak_sah" });
    await expect(ubahMenu("akun-a", "m1", menu)).rejects.toMatchObject({ status: 400, galat: "harga_tidak_sah" });
    expect(kueri.menu.create).not.toHaveBeenCalled();
    expect(kueri.menu.update).not.toHaveBeenCalled();
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.itemPesanan.bulkCreate).not.toHaveBeenCalled();
  });

  it("menambah menu di luar daftar dengan nama dan harga dari pemilik, ID menu kosong", async () => {
    // Ringkasan sesudah simpan tidak diuji di sini.
    await ubahPesanan("akun-a", "pesanan-1", { item: [
      { menuItemId: "m2", jumlah: 25 }, { menuItemId: null, namaMenu: " Nasi Liwet ", hargaSatuan: 30000, jumlah: 20 },
    ], alasan: "Uji" }, db).catch(() => undefined);
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledWith([
      { menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000, orderId: "pesanan-1" },
      { menuItemId: null, namaMenu: "Nasi Liwet", jumlah: 20, hargaSatuan: 30000, orderId: "pesanan-1" },
    ], { transaction });
    expect(kueri.pesanan.update).toHaveBeenCalledWith(expect.objectContaining({ total: 25 * 12000 + 20 * 30000 }), expect.anything());
  });

  it("menolak total baru di bawah uang yang sudah dibayar dengan 409", async () => {
    await expect(ubahPesanan("akun-a", "pesanan-1", { item: [{ menuItemId: "m2", jumlah: 5 }], alasan: "Uji" }, db))
      .rejects.toMatchObject({
        status: 409, galat: "total_kurang_dari_dibayar",
        message: "Total baru Rp60.000 lebih kecil dari yang sudah dibayar Rp100.000. Pesanan tidak diubah.",
      });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
  });

  it("menolak item kosong dengan 400", async () => {
    await expect(ubahPesanan("akun-a", "pesanan-1", { item: [], alasan: "Uji" }, db))
      .rejects.toMatchObject({ status: 400, galat: "item_kosong" });
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
  });
});
