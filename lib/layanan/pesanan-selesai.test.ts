// Tandai selesai tanpa database: SQL asli Sequelize, jawaban dan transaksi tiruan.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { KETERANGAN_SELESAI, PesananRingkasSchema } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import { catatPembayaran } from "./pembayaran";
import { PESAN_UBAH_SELESAI, ubahPesanan } from "./pesanan";
import { ALASAN_TOLAK_PESANAN_SELESAI, PESAN_SELESAI_BATAL, PESAN_SUDAH_SELESAI, tandaiSelesai } from "./pesanan-selesai";

const akun = "10000000-0000-4000-8000-000000000000";
const akunLain = "10000000-0000-4000-8000-000000000009";
const id = "20000000-0000-4000-8000-000000000002";
class TransaksiUji {
  readonly LOCK = { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" };
}
const transaction = new TransaksiUji();

let sequelize: Sequelize;
afterEach(() => sequelize.close());

type Panggilan = { sql: string; nilai: unknown[]; dalamTransaksi: boolean };

/** `pemilik`: akun pemilik pesanan; kueri akun lain tidak menemukannya. */
function dbUji({ status = "aktif", dibayar = 500000, drafMenunggu = 0, pemilik = akun } = {}) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, OrderItem, Payment, Draft, OrderEvent, Account } = model;
  const panggilan: Panggilan[] = [];
  const item = { accountId: pemilik, orderId: id, menuItemId: null, namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 };
  const pesanan = {
    id, accountId: pemilik, customerId: null, namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00:00",
    cara: "diantar", alamat: "Jl. Melati 12", status, total: 700000, sumber: "chat", updatedAt: new Date("2026-12-05T00:00:00Z"),
  };
  const bangun = <T>(pembuat: { build: (data: never, opsi: never) => T }, data: object) =>
    pembuat.build(data as never, { raw: true } as never);

  vi.spyOn(sequelize, "transaction").mockImplementation((async (kerja: (t: unknown) => unknown) => kerja(transaction)) as never);
  vi.spyOn(sequelize, "query").mockImplementation((async (
    perintah: string | { query: string; bind?: unknown[] },
    opsi: { transaction?: unknown; instance?: unknown } = {},
  ) => {
    const sql = typeof perintah === "string" ? perintah : perintah.query;
    const nilai = typeof perintah === "string" ? [] : perintah.bind ?? [];
    panggilan.push({ sql, nilai, dalamTransaksi: opsi.transaction === transaction });
    if (sql.startsWith("INSERT")) return [opsi.instance ?? [], 1];
    if (sql.startsWith("UPDATE") || sql.startsWith("DELETE")) return 1;
    if (sql.includes("SUM(")) return [{ orderId: id, dibayar: String(dibayar) }];
    if (sql.includes('FROM "public"."orders"')) {
      // Isolasi akun: pesanan hanya terlihat bila kueri memakai account_id pemiliknya.
      if (!`${sql} ${JSON.stringify(nilai)}`.includes(pemilik)) return sql.includes("order_items") ? [] : null;
      return sql.includes("order_items")
        ? [Order.build({ ...pesanan, item: [item] } as never, { raw: true, include: [{ association: Order.associations.item }] })]
        : bangun(Order, pesanan);
    }
    if (sql.includes('FROM "public"."payments"')) return dibayar ? [bangun(Payment, { jumlah: dibayar })] : [];
    if (sql.includes('FROM "public"."order_items"')) return [bangun(OrderItem, item)];
    if (sql.includes('FROM "public"."accounts"')) return bangun(Account, { id: akun });
    if (sql.includes('FROM "public"."drafts"')) {
      return Array.from({ length: drafMenunggu }, (_, n) => bangun(Draft, { id: `40000000-0000-4000-8000-00000000000${n}` }));
    }
    return [bangun(OrderEvent, {})];
  }) as never);

  const tulisan = () => panggilan.filter(({ sql }) => /^(INSERT|UPDATE|DELETE)/.test(sql));
  const riwayat = () => tulisan().find(({ sql }) => sql.includes('"order_events"'));
  return { db: { sequelize, model }, panggilan, tulisan, riwayat };
}

