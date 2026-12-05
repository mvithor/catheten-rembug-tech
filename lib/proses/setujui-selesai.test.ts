import { Op } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { KETERANGAN_SELESAI, type EkstraksiV1 } from "@/lib/kontrak";
import { ekstraksi, SEKARANG } from "@/lib/periksa/contoh";
import { ALASAN_TOLAK_PESANAN_SELESAI } from "@/lib/layanan/pesanan-selesai";
import { putuskanDraf } from "./setujui";
import { PESAN_SELESAI_BERUBAH, pesanSelesaiMendatang } from "./setujui-selesai";

const { kueri, transaksi, transaction } = vi.hoisted(() => {
  const transaction = { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } };
  return {
    transaction,
    transaksi: vi.fn(),
    kueri: {
      akun: { findOne: vi.fn() },
      draf: { findOne: vi.fn(), findAll: vi.fn(), update: vi.fn() },
      menu: { findAll: vi.fn() },
      pesanMasuk: { findAll: vi.fn(), findOne: vi.fn(), update: vi.fn() },
      pesanan: { findOne: vi.fn(), update: vi.fn() },
      itemPesanan: { findAll: vi.fn(), destroy: vi.fn(), bulkCreate: vi.fn() },
      pembayaran: { create: vi.fn(), findAll: vi.fn() },
      riwayatPesanan: { create: vi.fn(), findAll: vi.fn() },
    },
  };
});

vi.mock("@/lib/db", () => ({
  getDb: () => ({ sequelize: { transaction: transaksi } }),
  kueriAkun: (accountId: string) => {
    expect(accountId).toBe("akun-a");
    return kueri;
  },
}));

const model = <T extends object>(data: T) => ({ get: () => ({ ...data }), getDataValue: (kolom: keyof T) => data[kolom] });

let draf: { jenis: EkstraksiV1["intent"]; status: string; orderId: string | null; data: EkstraksiV1; kartuWaId?: string | null };
let pesanan: { id: string; status: string; tanggalKirim: string; total: number; updatedAt: Date };
const setujui = { accountId: "akun-a", draftId: "draf-1", aksi: "setujui", sekarang: SEKARANG } as const;

/** Meniru syarat status di WHERE: nilai tunggal atau Op.in. */
function statusCocok(syarat: unknown) {
  if (syarat === undefined) return true;
  if (typeof syarat === "string") return syarat === pesanan.status;
  return ((syarat as Record<symbol, string[]>)[Op.in] ?? []).includes(pesanan.status);
}

beforeEach(() => {
  vi.resetAllMocks();
  transaksi.mockImplementation((lakukan) => lakukan(transaction));
  draf = {
    jenis: "selesai", status: "menunggu", orderId: "pesanan-1",
    data: ekstraksi({ intent: "selesai", pelanggan: { nama: "Bu Rina", bukti: "bu rina" } }),
  };
  pesanan = { id: "pesanan-1", status: "aktif", tanggalKirim: "2026-12-04", total: 700000, updatedAt: new Date("2026-12-01") };
  kueri.akun.findOne.mockResolvedValue(model({ id: "akun-a" }));
  kueri.draf.findOne.mockImplementation(() => model({ id: "draf-1", createdAt: SEKARANG, ...draf }));
  kueri.draf.findAll.mockResolvedValue([]);
  kueri.draf.update.mockImplementation((ubah, { where }) => { if (where.id === "draf-1") Object.assign(draf, ubah); });
  kueri.pesanan.findOne.mockImplementation(({ where }) => where.id === pesanan.id && statusCocok(where.status) ? model(pesanan) : null);
  kueri.pesanan.update.mockImplementation((ubah) => Object.assign(pesanan, ubah));
  kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 200000 })]);
  kueri.menu.findAll.mockResolvedValue([]);
});

