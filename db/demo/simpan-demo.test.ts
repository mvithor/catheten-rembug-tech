import { Sequelize, Transaction } from "sequelize";
import { describe, expect, it, vi } from "vitest";
import { opsiKoneksi } from "../../lib/db/koneksi";
import { siapkanModel } from "../models";
import { jalankanDemo } from "./simpan-demo";

const accountId = "10000000-0000-4000-8000-000000000000";
const lingkungan = { nomorWa: "621", tanggalDasar: "2026-12-06" };

function dbUji(demo: boolean) {
  const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const transaction = new Transaction(sequelize, {});
  const kueri: { sql: string; bind?: unknown[] }[] = [];

  async function transaksiUji<T>(jalankan: (t: Transaction) => Promise<T>) {
    return jalankan(transaction);
  }
  async function kueriUji(sql: string | { query: string; bind?: unknown[] }, opsi?: { transaction?: Transaction }) {
    expect(opsi?.transaction).toBe(transaction);
    const pernyataan = typeof sql === "string" ? sql : sql.query;
    kueri.push({ sql: pernyataan, bind: typeof sql === "string" ? undefined : sql.bind });
    if (pernyataan.startsWith("SELECT") && pernyataan.includes('"accounts"')) {
      return model.Account.build({ id: accountId, demo, namaUsaha: "Dapur Contoh", namaPemilik: "Bu Contoh", nomorWa: lingkungan.nomorWa });
    }
    return [];
  }

  vi.spyOn(sequelize, "transaction").mockImplementation(transaksiUji as typeof sequelize.transaction);
  vi.spyOn(sequelize, "query").mockImplementation(kueriUji as unknown as typeof sequelize.query);
  return { sequelize, model, kueri };
}

describe("reset akun demo", () => {
  it("menjalankan jumlah kueri tetap dalam batch dan membatasi penghapusan saat diulang", async () => {
    const { sequelize, model, kueri } = dbUji(true);
    try {
      for (let ulangan = 0; ulangan < 2; ulangan += 1) {
        kueri.length = 0;
        await jalankanDemo(sequelize, model, "reset", lingkungan);
        expect(kueri).toHaveLength(20);
        const hapus = kueri.filter(({ sql }) => sql.startsWith("DELETE"));
        const isi = kueri.filter(({ sql }) => sql.startsWith("INSERT"));
        expect(hapus).toHaveLength(9);
        expect(isi).toHaveLength(8);
        for (const { sql } of hapus) expect(sql).toContain(`WHERE "account_id" = '${accountId}'`);
        for (const { sql } of isi) expect(sql).toContain(accountId);
        const ubah = kueri.find(({ sql }) => sql.startsWith("UPDATE"));
        expect(ubah?.sql).toMatch(/WHERE "id" = \$\d+$/);
        expect(ubah?.bind?.at(-1)).toBe(accountId);
      }
    } finally {
      await sequelize.close();
    }
  });

  it("berhenti sebelum mutasi jika nomor terdaftar pada akun biasa", async () => {
    const { sequelize, model, kueri } = dbUji(false);
    try {
      await expect(jalankanDemo(sequelize, model, "reset", lingkungan)).rejects.toThrow("akun biasa");
      expect(kueri).toHaveLength(2);
      for (const { sql } of kueri) expect(sql).toMatch(/^SELECT/);
    } finally {
      await sequelize.close();
    }
  });
});
