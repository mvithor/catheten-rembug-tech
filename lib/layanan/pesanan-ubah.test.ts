import { beforeEach, describe, expect, it, vi } from "vitest";
import { ubahPesanan } from "./pesanan";

const { kueri, transaction } = vi.hoisted(() => ({
  kueri: {
    pesanan: { findOne: vi.fn(), update: vi.fn() },
    itemPesanan: { findAll: vi.fn(), destroy: vi.fn(), bulkCreate: vi.fn() },
    menu: { findAll: vi.fn() },
    pembayaran: { findAll: vi.fn() },
    riwayatPesanan: { create: vi.fn() },
  },
  transaction: { LOCK: { UPDATE: "UPDATE" } },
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
});

describe("ubah pesanan dari web", () => {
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