describe("Setujui kartu selesai", () => {
  it("memanggil inti layanan yang sama dengan web: status selesai, satu riwayat, draf disetujui", async () => {
    // Pesanan kemarin tetap bisa ditandai selesai, berbeda dengan ubah dan batal.
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-1" }))
      .resolves.toEqual({ status: "disetujui", orderId: "pesanan-1", balas: true });
    expect(pesanan.status).toBe("selesai");
    expect(kueri.draf.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ orderId: "pesanan-1", id: { [Op.ne]: "draf-1" } }), lock: "UPDATE", transaction,
    }));
    expect(kueri.pesanan.findOne).toHaveBeenCalledWith({ where: { id: "pesanan-1" }, transaction, lock: "UPDATE" });
    expect(kueri.riwayatPesanan.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      orderId: "pesanan-1", draftId: "draf-1", jenis: "ubah", keterangan: KETERANGAN_SELESAI,
      sebelum: { status: "aktif" }, sesudah: { status: "selesai" },
    }), { transaction });
    expect(draf.status).toBe("disetujui");
    expect(kueri.pembayaran.create).not.toHaveBeenCalled();
  });

  it("Setujui dua kali: ketukan kedua tidak menulis apa pun", async () => {
    await putuskanDraf({ ...setujui, pesanId: "pesan-1" });
    vi.clearAllMocks();
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-2" }))
      .resolves.toEqual({ status: "disetujui", orderId: "pesanan-1", balas: false });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.riwayatPesanan.create).not.toHaveBeenCalled();
  });

  it("Tolak tidak mengubah pesanan", async () => {
    await expect(putuskanDraf({ ...setujui, aksi: "tolak", pesanId: "pesan-1" }))
      .resolves.toEqual({ status: "ditolak", balas: true });
    expect(pesanan.status).toBe("aktif");
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
  });

  it("kartu lama: pesanan yang sudah selesai atau batal dijawab tanpa menulis", async () => {
    for (const [status, pesan] of [
      ["selesai", "Pesanan ini sudah ditandai selesai."],
      ["batal", "Pesanan yang sudah dibatalkan tidak bisa ditandai selesai."],
    ] as const) {
      pesanan.status = status;
      draf.status = "menunggu";
      await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan });
    }
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.riwayatPesanan.create).not.toHaveBeenCalled();
    expect(draf.status).toBe("menunggu");
    // Kartu WhatsApp yang sudah digantikan ditolak sebelum menyentuh pesanan.
    draf.kartuWaId = "wamid.baru";
    await expect(putuskanDraf({ ...setujui, konteksKartu: "wamid.lama" })).resolves.toEqual({ status: "kartu_basi" });
  });

  it("butir 4: draf lain dikunci berurutan id setelah akun", async () => {
    await putuskanDraf(setujui);
    expect(kueri.draf.findAll).toHaveBeenCalledWith(expect.objectContaining({ order: [["id", "ASC"]], lock: "UPDATE" }));
    expect(kueri.akun.findOne.mock.invocationCallOrder[0]).toBeLessThan(kueri.draf.findAll.mock.invocationCallOrder[0]);
  });

  it("butir 5: kartu lama ditolak bila pesanan dijadwal ulang ke tanggal mendatang", async () => {
    pesanan.tanggalKirim = "2026-12-07";
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan: pesanSelesaiMendatang("2026-12-07") });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(draf.status).toBe("menunggu");
  });

  it("butir 5: diubah sesudah kartu dibuat ditolak; selisih di bawah 1 ms (mikrodetik) dianggap sama", async () => {
    pesanan.updatedAt = new Date(SEKARANG.getTime());
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    pesanan = { ...pesanan, status: "aktif", updatedAt: new Date(SEKARANG.getTime() + 1) };
    draf.status = "menunggu";
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan: PESAN_SELESAI_BERUBAH });
  });

  it("menolak draf ubah lain yang menunggu untuk pesanan yang ditandai selesai", async () => {
    kueri.draf.findAll.mockResolvedValue([model({ id: "draf-ubah" })]);
    await putuskanDraf(setujui);
    expect(kueri.draf.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: "ditolak", alasanTolak: ALASAN_TOLAK_PESANAN_SELESAI }),
      expect.objectContaining({ where: expect.objectContaining({ id: { [Op.ne]: "draf-1" } }) }),
    );
  });
});

describe("pesanan selesai sebagai sasaran kartu lain", () => {
  beforeEach(() => {
    pesanan = { ...pesanan, status: "selesai", tanggalKirim: "2026-12-05" };
  });

  it("info bayar tetap bisa dicatat pada pesanan selesai", async () => {
    draf = {
      jenis: "info_bayar", status: "menunggu", orderId: "pesanan-1",
      data: ekstraksi({ intent: "info_bayar", bayar: { status: "dp", nominal: 100000, bukti: "transfer 100rb" } }),
    };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", orderId: "pesanan-1" });
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 100000 }), { transaction });
    expect(pesanan.status).toBe("selesai");
  });

  const bayarSelesai = () => ({
    jenis: "info_bayar" as const, status: "menunggu", orderId: "pesanan-1",
    data: ekstraksi({ intent: "info_bayar", bayar: { status: "dp", nominal: 100000, bukti: "transfer 100rb" } }),
  });

  it("butir 3: info bayar untuk pesanan selesai sampai 14 hari ke belakang; lebih lama ditolak", async () => {
    // SEKARANG Sabtu 5 Des: batasnya 21 Nov.
    draf = bayarSelesai();
    pesanan.tanggalKirim = "2026-11-21";
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    draf = bayarSelesai();
    pesanan.tanggalKirim = "2026-11-20";
    await expect(putuskanDraf(setujui))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Pesanan yang dimaksud sudah tidak aktif atau telah lewat." });
  });

  it("butir 3: kartu info bayar tetap sah bila perubahan sejak kartu dibuat hanya penandaan selesai", async () => {
    draf = bayarSelesai();
    pesanan.updatedAt = new Date(SEKARANG.getTime() + 1000);
    kueri.riwayatPesanan.findAll.mockResolvedValue([model({ keterangan: KETERANGAN_SELESAI })]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.riwayatPesanan.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { orderId: "pesanan-1", createdAt: { [Op.gte]: SEKARANG } }, transaction,
    }));
    // Ada pembayaran lain sejak kartu dibuat: tetap ditahan.
    draf = bayarSelesai();
    kueri.riwayatPesanan.findAll.mockResolvedValue([model({ keterangan: KETERANGAN_SELESAI }), model({ keterangan: "Pembayaran Rp50.000 dicatat." })]);
    await expect(putuskanDraf(setujui))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Pesanan ini sudah berubah sejak kartu dibuat. Teruskan ulang pesannya." });
  });

  it.each(["ubah", "batal"] as const)("%s tidak bisa menyasar pesanan selesai", async (jenis) => {
    draf = {
      jenis, status: "menunggu", orderId: "pesanan-1",
      data: ekstraksi({ intent: jenis, ...(jenis === "ubah" ? { kirim: { ...ekstraksi().kirim, jam: "11:00", bukti: "jam 11" } } : {}) }),
    };
    await expect(putuskanDraf(setujui))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Pesanan yang dimaksud sudah tidak aktif atau telah lewat." });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
  });
});
