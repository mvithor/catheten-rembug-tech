// Jumlah kueri dan batas akun, tanpa database: SQL asli Sequelize, jawaban tiruan.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { DaftarDrafSchema, HariIniSchema } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import mockDraf from "@/mock/draf.json";
import { daftarDraf, hitungDrafMenunggu } from "./draf";
import { ambilHariIni } from "./hari-ini";
import { ambilDrafMenunggu } from "./konteks-draf";
import { kueriAkun } from "@/lib/db";

const akun = "10000000-0000-4000-8000-000000000000";
const uuid = (awalan: number, nomor: number) => `${awalan}0000000-0000-4000-8000-${String(nomor).padStart(12, "0")}`;
const waktu = new Date("2026-12-06T08:00:00+07:00");
const contohDraf = DaftarDrafSchema.parse(mockDraf).draf[0];

let sequelize: Sequelize;
afterEach(() => sequelize.close());

function dbUji(banyak: number) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, Draft, OrderEvent } = model;
  const nomor = Array.from({ length: banyak }, (_, urutan) => urutan + 1);
  const sql: string[] = [];

  const pesanan = () => nomor.map((n) => Order.build({
    id: uuid(2, n), accountId: akun, namaTampil: `Pelanggan ${n}`, tanggalKirim: "2026-12-06", jamKirim: "10:00:00",
    customerId: null, cara: "diambil", alamat: null, status: "aktif", total: 100000, sumber: "chat",
    kutipan: null, catatan: null,
    item: [{ accountId: akun, orderId: uuid(2, n), menuItemId: null, namaMenu: "Snack Box", jumlah: 2, hargaSatuan: 50000 }],
  } as never, { raw: true, include: [{ association: Order.associations.item }] }));

  const draf = () => nomor.map((n) => Draft.build({
    id: uuid(3, n), accountId: akun, jenis: "info_bayar", status: "menunggu", data: contohDraf.data,
    pemeriksaan: [], pertanyaan: [], orderId: uuid(2, n), createdAt: waktu,
    pesan: [
      { tipe: "tombol", sumber: "whatsapp", isi: "setujui:x", mediaUrl: null, diterimaPada: waktu },
      { tipe: "suara", sumber: "whatsapp", isi: null, mediaUrl: null, diterimaPada: waktu },
    ],
  } as never, { raw: true, include: [{ association: Draft.associations.pesan }] }));

  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
    sql.push(perintah);
    if (perintah.includes("count(*)")) return { count: banyak };
    if (perintah.includes("SUM(")) return nomor.map((n) => ({ orderId: uuid(2, n), dibayar: "40000" }));
    if (perintah.includes('FROM "public"."orders"')) return pesanan();
    if (perintah.includes('FROM "public"."drafts"')) return draf();
    return [OrderEvent.build({ keterangan: "Pesanan dicatat", createdAt: waktu } as never, { raw: true })];
  }) as never);

  return { model, sql };
}

describe("jumlah kueri tidak bergantung jumlah baris", () => {
  it.each([1, 50])("hari ini dengan %i pesanan: lima kueri (termasuk kapasitas akun)", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = HariIniSchema.parse(await ambilHariIni(akun, "2026-12-06", model));
    expect(sql).toHaveLength(5);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    expect(sql.find((perintah) => perintah.includes("SUM("))).toContain('GROUP BY "order_id"');
    expect(hasil.jadwal).toHaveLength(banyak);
    expect(hasil.jadwal[0]).toMatchObject({ jamKirim: "10:00", totalBox: 2, dibayar: 40000, sisa: 60000, statusBayar: "dp" });
  });

  it.each([1, 50])("daftar draf dengan %i baris: tiga kueri", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = DaftarDrafSchema.parse({ draf: await daftarDraf(akun, model) });
    expect(sql).toHaveLength(3);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    expect(hasil.draf).toHaveLength(banyak);
    expect(hasil.draf[0]).toMatchObject({ sumber: "suara", teksAsli: null, saran: { jamKirim: "15:00" } });
    expect(hasil.draf[0]).toHaveProperty("teksTanya");
    expect(hasil.draf[0].sasaran?.id).toBe(uuid(2, 1));
  });

  it.each([1, 50])("draf menunggu pembanding ganda dengan %i baris: satu kueri", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = await ambilDrafMenunggu(kueriAkun(akun, model));
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain(`"account_id" = '${akun}'`);
    expect(sql[0]).toContain("'pesanan_baru'");
    expect(hasil).toHaveLength(banyak);
  });

  it("menghitung draf menunggu milik akun dalam satu kueri", async () => {
    const { model, sql } = dbUji(2);
    expect(await hitungDrafMenunggu(akun, model)).toBe(2);
    expect(sql).toHaveLength(1);
    expect(sql[0]).toContain(`"account_id" = '${akun}'`);
    expect(sql[0]).toContain("'menunggu'");
  });
});
