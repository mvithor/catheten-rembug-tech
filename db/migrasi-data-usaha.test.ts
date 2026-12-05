import type { EnumDataType, QueryInterface } from "sequelize";
import { expect, it, vi } from "vitest";
import { kolomTabel } from "./models/kolom-k1";
import { down, up } from "./migrations/20261205221000-jenis-draf-data-usaha";

function dbUji() {
  const transaction = {};
  const query = vi.fn();
  const mulai = vi.fn((jalan: (t: object) => unknown) => jalan(transaction));
  const db = { sequelize: { query, transaction: mulai } } as unknown as QueryInterface;
  return { db, query, mulai, transaction };
}

it("menambah dua nilai enum tanpa mengubah definisi skema K1", async () => {
  const { db, query, mulai } = dbUji();
  const enumK1 = kolomTabel.drafts.jenis.type as EnumDataType<string>;
  expect(enumK1.options.values).toEqual(["pesanan_baru", "ubah", "batal", "info_bayar"]);
  await up(db);
  expect(mulai).not.toHaveBeenCalled();
  expect(query.mock.calls).toEqual([
    ['ALTER TYPE "public"."enum_drafts_jenis" ADD VALUE IF NOT EXISTS \'ubah_pelanggan\''],
    ['ALTER TYPE "public"."enum_drafts_jenis" ADD VALUE IF NOT EXISTS \'ubah_menu\''],
  ]);
});

it("menjalankan rollback skema konsisten hanya bila semua baris bisa dipertahankan", async () => {
  const { db, query, mulai, transaction } = dbUji();
  await down(db);
  expect(mulai).toHaveBeenCalledTimes(1);
  expect(query.mock.calls).toEqual([
    ['CREATE TYPE "public"."enum_drafts_jenis_k1" AS ENUM (\'pesanan_baru\', \'ubah\', \'batal\', \'info_bayar\')', { transaction }],
    [expect.stringContaining('USING ("jenis"::text::"public"."enum_drafts_jenis_k1")'), { transaction }],
    ['DROP TYPE "public"."enum_drafts_jenis"', { transaction }],
    ['ALTER TYPE "public"."enum_drafts_jenis_k1" RENAME TO "enum_drafts_jenis"', { transaction }],
  ]);
  query.mockClear().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("nilai enum tidak sah"));
  await expect(down(db)).rejects.toThrow("nilai enum tidak sah");
  expect(query).toHaveBeenCalledTimes(2);
});
