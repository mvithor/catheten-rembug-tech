import type { QueryInterface } from "sequelize";
import { expect, it, vi } from "vitest";
import { down, up } from "./migrations/20261206000000-kapasitas-harian";

function dbUji() {
  const transaction = {};
  const db = {
    sequelize: { transaction: vi.fn((jalan: (t: object) => unknown) => jalan(transaction)) },
    addColumn: vi.fn(), addConstraint: vi.fn(), removeConstraint: vi.fn(), removeColumn: vi.fn(),
  };
  return { db, transaction, qi: db as unknown as QueryInterface };
}

const tabel = { tableName: "accounts", schema: "public" };

it("menambah kolom kapasitas boleh kosong dengan batas 1 sampai 10000", async () => {
  const { db, transaction, qi } = dbUji();
  await up(qi);
  expect(db.sequelize.transaction).toHaveBeenCalledTimes(1);
  const [namaTabel, namaKolom, definisi, opsi] = db.addColumn.mock.calls[0];
  expect([namaTabel, namaKolom, opsi]).toEqual([tabel, "kapasitas_box_harian", { transaction }]);
  expect(definisi).toMatchObject({ allowNull: true });
  expect(String(definisi.type)).toBe("INTEGER");
  const [tabelCek, aturan] = db.addConstraint.mock.calls[0];
  expect(tabelCek).toEqual(tabel);
  expect(aturan).toMatchObject({ type: "check", fields: ["kapasitas_box_harian"], transaction });
  expect(aturan.where.val).toBe("kapasitas_box_harian IS NULL OR kapasitas_box_harian BETWEEN 1 AND 10000");
});

it("down membuang batasan lalu kolomnya", async () => {
  const { db, transaction, qi } = dbUji();
  await down(qi);
  expect(db.removeConstraint).toHaveBeenCalledWith(tabel, "accounts_kapasitas_box_harian_cek", { transaction });
  expect(db.removeColumn).toHaveBeenCalledWith(tabel, "kapasitas_box_harian", { transaction });
  expect(db.removeConstraint.mock.invocationCallOrder[0]).toBeLessThan(db.removeColumn.mock.invocationCallOrder[0]);
});
