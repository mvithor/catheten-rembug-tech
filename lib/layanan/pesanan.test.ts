import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { DaftarPesananSchema, PesananDetailSchema, QueryDaftarPesananSchema } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import mockPesanan from "@/mock/pesanan.json";
import { daftarPesanan, detailPesanan, susunDaftarPesanan, teksTagihan, urutkanTerdekat } from "./pesanan";

const akun = "10000000-0000-4000-8000-000000000000";
const uuid = (nomor: number) => `20000000-0000-4000-8000-${String(nomor).padStart(12, "0")}`;
const contoh = DaftarPesananSchema.parse(mockPesanan).baris;
const saring = (isi: Record<string, string> = {}) => QueryDaftarPesananSchema.parse(isi);

describe("saring dan halaman daftar pesanan", () => {
  it("sama dengan data contoh tanpa saringan", () => {
    expect(susunDaftarPesanan(contoh, saring({ per: "20" }))).toEqual(DaftarPesananSchema.parse(mockPesanan));
  });

  it("mencari nama atau menu; hitungan per status tidak ikut saring status", () => {
    const hasil = susunDaftarPesanan(contoh, saring({ cari: " SNACK ", status: "dp" }));
    expect(hasil.baris.map((baris) => baris.namaTampil)).toEqual(["Bu Wulan"]);
    expect(hasil).toMatchObject({ total: 1, jumlahPerStatus: { semua: 2, belumBayar: 1, dp: 1, lunas: 0 } });
    expect(susunDaftarPesanan(contoh, saring({ hal: "2", per: "5" }))).toMatchObject({ total: 8, baris: { length: 3 } });
  });

  it("mencari nama lain pelanggan, tanpa beda huruf besar", () => {
    const namaLain = new Map([[contoh[1].id, ["Bu RT", "Ibu Rina Wati"]]]);
    expect(susunDaftarPesanan(contoh, saring({ cari: "bu rt" }), namaLain).baris.map((baris) => baris.id))
      .toEqual([contoh[1].id]);
    expect(susunDaftarPesanan(contoh, saring({ cari: "WATI" }), namaLain).total).toBe(1);
    expect(susunDaftarPesanan(contoh, saring({ cari: "bu rt" })).total).toBe(0);
  });

  it("tidak menghitung pesanan batal sebagai tagihan", () => {
    const batal = { ...contoh[3], status: "batal" as const };
    const hasil = susunDaftarPesanan([batal], saring());
    expect(hasil.jumlahPerStatus).toEqual({ semua: 1, belumBayar: 0, dp: 0, lunas: 0 });
    expect(susunDaftarPesanan([batal], saring({ status: "belum_bayar" })).baris).toEqual([]);
    expect(teksTagihan(batal)).toBeNull();
  });

  it("menyusun teks tagihan hanya bila ada sisa", () => {
    expect(teksTagihan(contoh[1])).toBe(
      "Halo Bu Rina, sisa pembayaran 20 box Paket A untuk Minggu 6 Des sebesar Rp200.000. Terima kasih.",
    );
    expect(teksTagihan(contoh[0])).toBeNull();
  });
});

describe("urutan daftar pesanan", () => {
  const nama = (baris: { namaTampil: string }[]) => baris.map((satu) => satu.namaTampil);

  it("mendahulukan hari ini dan mendatang menaik, lalu lampau menurun dengan jam tetap menaik", () => {
    expect(nama(urutkanTerdekat(contoh, "2026-12-07"))).toEqual([
      "Bu Wulan", "Bu Sinta", "Pak Bayu", "Pak Wahyu",
      "Bu Rina", "Pak Darto", "Mbak Dewi",
      "Bu Ningsih",
    ]);
  });
});

let sequelize: Sequelize | undefined;
afterEach(async () => {
  await sequelize?.close();
  sequelize = undefined;
});

function dbUji(banyak: number, ada = true) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, OrderEvent, Payment, MenuItem } = model;
  const nomor = Array.from({ length: banyak }, (_, urutan) => urutan + 1);
  const sql: string[] = [];
  const waktu = new Date("2026-12-05T08:00:00Z");

  const pesanan = () => nomor.map((n) => Order.build({
    id: uuid(n), accountId: akun, namaTampil: `Pelanggan ${n}`, tanggalKirim: "2026-12-06", jamKirim: "10:00:00",
    cara: "diambil", alamat: null, status: "aktif", total: 100000, sumber: "chat", kutipan: null,
    item: [
      { accountId: akun, orderId: uuid(n), menuItemId: uuid(100), namaMenu: "Tumpeng Mini", jumlah: 2, hargaSatuan: 50000 },
      { accountId: akun, orderId: uuid(n), menuItemId: null, namaMenu: "Kue", jumlah: 1, hargaSatuan: 0 },
    ],
  } as never, { raw: true, include: [{ association: Order.associations.item }] }));

  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
    sql.push(perintah);
    if (perintah.includes("SUM(")) return nomor.map((n) => ({ orderId: uuid(n), dibayar: "40000" }));
    if (perintah.includes('"customers"')) {
      return nomor.map((n) => Order.build({
        id: uuid(n), pelanggan: { nama: n === 2 ? "Bu Sekar" : `Pelanggan ${n}`, namaLain: n === 1 ? ["Bu RT"] : [] },
      } as never, {
        raw: true, include: [{ association: Order.associations.pelanggan }],
      }));
    }
    if (perintah.includes('"kutipan" FROM "public"."orders"')) {
      return ada ? Order.build({ kutipan: { teksAsli: "Pesan tumpeng 2", bukti: ["tumpeng 2"] } } as never, { raw: true }) : null;
    }
    if (perintah.includes('FROM "public"."orders"')) return pesanan();
    if (perintah.includes('FROM "public"."order_events"')) {
      return nomor.map(() => OrderEvent.build({ jenis: "dibuat", keterangan: "Pesanan dicatat.", createdAt: waktu } as never, { raw: true }));
    }
    if (perintah.includes('FROM "public"."payments"')) {
      return nomor.map(() => Payment.build({ jumlah: 40000, cara: null, tanggal: "2026-12-05", catatan: null } as never, { raw: true }));
    }
    return [MenuItem.build({ nama: "Tumpeng Mini", satuan: "porsi" } as never, { raw: true })];
  }) as never);

  return { model, sql };
}

