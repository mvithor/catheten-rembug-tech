import type { QueryInterface } from "sequelize";
import { describe, expect, it, vi } from "vitest";
import { down, up } from "./migrations/20261205180000-nomor-wa-tambahan";

function dbUji() {
  const transaction = {};
  const query = vi.fn();
  const db = {
    sequelize: { query, transaction: (jalan: (t: object) => unknown) => jalan(transaction) },
    createTable: vi.fn(), addConstraint: vi.fn(), addIndex: vi.fn(), addColumn: vi.fn(),
    removeIndex: vi.fn(), removeColumn: vi.fn(), dropTable: vi.fn(),
  };
  return { db, query, transaction, qi: db as unknown as QueryInterface };
}

describe("migrasi nomor WA tambahan", () => {
  it("membuat account_numbers ber-RLS, mengisi dari accounts, dan menambah kolom nomor", async () => {
    const { db, query, transaction, qi } = dbUji();
    await up(qi);

    const [namaTabel, kolom, opsi] = db.createTable.mock.calls[0];
    expect(namaTabel).toEqual({ tableName: "account_numbers", schema: "public" });
    expect(opsi).toEqual({ transaction });
    expect(Object.keys(kolom).sort()).toEqual(["account_id", "created_at", "id", "label", "nomor_wa", "updated_at"]);
    expect(kolom.id).toMatchObject({ primaryKey: true, allowNull: false });
    expect(kolom.account_id).toMatchObject({ allowNull: false });
    expect(kolom.nomor_wa).toMatchObject({ allowNull: false, unique: true });
    expect(kolom.label).toMatchObject({ allowNull: true });

    const sql = query.mock.calls.map(([perintah]) => String(perintah));
    expect(sql).toContain('ALTER TABLE "public"."account_numbers" ENABLE ROW LEVEL SECURITY');
    expect(sql.find((s) => s.includes("INSERT INTO"))).toMatch(
      /INSERT INTO "public"\."account_numbers" \("account_id", "nomor_wa", "label"\)\s+SELECT "id", "nomor_wa", 'Pemilik' FROM "public"\."accounts"\s+ON CONFLICT \("nomor_wa"\) DO NOTHING/,
    );
    expect(db.addConstraint).toHaveBeenCalledWith(
      { tableName: "account_numbers", schema: "public" },
      expect.objectContaining({ type: "foreign key", fields: ["account_id"], onDelete: "CASCADE" }),
    );
    expect(db.addColumn.mock.calls.map(([t, k, d]) => [t.tableName, k, d.allowNull])).toEqual([
      ["drafts", "nomor_wa", true],
      ["inbox_messages", "nomor_pengirim", true],
    ]);
    // accounts.nomor_wa tetap ada sebagai nomor utama.
    expect(db.removeColumn).not.toHaveBeenCalled();
  });

  it("down membalik perubahan tanpa menyentuh accounts", async () => {
    const { db, qi } = dbUji();
    await down(qi);
    expect(db.removeColumn.mock.calls.map(([t, k]) => [t.tableName, k])).toEqual([
      ["drafts", "nomor_wa"], ["inbox_messages", "nomor_pengirim"],
    ]);
    expect(db.dropTable).toHaveBeenCalledWith({ tableName: "account_numbers", schema: "public" }, expect.any(Object));
  });
});
