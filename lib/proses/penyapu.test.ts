import { afterEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { sapuPesanMasuk } from "./penyapu";

const { ambilKlaim, simpanHasil, denganKunci } = vi.hoisted(() => ({
  ambilKlaim: vi.fn(),
  simpanHasil: vi.fn(),
  denganKunci: vi.fn(),
}));

vi.mock("@/lib/layanan/pesan-masuk", () => ({
  klaimPesanMasuk: ambilKlaim,
  simpanHasilSapuan: simpanHasil,
  denganKunciPenyapu: denganKunci,
}));

const sekarang = new Date("2026-12-05T04:00:00Z");
const pesan = (id: string, isi: string): PesanDiklaim => ({
  id, isi, tipe: "teks", eventId: `event-${id}`, waMessageId: `wamid.${id}`,
  mediaUrl: null, diterimaPada: sekarang, percobaan: 1,
});
const kelompok = (accountId: string, ...daftar: PesanDiklaim[]): KelompokPesan => ({
  accountId, drafAktif: null, nomorWa: "628000000000", pesan: daftar,
});

describe("sapuPesanMasuk", () => {
  afterEach(() => {
    vi.resetAllMocks();
  });

  it("tidak mengklaim bila sapuan lain memiliki kunci", async () => {
    await sapuPesanMasuk({});
    expect(denganKunci).toHaveBeenCalledTimes(1);
    expect(ambilKlaim).not.toHaveBeenCalled();
    expect(simpanHasil).not.toHaveBeenCalled();
  });

  it("mengelompokkan pesan per akun dan menyimpan semua hasil dalam satu panggilan", async () => {
    denganKunci.mockImplementation((jalan) => jalan());
    ambilKlaim.mockResolvedValue([
      kelompok("akun-a", pesan("1", "pesanan"), pesan("2", "hari ini"), pesan("3", "alamat")),
      kelompok("akun-b", pesan("4", "pesanan"), pesan("5", "rekap")),
    ]);
    const drafBaru = vi.fn().mockResolvedValue(undefined);
    const hariIni = vi.fn().mockRejectedValue(new Error("isi-pesan-privat"));

    await sapuPesanMasuk({ draf_baru: drafBaru, hari_ini: hariIni });

    expect(drafBaru.mock.calls.map(([konteks]) => [konteks.accountId, konteks.pesan.map(({ id }: PesanDiklaim) => id)]))
      .toEqual([["akun-a", ["1", "3"]], ["akun-b", ["4"]]]);
    expect(hariIni).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ accountId: "akun-a", pesan: [pesan("2", "hari ini")] }),
      { jenis: "hari_ini" },
    );
    expect(simpanHasil).toHaveBeenCalledExactlyOnceWith([
      { accountId: "akun-a", id: "1", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-a", id: "3", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-a", id: "2", percobaan: 1, hasil: "galat" },
      { accountId: "akun-b", id: "4", percobaan: 1, hasil: "selesai" },
      { accountId: "akun-b", id: "5", percobaan: 1, hasil: "tunda" },
    ]);
    expect(ambilKlaim).toHaveBeenCalledTimes(1);
  });
});
