// SQL asli Sequelize dengan jawaban tiruan, tanpa database.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { kueriAkun } from "@/lib/db";
import { opsiKoneksi } from "@/lib/db/koneksi";
import { BATAS_AI_PER_JAM, batasAiTercapai, hitungPanggilanAiSejam } from "./batas-ai";

const akun = "10000000-0000-4000-8000-000000000000";
const sekarang = new Date("2026-12-05T08:00:00Z");

let sequelize: Sequelize;
afterEach(() => sequelize.close());

function dbUji(banyak: number) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const sql: string[] = [];
  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
    sql.push(perintah);
    return { count: banyak };
  }) as never);
  return { kueri: kueriAkun(akun, model), sql };
}

describe("batas pemakaian AI", () => {
  it("menghitung ai_calls akun dalam 60 menit terakhir dengan satu kueri count", async () => {
    const { kueri, sql } = dbUji(7);
    expect(await hitungPanggilanAiSejam(kueri, sekarang)).toBe(7);
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain("count(*)");
    expect(sql[0]).toContain('FROM "public"."ai_calls"');
    expect(sql[0]).toContain(`"account_id" = '${akun}'`);
    expect(sql[0]).toContain("2026-12-05 07:00:00");
  });

  it.each([[59, false], [60, true], [61, true]])("%i panggilan: tercapai %s", async (banyak, tercapai) => {
    expect(BATAS_AI_PER_JAM).toBe(60);
    const { kueri } = dbUji(banyak);
    expect(await batasAiTercapai(kueri, sekarang)).toBe(tercapai);
  });
});