describe("tandai selesai", () => {
  it("aktif menjadi selesai: kunci draf lalu pesanan, ubah status, satu riwayat, semua dalam transaksi", async () => {
    const { db, panggilan, tulisan, riwayat } = dbUji();
    const hasil = PesananRingkasSchema.parse(await tandaiSelesai(akun, id, db));
    // Butir 4: akun dikunci dulu (sama dengan putuskanDraf), lalu draf urut id, lalu pesanan.
    expect(panggilan[0].sql).toMatch(/FROM "public"."accounts"[^]*FOR NO KEY UPDATE/);
    expect(panggilan[1].sql).toMatch(/FROM "public"."drafts"[^]*ORDER BY "Draft"."id" ASC[^]*FOR UPDATE/);
    expect(panggilan[2].sql).toMatch(/FROM "public"."orders"[^]*FOR UPDATE/);
    expect(tulisan()).toHaveLength(2);
    expect(tulisan()[0].sql).toMatch(/^UPDATE "public"."orders"/);
    expect(tulisan()[0].nilai).toContain("selesai");
    expect(tulisan()[0].sql).toContain('"updated_at"');
    expect(riwayat()?.nilai).toEqual(expect.arrayContaining(["ubah", KETERANGAN_SELESAI]));
    expect(tulisan().some(({ sql }) => sql.includes('"payments"'))).toBe(false);
    // Pembacaan akhir sesudah transaksi; sisanya di dalam transaksi dan memakai account_id.
    expect(panggilan.slice(0, -2).filter((satu) => !satu.dalamTransaksi)).toEqual([]);
    for (const { sql, nilai } of panggilan) expect(`${sql} ${JSON.stringify(nilai)}`).toContain(akun);
    expect(hasil.id).toBe(id);
  });

  it("menolak draf ubah, batal, dan selesai yang menunggu; draf info bayar dibiarkan", async () => {
    const { db, panggilan, tulisan } = dbUji({ drafMenunggu: 2 });
    await tandaiSelesai(akun, id, db);
    expect(panggilan[1].sql).toContain("IN ('ubah', 'batal', 'selesai')");
    expect(panggilan[1].sql).not.toContain("info_bayar");
    const tolak = tulisan().find(({ sql }) => sql.startsWith('UPDATE "public"."drafts"'));
    expect(tolak?.nilai).toEqual(expect.arrayContaining(["ditolak", ALASAN_TOLAK_PESANAN_SELESAI, id, "menunggu"]));
    expect(tolak?.sql).toContain("IN ('ubah', 'batal', 'selesai')");
    expect(tulisan()).toHaveLength(3);
  });

  it.each([
    [{ status: "batal" }, 409, "pesanan_batal", PESAN_SELESAI_BATAL],
    [{ status: "selesai" }, 409, "pesanan_selesai", PESAN_SUDAH_SELESAI],
    [{ pemilik: akunLain }, 404, "pesanan_tidak_ada", "Pesanan tidak ditemukan."],
  ])("menolak %o tanpa menulis apa pun", async (keadaan, status, galat, pesan) => {
    const { db, tulisan } = dbUji(keadaan);
    await expect(tandaiSelesai(akun, id, db)).rejects.toMatchObject({ status, galat, message: pesan });
    expect(tulisan()).toEqual([]);
  });
});

describe("pesanan selesai di layanan lain", () => {
  it("tidak bisa diubah dari web", async () => {
    const { db, tulisan } = dbUji({ status: "selesai" });
    await expect(ubahPesanan(akun, id, { alasan: "x", jamKirim: "11:00" }, db))
      .rejects.toMatchObject({ status: 409, galat: "pesanan_selesai", message: PESAN_UBAH_SELESAI });
    expect(tulisan()).toEqual([]);
  });

  it("pembayaran tetap bisa dicatat setelah selesai", async () => {
    const { db, tulisan } = dbUji({ status: "selesai" });
    await catatPembayaran(akun, id, { jumlah: 200000, tanggal: "2026-12-06" }, db);
    expect(tulisan().some(({ sql }) => sql.startsWith('INSERT INTO "public"."payments"'))).toBe(true);
  });
});
