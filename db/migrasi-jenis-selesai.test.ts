import type { QueryInterface } from "sequelize";
import { expect, it, vi } from "vitest";
import { JenisDrafSchema } from "@/lib/kontrak";
import { down, up } from "./migrations/20261206001000-jenis-draf-selesai";

function dbUji() {
  const transaction = {};
  const query = vi.fn();
  const mulai = vi.fn((jalan: (t: object) => unknown) => jalan(transaction));
  const db = { sequelize: { query, transaction: mulai } } as unknown as QueryInterface;
  return { db, query, mulai, transaction };
}

it("menambah nilai selesai di luar transaksi dan sesuai kontrak", async () => {
  const { db, query, mulai } = dbUji();
  expect(JenisDrafSchema.options).toContain("selesai");
  await up(db);
  expect(mulai).not.toHaveBeenCalled();
  expect(query.mock.calls).toEqual([['ALTER TYPE "public"."enum_drafts_jenis" ADD VALUE IF NOT EXISTS \'selesai\'']]);
});

it("rollback mempertahankan nilai data usaha dan gagal utuh bila ada draf selesai", async () => {
  const { db, query, mulai, transaction } = dbUji();
  await down(db);
  expect(mulai).toHaveBeenCalledTimes(1);
  expect(query.mock.calls[0]).toEqual([
    'CREATE TYPE "public"."enum_drafts_jenis_tanpa_selesai" AS ENUM (\'pesanan_baru\', \'ubah\', \'batal\', \'info_bayar\', \'ubah_pelanggan\', \'ubah_menu\')',
    { transaction },
  ]);
  expect(query.mock.calls.at(-1)).toEqual(['ALTER TYPE "public"."enum_drafts_jenis_tanpa_selesai" RENAME TO "enum_drafts_jenis"', { transaction }]);
  query.mockClear().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("nilai enum tidak sah"));
  await expect(down(db)).rejects.toThrow("nilai enum tidak sah");
  expect(query).toHaveBeenCalledTimes(2);
});