describe("kueri daftar dan detail pesanan", () => {
  it.each([1, 50])("daftar dengan %i pesanan: dua kueri milik akun", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = DaftarPesananSchema.parse(
      await daftarPesanan(akun, saring({ dari: "2026-12-01", sampai: "2026-12-31", cara: "diambil" }), model),
    );
    expect(sql).toHaveLength(2);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    expect(sql[0]).toContain(">= '2026-12-01'");
    expect(sql[0]).toContain("<= '2026-12-31'");
    expect(sql[0]).toContain("'diambil'");
    expect(hasil).toMatchObject({ total: banyak, jumlahPerStatus: { dp: banyak } });
    expect(hasil.baris).toHaveLength(Math.min(banyak, 10));
  });

  it.each([1, 50])("cari dengan %i pesanan: satu kueri nama lain milik akun", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = await daftarPesanan(akun, saring({ cari: "bu rt", cara: "diambil" }), model);
    expect(sql).toHaveLength(3);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    const kueriNama = sql.find((perintah) => perintah.includes('"customers"'));
    expect(kueriNama).toContain("'diambil'");
    expect(hasil.baris.map((baris) => baris.id)).toEqual([uuid(1)]);
    expect(kueriNama).toContain('"pelanggan"."nama"');
  });

  it("cari mencocokkan nama pelanggan terkini walau nama saat dicatat berbeda", async () => {
    const { model, sql } = dbUji(3);
    const hasil = await daftarPesanan(akun, saring({ cari: "sekar" }), model);
    expect(sql).toHaveLength(3);
    expect(hasil.baris.map((baris) => baris.id)).toEqual([uuid(2)]);
  });

  it.each([1, 50])("detail dengan %i riwayat dan pembayaran: enam kueri", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = PesananDetailSchema.parse(await detailPesanan(akun, uuid(1), model));
    expect(sql).toHaveLength(6);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    expect(hasil.riwayat).toHaveLength(banyak);
    expect(hasil.pembayaran).toHaveLength(banyak);
    expect(hasil.item.map(({ menuItemId }) => menuItemId)).toEqual([uuid(100), null]);
    expect(hasil.kutipan?.bukti).toEqual(["tumpeng 2"]);
    expect(hasil.teksTagihan).toContain("2 porsi Tumpeng Mini");
  });

  it("memakai urutan terdekat menurut tanggal WIB hanya tanpa saringan tanggal", async () => {
    const { model } = dbUji(3);
    const { Order } = model;
    const tanggal = ["2026-12-05", "2026-12-06", "2026-12-07"];
    vi.mocked(sequelize!.query).mockImplementation((async (perintah: string) => perintah.includes("SUM(") ? []
      : tanggal.map((hari, urutan) => Order.build({
        id: uuid(urutan + 1), namaTampil: hari, tanggalKirim: hari, jamKirim: null, cara: null, alamat: null,
        status: "aktif", total: 1000, sumber: "chat", item: [],
      } as never, { raw: true, include: [{ association: Order.associations.item }] }))) as never);
    // 17.30 UTC tanggal 5 sudah tanggal 6 di WIB.
    const sekarang = new Date("2026-12-05T17:30:00Z");
    const urutan = async (isi: Record<string, string>) =>
      (await daftarPesanan(akun, saring(isi), model, sekarang)).baris.map((baris) => baris.tanggalKirim);

    expect(await urutan({})).toEqual(["2026-12-06", "2026-12-07", "2026-12-05"]);
    expect(await urutan({ per: "2", hal: "2" })).toEqual(["2026-12-05"]);
    expect(await urutan({ dari: "2026-12-01" })).toEqual(tanggal);
    expect(await urutan({ sampai: "2026-12-31" })).toEqual(tanggal);
  });

  it("mengembalikan null untuk pesanan yang bukan milik akun", async () => {
    const { model, sql } = dbUji(1, false);
    expect(await detailPesanan(akun, uuid(9), model)).toBeNull();
    expect(sql).toHaveLength(1);
  });
});
