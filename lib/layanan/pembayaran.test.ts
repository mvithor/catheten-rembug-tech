// Transaksi tulis tanpa database: SQL asli Sequelize, jawaban dan transaksi tiruan.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { PesananDibatalkanSchema, PesananRingkasSchema } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import { catatPembayaran } from "./pembayaran";
import { ALASAN_TOLAK_PESANAN_BATAL, batalkanPesanan, ubahPesanan } from "./pesanan";

const akun = "10000000-0000-4000-8000-000000000000";
const id = "20000000-0000-4000-8000-000000000002";
const menuA = "30000000-0000-4000-8000-000000000001";
const menuB = "30000000-0000-4000-8000-000000000002";
// Instance kelas, supaya Sequelize tidak menyalinnya seperti objek biasa.
class TransaksiUji {
  readonly LOCK = { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" };
}
const transaction = new TransaksiUji();

let sequelize: Sequelize;
afterEach(() => sequelize.close());

type Panggilan = { sql: string; nilai: unknown[]; dalamTransaksi: boolean };

function dbUji({ status = "aktif", dibayar = 500000, ada = true, drafMenunggu = 0 } = {}) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, OrderItem, Payment, MenuItem, Customer, Account, OrderEvent, Draft } = model;
  const panggilan: Panggilan[] = [];
  const item = { accountId: akun, orderId: id, menuItemId: menuA, namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 };
  const pesanan = {
    id, accountId: akun, customerId: null, namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00:00",
    cara: "diantar", alamat: "Jl. Melati 12", status, total: 700000, sumber: "chat",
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
    if (sql.startsWith("INSERT")) {
      if (sql.includes('"customers"')) return [bangun(Customer, { id: menuB }), 1];
      return [opsi.instance ?? [], 1];
    }
    if (sql.startsWith("UPDATE") || sql.startsWith("DELETE")) return 1;
    if (sql.includes("SUM(")) return [{ orderId: id, dibayar: String(dibayar) }];
    if (sql.includes('FROM "public"."orders"')) {
      if (!ada) return null;
      // Kueri berelasi membawa item; kueri pengunci hanya barisnya.
      return sql.includes("order_items")
        ? [Order.build({ ...pesanan, item: [item] } as never, { raw: true, include: [{ association: Order.associations.item }] })]
        : bangun(Order, pesanan);
    }
    if (sql.includes('FROM "public"."payments"')) return dibayar ? [bangun(Payment, { jumlah: dibayar })] : [];
    if (sql.includes('FROM "public"."order_items"')) return [bangun(OrderItem, item)];
    if (sql.includes('FROM "public"."menu_items"')) return [bangun(MenuItem, { id: menuB, nama: "Snack Box", harga: 12000 })];
    if (sql.includes('FROM "public"."customers"')) return [];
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

/** Semua kueri sebelum pembacaan akhir wajib memakai transaksi. */
function periksaTransaksi(panggilan: Panggilan[]) {
  const dalam = panggilan.slice(0, -2);
  expect(dalam.length).toBeGreaterThan(0);
  expect(dalam.filter((satu) => !satu.dalamTransaksi)).toEqual([]);
  for (const { sql, nilai } of panggilan) expect(`${sql} ${JSON.stringify(nilai)}`).toContain(akun);
}

describe("catat pembayaran", () => {
  it("mengunci pesanan, menulis pembayaran dan riwayat dalam satu transaksi", async () => {
    const { db, panggilan, tulisan, riwayat } = dbUji();
    const hasil = await catatPembayaran(akun, id, { jumlah: 200000, tanggal: "2026-12-06", cara: "tunai" }, db);
    PesananRingkasSchema.parse(hasil);
    expect(panggilan[0].sql).toContain("FOR UPDATE");
    expect(tulisan()).toHaveLength(3);
    expect(tulisan().find(({ sql }) => sql.startsWith('UPDATE "public"."orders"'))?.sql).toContain('"updated_at"');
    expect(JSON.stringify(riwayat()?.nilai)).toContain("Pembayaran Rp200.000 dicatat.");
    periksaTransaksi(panggilan);
  });

  it.each([
    [{ dibayar: 500000 }, 200001, 409, "melebihi_sisa"],
    [{ dibayar: 700000 }, 1, 409, "sudah_lunas"],
    [{ status: "batal" }, 1000, 409, "pesanan_batal"],
    [{ ada: false }, 1000, 404, "pesanan_tidak_ada"],
  ])("menolak %o tanpa menulis apa pun", async (keadaan, jumlah, status, galat) => {
    const { db, tulisan } = dbUji(keadaan);
    await expect(catatPembayaran(akun, id, { jumlah, tanggal: "2026-12-06" }, db))
      .rejects.toMatchObject({ status, galat });
    expect(tulisan()).toEqual([]);
  });
});

describe("ubah pesanan", () => {
  const alasan = "Permintaan pelanggan";

  it("menghitung total dari harga tersimpan dan harga menu untuk item baru", async () => {
    const { db, panggilan, tulisan, riwayat } = dbUji();
    await ubahPesanan(akun, id, {
      alasan, jamKirim: "11:00", namaPelanggan: "Bu Rini",
      item: [{ menuItemId: menuA, jumlah: 25 }, { menuItemId: menuB, jumlah: 10 }],
    }, db);
    const ubah = tulisan().find(({ sql }) => sql.startsWith('UPDATE "public"."orders"'));
    expect(ubah?.nilai).toEqual(expect.arrayContaining(["Bu Rini", "11:00", 25 * 35000 + 10 * 12000]));
    expect(tulisan().find(({ sql }) => sql.startsWith('INSERT INTO "public"."order_items"'))?.sql)
      .toContain(`'Snack Box',10,12000`);
    expect(tulisan().filter(({ sql }) => sql.includes('"order_items"'))).toHaveLength(2);
    expect(tulisan().filter(({ sql }) => sql.includes('"customers"'))).toHaveLength(1);
    expect(JSON.stringify(riwayat()?.nilai)).toContain(`Pesanan diubah. Alasan: ${alasan}`);
    periksaTransaksi(panggilan);
  });

  it("tidak menulis riwayat bila isian sama dengan yang tersimpan", async () => {
    const { db, tulisan } = dbUji();
    await ubahPesanan(akun, id, {
      alasan, namaPelanggan: "Bu Rina", jamKirim: "10:00", cara: "diantar", alamat: "Jl. Melati 12",
      tanggalKirim: "2026-12-06", item: [{ menuItemId: menuA, jumlah: 20 }],
    }, db);
    expect(tulisan()).toEqual([]);
  });

  it("menolak isian bayar, item kosong, menu ganda, dan menu asing", async () => {
    const { db, tulisan } = dbUji();
    const asing = "30000000-0000-4000-8000-000000000009";
    for (const [isi, galat] of [
      [{ statusBayar: "lunas" as const }, "isian_salah"],
      [{ item: [] }, "item_kosong"],
      [{ item: [{ menuItemId: menuA, jumlah: 1 }, { menuItemId: menuA, jumlah: 2 }] }, "item_ganda"],
      [{ item: [{ menuItemId: asing, jumlah: 1 }] }, "menu_tidak_ada"],
    ] as const) {
      await expect(ubahPesanan(akun, id, { alasan, ...isi, item: "item" in isi ? [...isi.item] : undefined }, db))
        .rejects.toMatchObject({ status: 400, galat });
    }
    expect(tulisan()).toEqual([]);
  });
});

describe("batalkan pesanan", () => {
  it("aktif menjadi batal: satu ubah status dan satu riwayat dalam transaksi, pembayaran tidak dihapus", async () => {
    const { db, panggilan, tulisan, riwayat } = dbUji({ dibayar: 500000 });
    const hasil = PesananDibatalkanSchema.parse(await batalkanPesanan(akun, id, { alasan: " Acara diundur " }, db));
    expect(panggilan[0].sql).toContain("FOR UPDATE");
    expect(tulisan()).toHaveLength(2);
    expect(tulisan()[0].sql).toMatch(/^UPDATE "public"."orders"/);
    expect(tulisan()[0].nilai).toContain("batal");
    expect(tulisan().some(({ sql }) => sql.includes('"payments"'))).toBe(false);
    expect(riwayat()?.nilai).toEqual(expect.arrayContaining(["batal", "Pesanan dibatalkan. Alasan: Acara diundur"]));
    expect(hasil).toMatchObject({ perluDikembalikan: 500000, sudahBatal: false });
    periksaTransaksi(panggilan);
  });

  it("tanpa alasan menulis keterangan pendek", async () => {
    const { db, riwayat } = dbUji({ dibayar: 0 });
    const hasil = await batalkanPesanan(akun, id, {}, db);
    expect(riwayat()?.nilai).toContain("Pesanan dibatalkan.");
    expect(hasil.perluDikembalikan).toBe(0);
  });

  it("mengunci draf sebelum pesanan dan menolak draf menunggu yang menunjuk pesanan ini", async () => {
    const { db, panggilan, tulisan } = dbUji({ drafMenunggu: 2 });
    await batalkanPesanan(akun, id, {}, db);
    expect(panggilan[0].sql).toMatch(/FROM "public"."drafts"[^]*FOR UPDATE/);
    expect(panggilan[1].sql).toMatch(/FROM "public"."orders"[^]*FOR UPDATE/);
    const tolak = tulisan().find(({ sql }) => sql.startsWith('UPDATE "public"."drafts"'));
    expect(tolak?.nilai).toEqual(expect.arrayContaining(["ditolak", ALASAN_TOLAK_PESANAN_BATAL, id, "menunggu"]));
    expect(tolak?.sql).toContain("!= 'pesanan_baru'");
    expect(tulisan()).toHaveLength(3);
    periksaTransaksi(panggilan);
  });

  it("tanpa draf menunggu tidak menulis ke drafts", async () => {
    const { db, tulisan } = dbUji();
    await batalkanPesanan(akun, id, {}, db);
    expect(tulisan().some(({ sql }) => sql.includes('"drafts"'))).toBe(false);
  });

  it("pesanan yang sudah batal: berhasil tanpa riwayat ganda", async () => {
    const { db, tulisan } = dbUji({ status: "batal", dibayar: 200000 });
    const hasil = await batalkanPesanan(akun, id, { alasan: "Kirim ulang" }, db);
    expect(tulisan()).toEqual([]);
    expect(hasil).toMatchObject({ sudahBatal: true, perluDikembalikan: 200000 });
  });

  it.each([
    [{ ada: false }, 404, "pesanan_tidak_ada"],
    [{ status: "selesai" }, 409, "pesanan_selesai"],
  ])("menolak %o tanpa menulis apa pun", async (keadaan, status, galat) => {
    const { db, tulisan, panggilan } = dbUji(keadaan);
    await expect(batalkanPesanan(akun, id, {}, db)).rejects.toMatchObject({ status, galat });
    expect(tulisan()).toEqual([]);
    // Pesanan akun lain tidak terlihat: kunci selalu menyertakan account_id.
    expect(`${panggilan[0].sql} ${JSON.stringify(panggilan[0].nilai)}`).toContain(akun);
  });
});
