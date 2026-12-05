import { beforeEach, describe, expect, it, vi } from "vitest";
import { klaimPesanMasuk, denganKunciPenyapu, simpanHasilSapuan } from "./pesan-masuk";

const { kueri, transaksi } = vi.hoisted(() => ({ kueri: vi.fn(), transaksi: vi.fn() }));
vi.mock("@/lib/db", () => ({
  getDb: () => ({ sequelize: { query: kueri, transaction: transaksi } }),
  kueriAkun: vi.fn(),
}));

describe("akses antrean penyapu", () => {
  const waktu = new Date("2026-12-05T04:00:00Z");
  beforeEach(() => vi.resetAllMocks());

  it("mengambil kunci lintas proses sebelum mengizinkan pengambilan ulang pesan", async () => {
    const transaction = {};
    transaksi.mockImplementation((jalan) => jalan(transaction));
    kueri.mockResolvedValueOnce([{ didapat: false }]).mockResolvedValueOnce([{ didapat: true }]);
    const jalankan = vi.fn();

    await denganKunciPenyapu(jalankan);
    expect(jalankan).not.toHaveBeenCalled();
    await denganKunciPenyapu(jalankan);
    expect(kueri).toHaveBeenCalledWith(expect.stringContaining("pg_try_advisory_xact_lock"),
      expect.objectContaining({ transaction }));
    expect(jalankan).toHaveBeenCalledTimes(1);
  });

  it("mengklaim banyak pesan beserta konteks akun dan draf dalam satu kueri", async () => {
    const isi = { tipe: "teks", isi: "pesanan", mediaUrl: null, waMessageId: null, diterimaPada: waktu };
    kueri.mockResolvedValue([
      { ...isi, id: "p1", eventId: "e1", accountId: "a", nomorWa: "628000000000", percobaan: 1,
        draftId: "draf-a", drafDibuatPada: waktu, pertanyaan: ["Jam berapa?"] },
      { ...isi, id: "p2", eventId: "e2", accountId: "a", nomorWa: "628000000000", percobaan: 3,
        draftId: "draf-a", drafDibuatPada: waktu, pertanyaan: ["Jam berapa?"] },
      { ...isi, id: "p3", eventId: "e3", accountId: "b", nomorWa: "628000000001", percobaan: 2,
        draftId: null, drafDibuatPada: null, pertanyaan: null },
    ]);

    expect(await klaimPesanMasuk()).toMatchObject([
      { accountId: "a", drafAktif: { id: "draf-a", pertanyaan: ["Jam berapa?"], dibuatPada: waktu },
        pesan: [{ id: "p1", percobaan: 1 }, { id: "p2", percobaan: 3 }] },
      { accountId: "b", drafAktif: null, pesan: [{ id: "p3", percobaan: 2 }] },
    ]);
    expect(kueri).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("status IN ('baru', 'diproses')"),
      expect.objectContaining({ bind: { maks: 3 } }),
    );
  });

  it("menyimpan hasil banyak akun dalam satu kueri dengan kunci akun dan percobaan", async () => {
    const hasil = [
      { accountId: "a", id: "p1", percobaan: 3, hasil: "galat" },
      { accountId: "b", id: "p2", percobaan: 1, hasil: "selesai" },
    ] as const;
    await simpanHasilSapuan([...hasil]);
    expect(kueri).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('pesan.account_id = catatan."accountId"'),
      { bind: { hasil: JSON.stringify(hasil), maks: 3 } },
    );
  });
});
