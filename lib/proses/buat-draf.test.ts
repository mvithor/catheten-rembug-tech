import { beforeEach, describe, expect, it, vi } from "vitest";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "@/lib/periksa/contoh";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { buatDrafDariWhatsApp } from "./buat-draf";

const { kueri, ekstrak, transaksi, transaction, kirimKartu, kirimTeks } = vi.hoisted(() => ({
  kueri: {
    menu: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn() },
    draf: { create: vi.fn(), update: vi.fn(), findOne: vi.fn() },
    pesanMasuk: { update: vi.fn() },
    panggilanAi: { create: vi.fn() },
  },
  ekstrak: vi.fn(), transaksi: vi.fn(), transaction: {},
  kirimKartu: vi.fn(), kirimTeks: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun: () => kueri }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienKirimdev: () => ({ kirimKartu, kirimTeks }),
  konfigurasiDariLingkungan: () => ({}),
}));

const milikUji: KelompokPesan = {
  accountId: "akun-a",
  nomorWa: "628000000000",
  drafAktif: null,
  pesan: ["Untuk Bu Uji, 25 Snack Box.", "Kirim 8 Des, DP Rp50.000."].map((isi, i) => ({
    id: `p${i}`, eventId: `event${i}`, waMessageId: `wamid${i}`, tipe: "teks", isi,
    mediaUrl: null, diterimaPada: SEKARANG, percobaan: 1,
  })),
};
const catatan = { model: "model-uji", latensiMs: 12, tokenMasuk: 10, tokenKeluar: 20, percobaan: 1 };
const data = ekstraksi({
  pelanggan: { nama: "Bu Uji", bukti: "Bu Uji" },
  item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 Snack Box" })],
  kirim: kirim({ tanggal: "2026-12-08", bukti: "8 Des" }),
  bayar: { status: "dp", nominal: 50000, bukti: "DP Rp50.000" },
});
const model = <T extends object>(data: T) => ({ get: () => data, getDataValue: (kolom: keyof T) => data[kolom] });

beforeEach(() => {
  vi.resetAllMocks();
  transaksi.mockImplementation((lakukan) => lakukan(transaction));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  kueri.pesanan.findAll.mockResolvedValue([]);
  ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data, galat: null });
  kueri.draf.create.mockResolvedValue(model({ id: "draf-1" }));
  kirimKartu.mockResolvedValue({ ok: true, wamid: "wamid.kartu" });
  kirimTeks.mockResolvedValue({ ok: true });
});

describe("buat draf WhatsApp", () => {
  it("memeriksa bukti dari semua pesan, menautkan pesan, dan menyimpan ID kartu", async () => {
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(ekstrak).toHaveBeenCalledExactlyOnceWith(
      { teks: milikUji.pesan.map(({ isi }) => isi).join("\n") },
      expect.objectContaining({ menu: MENU, sekarang: SEKARANG }),
    );
    expect(kueri.draf.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      orderId: null,
      jenis: "pesanan_baru",
      pemeriksaan: expect.not.arrayContaining([expect.objectContaining({ pesan: "Isian ini tidak ditemukan di pesan." })]),
    }), { transaction });
    expect(kueri.pesanMasuk.update).toHaveBeenCalledTimes(1);
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      draftId: "draf-1", berhasil: true, tokenMasuk: 10,
    }), { transaction });
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa,
      expect.stringContaining("Snack Box x 25"), "draf-1", expect.any(String));
    expect(kueri.draf.update).toHaveBeenCalledExactlyOnceWith({ kartuWaId: "wamid.kartu" }, expect.any(Object));
  });

  it("mengisi pesanan sasaran tunggal dari nama lain pelanggan", async () => {
    kueri.pesanan.findAll.mockResolvedValue([
      model({ ...pesanan("sasaran", "Nama Pelanggan", "2026-12-08"), pelanggan: { nama: "Nama Pelanggan", namaLain: ["Bu Uji"] } }),
    ]);
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: { ...data, intent: "batal" } });
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kueri.draf.create).toHaveBeenCalledWith(expect.objectContaining({ orderId: "sasaran" }), { transaction });
    expect(kueri.pesanan.findAll).toHaveBeenCalledTimes(1);
  });

  it("membalas bukan pesanan tanpa membuat draf", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ intent: "bukan_pesanan" }) });
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledWith(milikUji.nomorWa, "Ini sepertinya bukan pesanan, jadi tidak saya catat.", expect.any(String));
  });

  it("membalas gagal setelah batas percobaan dan meneruskan status gagal ke penyapu", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: false, galat: "api_gagal", data: null });
    await expect(buatDrafDariWhatsApp(milikUji, SEKARANG)).rejects.toThrow();
    expect(kirimTeks).not.toHaveBeenCalled();
    await expect(buatDrafDariWhatsApp({
      ...milikUji, pesan: milikUji.pesan.map((pesan) => ({ ...pesan, percobaan: 3 })),
    }, SEKARANG)).rejects.toThrow();
    expect(kirimTeks).toHaveBeenCalledWith(milikUji.nomorWa, "Maaf, pesan belum berhasil dibaca. Coba kirim ulang.", expect.any(String));
    expect(kueri.draf.create).not.toHaveBeenCalled();
  });

  it("mengulang pengiriman kartu dari draf tertaut tanpa ekstraksi atau draf baru", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", data, jenis: "pesanan_baru", status: "menunggu", pemeriksaan: [], kartuWaId: null,
    }));
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: milikUji.pesan.map((pesan) => ({ ...pesan, draftId: "draf-1" })),
    }, SEKARANG);
    expect(ekstrak).not.toHaveBeenCalled();
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimKartu).toHaveBeenCalledTimes(1);
  });
});
