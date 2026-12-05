import { describe, expect, it, vi } from "vitest";
import type { Sequelize } from "sequelize";
import type { ModelDb } from "@/db/models";
import { GalatNomor, samarkanNomor, tambahNomorAkunDemo } from "./nomor-akun";

const { cariAkun, nomor } = vi.hoisted(() => ({
  cariAkun: vi.fn(),
  nomor: { findOne: vi.fn(), update: vi.fn(), create: vi.fn() },
}));
vi.mock("@/lib/db/akun", async (asli) => ({
  ...await asli<typeof import("@/lib/db/akun")>(),
  cariAkunDenganNomor: cariAkun,
  kueriAkun: () => ({ nomor }),
}));

const akunDemo = { getDataValue: () => "akun-demo" };
function dbUji() {
  const sequelize = {
    transaction: (jalan: (t: object) => unknown) => jalan({}),
    query: vi.fn(),
  } as unknown as Sequelize;
  const model = { Account: { findAll: vi.fn().mockResolvedValue([akunDemo]) } } as unknown as ModelDb;
  return { sequelize, model };
}

describe("tambah nomor akun demo", () => {
  it("menyamarkan nomor tanpa mencetak nomor lengkap", () => {
    expect(samarkanNomor("6280000000001")).toBe("6280xxxxxx001");
    expect(samarkanNomor("6280000000001")).not.toContain("0000000001");
  });

  it.each([
    ["nomor baru", null, null, "ditambahkan", 1],
    ["nomor tambahan yang sudah ada", akunDemo, { id: "n1" }, "sudah_terdaftar", 0],
    ["nomor utama tanpa baris account_numbers", akunDemo, null, "sudah_terdaftar", 1],
  ])("%s: idempoten", async (_kasus, pemilik, ada, hasil, dibuat) => {
    vi.resetAllMocks();
    cariAkun.mockResolvedValue(pemilik);
    nomor.findOne.mockResolvedValue(ada);
    const { sequelize, model } = dbUji();
    expect(await tambahNomorAkunDemo(sequelize, model, "628000000002", "HP Tim 1")).toBe(hasil);
    expect(nomor.create).toHaveBeenCalledTimes(dibuat);
    if (dibuat) expect(nomor.create).toHaveBeenCalledWith({ nomorWa: "628000000002", label: "HP Tim 1" }, expect.any(Object));
  });

  it("menolak nomor milik akun lain dan nomor yang tidak sah tanpa menulis", async () => {
    vi.resetAllMocks();
    cariAkun.mockResolvedValue({ getDataValue: () => "akun-lain" });
    const { sequelize, model } = dbUji();
    await expect(tambahNomorAkunDemo(sequelize, model, "628000000002", null)).rejects.toThrow("akun lain");
    await expect(tambahNomorAkunDemo(sequelize, model, "08123", null)).rejects.toBeInstanceOf(GalatNomor);
    expect(nomor.create).not.toHaveBeenCalled();
  });
});
