// Kapasitas harian tanpa database: SQL asli Sequelize, jawaban tiruan.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { kueriAkun } from "@/lib/db";
import { opsiKoneksi } from "@/lib/db/koneksi";
import { PengaturanSchema } from "@/lib/kontrak";
import { ambilKapasitas, ambilKapasitasDraf, kapasitasUntuk } from "./kapasitas";
import { GalatLayanan } from "./pembayaran";
import { ambilPengaturan, ubahPengaturan } from "./pengaturan";

const akun = "10000000-0000-4000-8000-000000000000";
const SEKARANG = new Date("2026-12-05T10:00:00+07:00");
let sequelize: Sequelize;
afterEach(async () => {
  await sequelize.close();
});

function dbUji(batas: number | null, banyakTanggal = 1) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const kueri: { sql: string; bind?: unknown }[] = [];
  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string | { query: string; bind?: unknown }, opsi?: { bind?: unknown }) => {
    const sql = typeof perintah === "string" ? perintah : perintah.query;
    kueri.push({ sql, bind: typeof perintah === "string" ? opsi?.bind : perintah.bind });
    if (sql.startsWith("UPDATE")) return [undefined, 1];
    if (sql.includes("SUM(")) {
      return Array.from({ length: banyakTanggal }, (_, i) => ({
        tanggalKirim: `2026-12-${String(6 + i).padStart(2, "0")}`, box: String(100 + i), satuanLain: i === 1 ? true : i === 2 ? null : false,
      }));
    }
    return model.Account.build({
      namaUsaha: "Dapur Bu Sari", namaPemilik: "Bu Sari", kota: null, demo: false, nomorWa: "628000000000", kapasitasBoxHarian: batas,
    } as never, { raw: true });
  }) as never);
  return { model, kueri };
}

const profil = { namaUsaha: "Dapur", namaPemilik: "Bu Sari", kota: null };

describe("pengaturan kapasitas", () => {
  it("menyimpan kapasitas dan membacanya kembali", async () => {
    const { model, kueri } = dbUji(150);
    const hasil = PengaturanSchema.parse(await ubahPengaturan(akun, { ...profil, kapasitasBoxHarian: 150 }, model));
    expect(hasil.kapasitasBoxHarian).toBe(150);
    const ubah = kueri.find(({ sql }) => sql.startsWith("UPDATE"))!;
    expect(ubah.sql).toContain('"kapasitas_box_harian"=$');
    expect(ubah.bind).toContain(150);
    expect(ubah.bind).toContain(akun);
  });

  it("mengosongkan kapasitas menjadi null, dan tidak menyentuhnya bila tidak dikirim", async () => {
    const { model, kueri } = dbUji(null);
    expect((await ubahPengaturan(akun, { ...profil, kapasitasBoxHarian: null }, model)).kapasitasBoxHarian).toBeNull();
    const kosongkan = kueri.find(({ sql }) => sql.startsWith("UPDATE"))!;
    expect(kosongkan.sql).toContain('"kapasitas_box_harian"=$');
    expect(kosongkan.bind).toContain(null);
    kueri.length = 0;
    await ubahPengaturan(akun, profil, model);
    expect(kueri.find(({ sql }) => sql.startsWith("UPDATE"))!.sql).not.toContain("kapasitas_box_harian");
  });

  it.each([0, -10, 12.5, 10001])("menolak %s tanpa menulis", async (kapasitasBoxHarian) => {
    const { model, kueri } = dbUji(null);
    const galat = await ubahPengaturan(akun, { ...profil, kapasitasBoxHarian }, model).catch((e: unknown) => e);
    expect(galat).toBeInstanceOf(GalatLayanan);
    expect(galat).toMatchObject({ status: 400, galat: "kapasitas_salah" });
    expect(kueri).toHaveLength(0);
  });

  it("ambilPengaturan menyertakan kapasitas", async () => {
    const { model } = dbUji(200);
    expect((await ambilPengaturan(akun, model)).kapasitasBoxHarian).toBe(200);
  });
});

describe("bahan pemeriksaan kapasitas: jumlah kueri tetap", () => {
  it("kapasitas kosong: satu kueri akun, tanpa agregat", async () => {
    const { model, kueri } = dbUji(null);
    expect(await ambilKapasitasDraf(kueriAkun(akun, model), SEKARANG)).toBeNull();
    expect(kueri).toHaveLength(1);
  });

  it.each([1, 60])("%i tanggal berisi pesanan: tetap dua kueri, agregat milik akun dan tanpa batal", async (banyak) => {
    const { model, kueri } = dbUji(150, banyak);
    const hasil = await ambilKapasitasDraf(kueriAkun(akun, model), SEKARANG);
    expect(kueri).toHaveLength(2);
    expect(hasil?.batas).toBe(150);
    expect(Object.keys(hasil!.boxPerTanggal)).toHaveLength(banyak);
    expect(hasil!.boxPerTanggal["2026-12-06"]).toBe(100);
    const agregat = kueri[1].sql;
    expect(agregat).toMatch(/SUM\("item"\."jumlah"\)/);
    expect(agregat).toContain('GROUP BY "Order"."tanggal_kirim"');
    expect(agregat).toContain(`"Order"."account_id" = '${akun}'`);
    expect(agregat).toContain(`"item"."account_id" = '${akun}'`);
    expect(agregat).toContain(`"Order"."status" != 'batal'`);
    expect(agregat).toContain(`"Order"."tanggal_kirim" >= '2026-12-05'`);
    // Satuan dari menu_items dalam kueri yang sama, tetap dikunci ke akun.
    expect(agregat).toContain(`BOOL_OR("item->menu"."satuan" <> 'box')`);
    expect(agregat).toMatch(/LEFT OUTER JOIN "public"\."menu_items" AS "item->menu"/);
    expect(agregat).toContain(`"item->menu"."account_id" = '${akun}'`);
    expect(hasil!.satuanLainPerTanggal!["2026-12-06"]).toBe(false);
    if (banyak > 2) {
      expect(hasil!.satuanLainPerTanggal!["2026-12-07"]).toBe(true);
      expect(hasil!.satuanLainPerTanggal!["2026-12-08"]).toBe(false);
    }
  });

  it("Hari ini membaca satu tanggal saja", async () => {
    const { model, kueri } = dbUji(150);
    await ambilKapasitas(kueriAkun(akun, model), { dari: "2026-12-06", sampai: "2026-12-06" });
    expect(kueri).toHaveLength(2);
    expect(kueri[1].sql).toContain(`"Order"."tanggal_kirim" BETWEEN '2026-12-06' AND '2026-12-06'`);
  });

  it("batal dan info bayar tidak membaca database", async () => {
    const { model, kueri } = dbUji(150);
    for (const jenis of ["batal", "info_bayar", "ubah_menu"]) {
      expect(await kapasitasUntuk(jenis, kueriAkun(akun, model), SEKARANG)).toBeNull();
    }
    expect(kueri).toHaveLength(0);
  });
});
