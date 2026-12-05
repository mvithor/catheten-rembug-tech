import { beforeEach, describe, expect, it, vi } from "vitest";
import { bacaTarif, hitungRekap, muatRekap } from "./rekap-biaya";

const { cariAkun, cariPanggilan, kueriAkun, tutup } = vi.hoisted(() => ({
  cariAkun: vi.fn(),
  cariPanggilan: vi.fn(),
  kueriAkun: vi.fn(),
  tutup: vi.fn(),
}));

vi.mock("../lib/db/akun", () => ({ kueriAkun }));
vi.mock("../lib/db/koneksi", () => ({
  getDb: () => ({ model: { Account: { findAll: cariAkun } }, sequelize: { close: tutup } }),
}));

const panggilan = {
  model: "model-a",
  tujuan: "ekstraksi",
  berhasil: true,
  latensiMs: 120,
  tokenMasuk: 40,
  tokenKeluar: 10,
} as const;

describe("hitungRekap", () => {
  it("mengelompokkan model dan tujuan serta merangkum panggilan berhasil dan gagal", () => {
    const rekap = hitungRekap([
      { ...panggilan, model: "model-b" },
      panggilan,
      { ...panggilan, berhasil: false, latensiMs: 81, tokenMasuk: null, tokenKeluar: null },
      { ...panggilan, latensiMs: 100, tokenMasuk: 20, tokenKeluar: null },
      { ...panggilan, tujuan: "uji", tokenMasuk: 0, tokenKeluar: 0 },
    ]);

    expect(rekap).toEqual([
      {
        model: "model-a", tujuan: "ekstraksi", jumlah: 3, berhasil: 2, gagal: 1,
        rata_rata_latensi_ms: 301 / 3, token_masuk: 60, token_keluar: 10, baris_tanpa_data_token: 2,
      },
      {
        model: "model-a", tujuan: "uji", jumlah: 1, berhasil: 1, gagal: 0,
        rata_rata_latensi_ms: 120, token_masuk: 0, token_keluar: 0, baris_tanpa_data_token: 0,
      },
      {
        model: "model-b", tujuan: "ekstraksi", jumlah: 1, berhasil: 1, gagal: 0,
        rata_rata_latensi_ms: 120, token_masuk: 40, token_keluar: 10, baris_tanpa_data_token: 0,
      },
    ]);
  });

  it("menghitung perkiraan USD dari token tercatat dan tarif per juta", () => {
    const rekap = hitungRekap([
      { ...panggilan, tokenMasuk: 500_000, tokenKeluar: null },
      { ...panggilan, tokenMasuk: null, tokenKeluar: 250_000 },
    ], { masuk: 2.5, keluar: 5 });

    expect(rekap[0]).toMatchObject({ perkiraan_biaya_usd: 2.5, baris_tanpa_data_token: 2 });
  });

  it("mengembalikan rekap kosong saat belum ada panggilan", () => {
    expect(hitungRekap([])).toEqual([]);
  });
});

describe("bacaTarif", () => {
  it("menerima tarif desimal dan nol dengan kedua bentuk argumen", () => {
    expect(bacaTarif(["--harga-masuk=1.25", "--harga-keluar", "0"]))
      .toEqual({ masuk: 1.25, keluar: 0 });
  });

  it("hanya memberikan tarif jika kedua argumen harga diisi", () => {
    expect(bacaTarif([])).toBeUndefined();
    expect(bacaTarif(["--harga-masuk=1"])).toBeUndefined();
    expect(bacaTarif(["--harga-keluar=1"])).toBeUndefined();
  });

  it.each(["", " ", "-1", "NaN", "Infinity", "1,25"])("menolak tarif %j", (nilai) => {
    expect(() => bacaTarif([`--harga-masuk=${nilai}`, "--harga-keluar=1"])).toThrow();
  });
});

describe("muatRekap", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    cariAkun.mockResolvedValue([{ getDataValue: () => "akun-a" }, { getDataValue: () => "akun-b" }]);
    kueriAkun.mockReturnValue({ panggilanAi: { findAll: cariPanggilan } });
  });

  it("membaca akun sekali dan mengambil enam kolom pemakaian dengan satu SELECT per akun", async () => {
    cariPanggilan
      .mockResolvedValueOnce([{ get: () => panggilan }, { get: () => panggilan }])
      .mockResolvedValueOnce([{ get: () => panggilan }]);

    expect(await muatRekap()).toEqual([expect.objectContaining({ jumlah: 3 })]);
    expect(cariAkun).toHaveBeenCalledExactlyOnceWith({ attributes: ["id"] });
    expect(kueriAkun.mock.calls.map(([id]) => id)).toEqual(["akun-a", "akun-b"]);
    expect(cariPanggilan).toHaveBeenCalledTimes(2);
    for (const [opsi] of cariPanggilan.mock.calls) {
      expect(opsi).toEqual({
        attributes: ["model", "tujuan", "berhasil", "latensiMs", "tokenMasuk", "tokenKeluar"],
      });
    }
    expect(tutup).toHaveBeenCalledOnce();
  });

  it("menutup koneksi ketika kueri gagal", async () => {
    cariPanggilan.mockRejectedValue(new Error("Simulasi kueri gagal"));

    await expect(muatRekap()).rejects.toThrow("Simulasi kueri gagal");
    expect(tutup).toHaveBeenCalledOnce();
  });
});
