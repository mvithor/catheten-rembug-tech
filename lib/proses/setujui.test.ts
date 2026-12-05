import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EkstraksiV1 } from "@/lib/kontrak";
import { KOLOM_ANGKA_BELUM_DIPAKAI } from "@/lib/periksa/batas";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "@/lib/periksa/contoh";
import { ringkasPerubahanDraf } from "@/lib/ui/data/perubahan-draf";
import { putuskanDraf } from "./setujui";

const { kueri, transaksi, transaction } = vi.hoisted(() => {
  const transaction = { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } };
  return {
    transaction,
    transaksi: vi.fn(),
    kueri: {
      akun: { findOne: vi.fn() },
      draf: { findOne: vi.fn(), findAll: vi.fn(), update: vi.fn() },
      menu: { findAll: vi.fn() },
      pelanggan: { findAll: vi.fn(), create: vi.fn() },
      pesanMasuk: { findAll: vi.fn(), findOne: vi.fn(), update: vi.fn() },
      pesanan: { create: vi.fn(), findOne: vi.fn(), update: vi.fn() },
      itemPesanan: { bulkCreate: vi.fn(), findAll: vi.fn(), destroy: vi.fn() },
      pembayaran: { create: vi.fn(), findAll: vi.fn() },
      riwayatPesanan: { create: vi.fn() },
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

const model = <T extends object>(data: T) => ({
  get: () => ({ ...data }),
  getDataValue: (kolom: keyof T) => data[kolom],
});
const data = ekstraksi({
  pelanggan: { nama: "Bu Uji", bukti: "Bu Uji" },
  item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 Snack Box" })],
  kirim: kirim({ tanggal: "2026-12-08", bukti: "8 Des" }),
  bayar: { status: "dp", nominal: 50000, bukti: "DP 50000" },
});

let draf: {
  jenis: EkstraksiV1["intent"]; status: string; orderId: string | null; data: EkstraksiV1;
  createdAt?: Date; kartuWaId?: string | null;
  pemeriksaan?: { kolom: string; lulus: boolean; pesan: string }[];
};
const setujui = { accountId: "akun-a", draftId: "draf-1", aksi: "setujui", sekarang: SEKARANG } as const;

beforeEach(() => {
  vi.resetAllMocks();
  let selesai = Promise.resolve();
  transaksi.mockImplementation((lakukan) => {
    const hasil = selesai.then(() => lakukan(transaction));
    selesai = hasil.then(() => undefined, () => undefined);
    return hasil;
  });
  draf = { jenis: "pesanan_baru", status: "menunggu", orderId: null, data };
  kueri.draf.findOne.mockImplementation(() => model({ id: "draf-1", ...draf }));
  kueri.draf.update.mockImplementation((ubah) => Object.assign(draf, ubah));
  kueri.akun.findOne.mockResolvedValue(model({ id: "akun-a" }));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  kueri.pelanggan.findAll.mockResolvedValue([model({ id: "pelanggan-lama", nama: "Nama Lain", namaLain: ["BU UJI"] })]);
  kueri.pesanMasuk.findAll.mockResolvedValue([model({ tipe: "teks", sumber: "whatsapp", isi: "25 Snack Box", transkrip: null })]);
  kueri.pesanan.create.mockResolvedValue(model({ id: "pesanan-1" }));
});

describe("putusan draf", () => {
  it.each(["pesanan_baru", "ubah"] as const)("tanggal bentrok pada %s memblokir Setujui lewat web dan WhatsApp", async (jenis) => {
    const tanya = "Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?";
    draf = {
      ...draf, jenis, orderId: jenis === "ubah" ? "pesanan-1" : null,
      data: { ...data, intent: jenis, kirim: { ...data.kirim, tanggal: null } },
      pemeriksaan: [{ kolom: "kirim.tanggal", lulus: false, pesan: `Minggu itu 6 Des, sedangkan 7 Des hari Senin.\n${tanya}` }],
    };
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan: tanya });
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-setujui" })).resolves.toEqual({ status: "belum_lengkap", pesan: tanya });
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
  });

  it("memeriksa ulang tanggal yang lewat setelah kartu dibuat", async () => {
    await expect(putuskanDraf({ ...setujui, sekarang: new Date("2026-12-09T00:00:00+07:00") }))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Tanggal 8 Des sudah lewat. Maksudnya Selasa, 15 Des?" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
  });

  it("T2 membandingkan konteks kartu saat sudah dikunci, termasuk versi null", async () => {
    for (const aksi of ["setujui", "tolak"] as const) {
      for (const kartuWaId of [null, "wamid.baru"]) {
        draf.kartuWaId = kartuWaId;
        await expect(putuskanDraf({ ...setujui, aksi, konteksKartu: "wamid.lama" })).resolves.toEqual({ status: "kartu_basi" });
      }
    }
    expect(kueri.draf.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: transaction.LOCK.UPDATE, transaction }));
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
  });

  it("B4 teks ya tanpa konteks tidak menyetujui draf yang kartunya sudah digantikan ubahan web", async () => {
    draf.createdAt = SEKARANG;
    draf.kartuWaId = null;
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-ya", dariTeks: true })).resolves.toEqual({ status: "kartu_belum_dilihat" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();
    draf.kartuWaId = "wamid.baru";
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-ya", dariTeks: true })).resolves.toMatchObject({ status: "disetujui" });
  });

  it("T2 menerima teks hingga 30 menit dan menolak ya atau tolak yang sudah lewat", async () => {
    draf.createdAt = new Date(SEKARANG.getTime() - 1_800_001);
    for (const aksi of ["setujui", "tolak"] as const) {
      await expect(putuskanDraf({ ...setujui, aksi, dariTeks: true })).resolves.toEqual({
        status: "belum_lengkap", pesan: "Kartu ini sudah tidak berlaku.",
      });
    }
    expect(kueri.draf.update).not.toHaveBeenCalled();
    draf.createdAt = new Date(SEKARANG.getTime() - 1_800_000);
    await expect(putuskanDraf({ ...setujui, aksi: "tolak", dariTeks: true })).resolves.toMatchObject({ status: "ditolak" });
  });

  it("T3 pembayaran pertama memajukan versi pesanan, revisi kedua ditahan dan retry pertama tetap idempoten", async () => {
    const dibuat = new Date(SEKARANG.getTime() - 5_000);
    const pesanan = { id: "pesanan-sama", tanggalKirim: "2026-12-08", jamKirim: "10:00", total: 700000,
      updatedAt: new Date(dibuat.getTime() - 1000) };
    kueri.pesanan.findOne.mockImplementation(() => model(pesanan));
    kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 500000 })]);
    kueri.pesanan.update.mockImplementation((isian) => Object.assign(pesanan, isian, { updatedAt: SEKARANG }));
    const bayar = { jenis: "info_bayar", status: "menunggu", orderId: pesanan.id, createdAt: dibuat,
      data: ekstraksi({ intent: "info_bayar", bayar: { status: "dp", nominal: 100000, bukti: "bayar lagi 100rb" } }),
    } as const;
    draf = { ...bayar };
    await expect(putuskanDraf({ ...setujui, pesanId: "bayar-1" })).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pesanan.update).toHaveBeenCalledExactlyOnceWith({ total: 700000, updatedAt: expect.any(Date) },
      { where: { id: pesanan.id }, transaction, silent: true });
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 100000 }), { transaction });
    kueri.pesanMasuk.findOne.mockResolvedValue(model({ id: "bayar-1" }));
    await expect(putuskanDraf({ ...setujui, pesanId: "bayar-1" })).resolves.toMatchObject({ status: "disetujui", balas: true });

    draf = { ...bayar, jenis: "ubah", data: ekstraksi({ intent: "ubah", kirim: kirim({ jam: "11:00" }) }) };
    await expect(putuskanDraf({ ...setujui, draftId: "draf-2" })).resolves.toEqual({ status: "belum_lengkap",
      pesan: "Pesanan ini sudah berubah sejak kartu dibuat. Teruskan ulang pesannya.",
    });
    expect(kueri.pesanan.update).toHaveBeenCalledOnce();
    expect(kueri.pembayaran.create).toHaveBeenCalledOnce();
  });

  it("T4 menahan seluruh revisi jika satu usulan menu belum mencantumkan jumlah", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ menu: "Paket A" })], kirim: kirim({ jam: "11:00" }),
    }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: "10:00", total: 700000 }));
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 })]);
    for (const pesanId of [undefined, "pesan-1"]) {
      await expect(putuskanDraf({ ...setujui, pesanId })).resolves.toEqual({ status: "belum_lengkap", pesan: "Berapa jumlah Paket A?" });
    }
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
  });

  it.each([
    { nominal: 600000, kumulatif: true, tambahan: false, jumlah: 100000 },
    { nominal: 400000, kumulatif: true, tambahan: false, jumlah: 0 },
    { nominal: 100000, kumulatif: false, tambahan: false, jumlah: 0 },
    { nominal: 100000, kumulatif: false, tambahan: true, jumlah: 100000 },
  ])("K3 Setujui menerapkan Rp$jumlah dari nominal Rp$nominal dan cara baca draf", async ({ nominal, kumulatif, tambahan, jumlah }) => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      kirim: kirim({ jam: "11:00" }), bayar: { status: "dp", nominal, bukti: null, kumulatif, tambahan },
    }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: "10:00", total: 700000 }));
    kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 500000 })]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    if (jumlah) expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah }), { transaction });
    else expect(kueri.pembayaran.create).not.toHaveBeenCalled();
  });

  it("menahan pesanan baru tanpa menu atau harga positif dari web maupun WhatsApp", async () => {
    for (const [isian, pesan] of [
      [item({ teks: "50 porsi", jumlah: 50 }), "Menu yang mana? Pilih Paket A atau Snack Box."],
      // Menu di luar daftar tanpa harga sah: harganya ditanyakan, tidak disimpan Rp0.
      [item({ menu: "Paket Fiktif", jumlah: 50 }), "Berapa harga per box untuk Paket Fiktif?"],
      [item({ menu: "Paket Fiktif", jumlah: 50, harga_satuan: 500, bukti_harga: "harga 500" }), "Berapa harga per box untuk Paket Fiktif?"],
      [item({ menu: "Paket A", jumlah: 50, harga_satuan: 0 }), "Menu yang mana? Pilih Paket A atau Snack Box."],
    ] as const) {
      draf.data = { ...data, item: [isian] };
      for (const pesanId of [undefined, "pesan-uji"]) {
        await expect(putuskanDraf({ ...setujui, pesanId })).resolves.toEqual({ status: "belum_lengkap", pesan });
      }
    }
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.itemPesanan.bulkCreate).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();
  });

  it("mengganti jumlah item tunggal untuk 'jadi 35 porsi' dan menahan menu tak dikenal dalam perubahan", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah" }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: "10:00:00", total: 1750000 }));
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m1", namaMenu: "Paket A", jumlah: 50, hargaSatuan: 35000 })]);
    kueri.pembayaran.findAll.mockResolvedValue([]);
    for (const isian of [item({ teks: "Paket Fiktif", jumlah: 35 }), item({ menu: "Paket A", jumlah: 35, harga_satuan: 0 })]) {
      draf.data.item = [isian];
      for (const pesanId of [undefined, "pesan-uji"]) {
        await expect(putuskanDraf({ ...setujui, pesanId })).resolves.toEqual({
          status: "belum_lengkap", pesan: "Menu yang mana? Pilih Paket A atau Snack Box.",
        });
      }
    }
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();

    draf.data.item = [item({ teks: "35 porsi", jumlah: 35, bukti: "jadi 35 porsi" })];
    await expect(putuskanDraf({ ...setujui, pesanId: "revisi" })).resolves.toMatchObject({ status: "disetujui", orderId: "pesanan-1" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 35, hargaSatuan: 35000 },
    ], { transaction });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
  });

  it("U1 dan U2 Setujui mengganti jumlah di pesanan semula, Tolak membiarkannya", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ teks: "pkt a", jumlah: 25, bukti: "25 box pkt a" })],
      bayar: { status: "dp", nominal: 500000, bukti: "DP 500rb", kumulatif: true },
    }) };
    const revisi = { ...draf };
    await expect(putuskanDraf({ ...setujui, aksi: "tolak" })).resolves.toMatchObject({ status: "ditolak" });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();

    draf = revisi;
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: "10:00:00", total: 700000, status: "aktif" }));
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 })]);
    // Pembayaran ini sudah tercatat saat keputusan diproses.
    kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 500000 })]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", orderId: "pesanan-1" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.pesanan.update).toHaveBeenCalledExactlyOnceWith({ total: 875000, updatedAt: expect.any(Date) },
      { where: { id: "pesanan-1" }, transaction, silent: true });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 25, hargaSatuan: 35000 },
    ], { transaction });
    expect(kueri.pembayaran.create).not.toHaveBeenCalled();
  });

  it("U8 dan U9 Setujui harga nota dan DP walau ada peringatan foto", async () => {
    draf.data = ekstraksi({
      pelanggan: data.pelanggan, item: [item({ menu: "Paket A", jumlah: 10, harga_satuan: 40000, bukti: "Paket A 10 box harga 40rb", bukti_harga: "harga 40rb" })],
      kirim: kirim({ tanggal: "2026-12-06" }), bayar: { status: "dp", nominal: 300000, bukti: "DP 300rb" },
    });
    draf.pemeriksaan = [
      { kolom: "media", lulus: false, pesan: "Tanggal, jumlah, dan nominal dari foto, cek ulang." },
      { kolom: "harga.0", lulus: false, pesan: "Paket A: harga beda dari daftar menu (Rp35.000)." },
    ];
    await expect(putuskanDraf({ ...setujui, pesanId: "contoh-foto" })).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pesanan.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ total: 400000 }), { transaction });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 10, hargaSatuan: 40000 },
    ], { transaction });
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 300000 }), { transaction });
    expect(MENU[0].harga).toBe(35000);
  });

  it("menahan angka tertinggal di kedua kanal sampai peringatan terbaru ditegaskan di web", async () => {
    const pesan = "Belum dipakai dari pesan: 150 box, Rp17.000. Periksa sebelum setuju.";
    await expect(putuskanDraf({ ...setujui, angkaDiperiksa: pesan })).resolves.toMatchObject({ status: "belum_lengkap" });
    draf.pemeriksaan = [{ kolom: KOLOM_ANGKA_BELUM_DIPAKAI, lulus: false, pesan }];
    for (const opsi of [{}, { angkaDiperiksa: "peringatan dari kartu lama" }, { pesanId: "balasan-wa", angkaDiperiksa: pesan }]) {
      await expect(putuskanDraf({ ...setujui, ...opsi })).resolves.toEqual({ status: "belum_lengkap", pesan });
    }
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.pembayaran.create).not.toHaveBeenCalled();
    await expect(putuskanDraf({ ...setujui, angkaDiperiksa: pesan })).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pesanan.create).toHaveBeenCalledOnce();
  });

  it("mengunci draf dan membuat satu pesanan untuk dua permintaan", async () => {
    await expect(Promise.all([putuskanDraf(setujui), putuskanDraf(setujui)])).resolves.toEqual([
      { status: "disetujui", orderId: "pesanan-1", balas: true },
      { status: "disetujui", orderId: "pesanan-1", balas: false },
    ]);
    expect(kueri.draf.findOne).toHaveBeenCalledWith({
      where: { id: "draf-1" }, transaction, lock: transaction.LOCK.UPDATE,
    });
    expect(kueri.pesanan.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      customerId: "pelanggan-lama", total: 300000, sumber: "chat",
    }), { transaction });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith(
      [{ orderId: "pesanan-1", menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000 }],
      { transaction },
    );
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 50000 }), { transaction });
    expect(kueri.riwayatPesanan.create).toHaveBeenCalledTimes(1);

    for (const tabel of Object.values(kueri)) {
      for (const metode of Object.values(tabel)) {
        expect(metode.mock.calls.every((args) => args.at(-1)?.transaction === transaction)).toBe(true);
      }
    }
  });

  it("tidak menulis bila tanggal atau item belum lengkap", async () => {
    draf.data = ekstraksi();
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "belum_lengkap" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();
  });

  it("B7 menu sama dua kali digabung satu baris saat pesanan dibuat", async () => {
    draf.data = { ...data, bayar: { status: "belum_bayar", nominal: null, bukti: null }, item: [
      item({ menu: "Paket A", jumlah: 10 }), item({ menu: null, teks: "pkt a", jumlah: 5 }),
    ] };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 15, hargaSatuan: 35000 },
    ], { transaction });
  });

  it("B7 revisi pada pesanan lama berbaris ganda menyimpan satu baris per menu", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ menu: "Paket A", jumlah: null, selisih: 5 })],
    }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000 }));
    kueri.itemPesanan.findAll.mockResolvedValue([10, 5].map((jumlah) =>
      model({ menuItemId: "m1", namaMenu: "Paket A", jumlah, hargaSatuan: 35000 })));
    kueri.pembayaran.findAll.mockResolvedValue([]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 },
    ], { transaction });
  });

  it("nama kosong: web menyimpan Tanpa nama, WhatsApp tetap bertanya", async () => {
    draf.data = { ...data, pelanggan: { nama: null, bukti: null } };
    draf.pemeriksaan = [{ kolom: "pelanggan.nama", lulus: false, pesan: "Nama belum disebut." }];
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-1" }))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Atas nama siapa?" });
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pesanan.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ namaTampil: "Tanpa nama", customerId: null }), { transaction });
  });

  it("jadi 20 tanpa nama menu diterima pada dua baris menu sama seharga sama", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ jumlah: 20 })] }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000 }));
    kueri.itemPesanan.findAll.mockResolvedValue([10, 5].map((jumlah) =>
      model({ menuItemId: "m1", namaMenu: "Paket A", jumlah, hargaSatuan: 35000 })));
    kueri.pembayaran.findAll.mockResolvedValue([]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 },
    ], { transaction });
  });

  it("sesudah menu berganti nama, revisi mengenai baris ber-ID sama dan bentrok harga tetap terlihat", async () => {
    const menu = [{ ...MENU[0], nama: "Paket Ayam", alias: [] }, MENU[1]];
    const lama = [{ menuItemId: "m1", namaMenu: "Paket A", jumlah: 10, hargaSatuan: 35000 }];
    kueri.menu.findAll.mockResolvedValue(menu.map(model));
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 350000 }));
    kueri.itemPesanan.findAll.mockResolvedValue(lama.map(model));
    kueri.pembayaran.findAll.mockResolvedValue([]);
    const sasaran = { id: "pesanan-1", namaTampil: "Bu Uji", tanggalKirim: "2026-12-06", jamKirim: null, total: 350000, item: lama };

    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah", item: [
      item({ menu: "Paket Ayam", jumlah: 12, harga_satuan: 40000, bukti_harga: "harga 40rb" }),
      item({ teks: "paket a", jumlah: 12, harga_satuan: 45000, bukti_harga: "harga 45rb" }),
    ] }) };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "belum_lengkap",
      pesan: expect.stringContaining("dua harga") });
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();

    draf.data = ekstraksi({ intent: "ubah", item: [item({ menu: "Paket Ayam", jumlah: 20 })] });
    expect(ringkasPerubahanDraf(draf.data, sasaran as never, menu).total).toBe(700000);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 },
    ], { transaction });
  });

  it.each([
    { kasus: "satu baris ber-ID", id: ["m1", null], nama: "Paket A" },
    { kasus: "tanpa ID sama sekali di salah satu, menu sudah ganti nama", id: [null, "m1"], nama: "Paket Ayam" },
  ])("10+5 'jadi 20' tersimpan 20: $kasus", async ({ id, nama }) => {
    const menu = [{ ...MENU[0], nama, alias: [] }, MENU[1]];
    const lama = [10, 5].map((jumlah, i) => ({ menuItemId: id[i], namaMenu: "Paket A", jumlah, hargaSatuan: 35000 }));
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ menu: nama, jumlah: 20 })] }) };
    kueri.menu.findAll.mockResolvedValue(menu.map(model));
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000 }));
    kueri.itemPesanan.findAll.mockResolvedValue(lama.map(model));
    kueri.pembayaran.findAll.mockResolvedValue([]);
    const sasaran = { id: "pesanan-1", namaTampil: "Bu Uji", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000, item: lama };
    expect(ringkasPerubahanDraf(draf.data, sasaran as never, menu).total).toBe(700000);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 },
    ], { transaction });
  });

  it("pratinjau dan simpan sama pada pesanan lama berbaris ganda", async () => {
    const lama = [10, 5].map((jumlah) => ({ menuItemId: "m1", namaMenu: "Paket A", jumlah, hargaSatuan: 35000 }));
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ menu: "Paket A", selisih: 5 })] }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000 }));
    kueri.itemPesanan.findAll.mockResolvedValue(lama.map(model));
    kueri.pembayaran.findAll.mockResolvedValue([]);
    const sasaran = { id: "pesanan-1", namaTampil: "Bu Uji", tanggalKirim: "2026-12-06", jamKirim: null, total: 525000, item: lama };
    const pratinjau = ringkasPerubahanDraf(draf.data, sasaran as never, MENU);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(pratinjau.total).toBe(700000);
    expect(kueri.pesanan.update).toHaveBeenCalledWith(expect.objectContaining({ total: pratinjau.total }), expect.anything());
    expect(pratinjau.baris).toContainEqual({ label: "Paket A", lama: "15", baru: "20" });
  });

  it("dua harga berbeda untuk menu sama dalam satu revisi ditandai dan ditahan", async () => {
    const lama = [{ menuItemId: "m1", namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }];
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah", item: [
      item({ menu: "Paket A", jumlah: 10, harga_satuan: 40000, bukti_harga: "harga 40rb" }),
      item({ teks: "pkt a", jumlah: 12, harga_satuan: 45000, bukti_harga: "harga 45rb" }),
    ] }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: null, total: 700000 }));
    kueri.itemPesanan.findAll.mockResolvedValue(lama.map(model));
    const pesan = "Paket A tertulis dengan dua harga. Samakan dulu sebelum menyetujui.";
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan });
    expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
    const sasaran = { id: "pesanan-1", namaTampil: "Bu Uji", tanggalKirim: "2026-12-06", jamKirim: null, total: 700000, item: lama };
    expect(ringkasPerubahanDraf(draf.data, sasaran as never, MENU).catatanBayar).toContain(pesan);
  });

  it("B5 Setujui web dan WhatsApp sama-sama menahan nama yang gagal diperiksa", async () => {
    draf.pemeriksaan = [{ kolom: "pelanggan.nama", lulus: false, pesan: "Isian ini tidak tampak seperti nama." }];
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-1" }))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Atas nama siapa?" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kueri.pesanMasuk.update).not.toHaveBeenCalled();
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "belum_lengkap", pesan: "Atas nama siapa?" });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
  });

  it("Setujui lewat WhatsApp menahan alamat yang gagal batas, tidak untuk menu di luar daftar", async () => {
    draf.pemeriksaan = [
      { kolom: "kirim.alamat", lulus: false, pesan: "Isian ini tidak tampak seperti alamat." },
      { kolom: "item.0.menu", lulus: false, pesan: "Menu tidak ada di daftar." },
    ];
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-1" }))
      .resolves.toEqual({ status: "belum_lengkap", pesan: "Diantar ke alamat mana?" });
    draf.pemeriksaan = [{ kolom: "item.0.menu", lulus: false, pesan: "Menu tidak ada di daftar." }];
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-1" })).resolves.toMatchObject({ status: "disetujui" });
  });

  it("memeriksa kembali pesanan sasaran saat dikunci", async () => {
    draf = { jenis: "batal", status: "menunggu", orderId: "pesanan-lain", data: ekstraksi({ intent: "batal" }) };
    kueri.pesanan.findOne.mockResolvedValue(null);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "belum_lengkap" });
    expect(kueri.pesanan.findOne).toHaveBeenCalledWith(expect.objectContaining({
      transaction, lock: transaction.LOCK.UPDATE,
    }));
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
  });

  it("B6 kartu batal lama ditahan bila pesanan sudah berubah; batal ikut menolak draf lain", async () => {
    draf = { jenis: "batal", status: "menunggu", orderId: "pesanan-1", createdAt: SEKARANG,
      data: ekstraksi({ intent: "batal" }) };
    const pesanan = { id: "pesanan-1", tanggalKirim: "2026-12-08", status: "aktif", total: 300000,
      updatedAt: new Date(SEKARANG.getTime() + 1000) };
    kueri.pesanan.findOne.mockImplementation(() => model(pesanan));
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "belum_lengkap" });
    expect(kueri.pesanan.update).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();

    pesanan.updatedAt = new Date(SEKARANG.getTime() - 1000);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.draf.update).toHaveBeenCalledWith(
      { status: "ditolak", ditolakPada: SEKARANG, alasanTolak: "Pesanan sudah dibatalkan" },
      { where: expect.objectContaining({ orderId: "pesanan-1", status: "menunggu" }), transaction },
    );
  });

  it("menyimpan saran jam bila pesan hanya menyebut bagian hari", async () => {
    draf.data = { ...data, kirim: kirim({ tanggal: "2026-12-08", bagian_hari: "sore", bukti: "8 Des sore" }) };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pesanan.create).toHaveBeenCalledWith(expect.objectContaining({ jamKirim: "15:00" }), { transaction });
  });

  it("lunas mencatat bayar penuh sebesar total dan mengabaikan nominal lama", async () => {
    draf.data = { ...data, bayar: { status: "lunas", nominal: 50000, bukti: "lunas" } };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 300000 }), { transaction });
  });

  it("lunas pada draf ubah melunasi sisa dari total baru", async () => {
    draf = {
      jenis: "ubah", status: "menunggu", orderId: "pesanan-1",
      data: ekstraksi({
        intent: "ubah", item: [item({ menu: "Snack Box", jumlah: 30, bukti: "30" })],
        bayar: { status: "lunas", nominal: null, bukti: "lunas" },
      }),
    };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-08", jamKirim: null, total: 300000, status: "aktif" }));
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000 })]);
    kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: 100000 })]);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pembayaran.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jumlah: 260000 }), { transaction });
  });

  describe("draf ubah yang tidak boleh disimpan", () => {
    const siapkan = (itemUbah: EkstraksiV1["item"], dibayar: number) => {
      draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah", item: itemUbah }) };
      kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-08", jamKirim: null, total: 300000, status: "aktif" }));
      kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: "m2", namaMenu: "Snack Box", jumlah: 25, hargaSatuan: 12000 })]);
      kueri.pembayaran.findAll.mockResolvedValue([model({ jumlah: dibayar })]);
    };

    it("menolak item kosong dengan pesan jelas", async () => {
      siapkan([item({ menu: "Snack Box", jumlah: 0, bukti: "nol" })], 0);
      await expect(putuskanDraf(setujui)).resolves.toEqual({
        status: "belum_lengkap", pesan: expect.stringContaining("menghapus semua menu"),
      });
      expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
      expect(kueri.draf.update).not.toHaveBeenCalled();
    });

    it("menolak total baru di bawah uang yang sudah dibayar", async () => {
      siapkan([item({ menu: "Snack Box", jumlah: 5, bukti: "5" })], 100000);
      await expect(putuskanDraf(setujui)).resolves.toEqual({
        status: "belum_lengkap",
        pesan: "Total baru Rp60.000 lebih kecil dari yang sudah dibayar Rp100.000. Pesanan tidak diubah.",
      });
      expect(kueri.pesanan.update).not.toHaveBeenCalled();
      expect(kueri.itemPesanan.destroy).not.toHaveBeenCalled();
    });
  });

  it("menolak secara idempoten tanpa membuat pesanan", async () => {
    const tolak = { ...setujui, aksi: "tolak" as const, alasan: "Uji" };
    await expect(putuskanDraf(tolak)).resolves.toEqual({ status: "ditolak", balas: true });
    await expect(putuskanDraf(tolak)).resolves.toEqual({ status: "ditolak", balas: false });
    expect(kueri.draf.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      status: "ditolak", alasanTolak: "Uji", ditolakPada: SEKARANG,
    }), { where: { id: "draf-1" }, transaction });
    expect(kueri.pesanan.create).not.toHaveBeenCalled();
  });

  it("menyimpan menu di luar daftar dengan ID menu kosong, nama dari pesan, dan harga sah", async () => {
    draf.data = { ...data, bayar: { status: "belum_bayar", nominal: null, bukti: "belum bayar" }, item: [
      item({ menu: null, teks: "nasi liwet", jumlah: 20, harga_satuan: 30000, bukti_harga: "harga 30rb", bukti: "nasi liwet 20 box" }),
      item({ menu: "Snack Box", jumlah: 5, bukti: "5 Snack Box" }),
    ] };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", orderId: "pesanan-1" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledWith(expect.arrayContaining([
      { menuItemId: null, namaMenu: "Nasi Liwet", jumlah: 20, hargaSatuan: 30000, orderId: "pesanan-1" },
    ]), { transaction });
    const total = kueri.pesanan.create.mock.calls[0][0].total;
    expect(total).toBe(20 * 30000 + 5 * MENU.find(({ nama }) => nama === "Snack Box")!.harga);
  });

  it("butir 6: pesanan aktif berisi menu lain bisa diubah lewat WhatsApp ('nasi liwet jadi 25')", async () => {
    draf = { jenis: "ubah", status: "menunggu", orderId: "pesanan-1", data: ekstraksi({ intent: "ubah",
      item: [item({ teks: "nasi liwet", jumlah: 25, bukti: "nasi liwet jadi 25" })] }) };
    kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", jamKirim: "10:00:00", total: 600000, status: "aktif" }));
    kueri.itemPesanan.findAll.mockResolvedValue([model({ menuItemId: null, namaMenu: "Nasi Liwet", jumlah: 20, hargaSatuan: 30000 })]);
    kueri.pembayaran.findAll.mockResolvedValue([]);
    await expect(putuskanDraf({ ...setujui, pesanId: "pesan-wa" })).resolves.toMatchObject({ status: "disetujui", orderId: "pesanan-1" });
    expect(kueri.itemPesanan.bulkCreate).toHaveBeenCalledExactlyOnceWith([
      { orderId: "pesanan-1", menuItemId: null, namaMenu: "Nasi Liwet", jumlah: 25, hargaSatuan: 30000 },
    ], { transaction });
  });

  it("pilihan pelanggan baru membuat pelanggan baru walau namanya sama dengan pelanggan lama", async () => {
    kueri.pelanggan.create.mockResolvedValue(model({ id: "pelanggan-baru" }));
    draf.data = { ...data, pelanggan: { nama: "Bu Uji", bukti: "Bu Uji", pilihan: "baru" },
      kirim: kirim({ tanggal: "2026-12-08", cara: "diantar", alamat: "Jl. Kaliurang 5", bukti: "8 Des" }) };
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(kueri.pelanggan.create).toHaveBeenCalledWith({ nama: "Bu Uji", telepon: null, alamat: "Jl. Kaliurang 5" }, { transaction });
    expect(kueri.pesanan.create).toHaveBeenCalledWith(expect.objectContaining({ customerId: "pelanggan-baru" }), { transaction });

    vi.mocked(kueri.pelanggan.create).mockClear();
    draf = { jenis: "pesanan_baru", status: "menunggu", orderId: null,
      data: { ...data, pelanggan: { nama: "Bu Uji", bukti: "Bu Uji", pilihan: "sama" } } };
    await putuskanDraf(setujui);
    expect(kueri.pelanggan.create).not.toHaveBeenCalled();
    expect(kueri.pesanan.create).toHaveBeenLastCalledWith(expect.objectContaining({ customerId: "pelanggan-lama" }), { transaction });
  });
});
