// Pelanggan, menu, dan pengaturan tanpa database: SQL asli Sequelize, jawaban tiruan.
import { Sequelize, UniqueConstraintError } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { DaftarMenuSchema, DaftarPelangganSchema, PengaturanSchema } from "@/lib/kontrak";
import { opsiKoneksi } from "@/lib/db/koneksi";
import { daftarMenu, tambahMenu, ubahMenu } from "./menu";
import { daftarPelanggan, ubahPelanggan } from "./pelanggan";
import { ambilPengaturan, ubahPengaturan } from "./pengaturan";

const akun = "10000000-0000-4000-8000-000000000000";
const nomorFiktif = "628000000000";
const uuid = (awalan: number, nomor: number) => `${awalan}0000000-0000-4000-8000-${String(nomor).padStart(12, "0")}`;

let sequelize: Sequelize;
afterEach(async () => {
  vi.unstubAllEnvs();
  await sequelize.close();
});

function dbUji(banyak: number, ada = true) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, Customer, MenuItem, Account } = model;
  const nomor = Array.from({ length: banyak }, (_, urutan) => urutan + 1);
  const sql: string[] = [];

  const pelanggan = () => nomor.map((n) => Customer.build({
    id: uuid(4, n), nama: `Pelanggan ${String(n).padStart(2, "0")}`, namaLain: [`Langganan ${n}`], telepon: null, alamat: null,
  } as never, { raw: true }));
  const pesanan = () => nomor.map((n) => Order.build({
    id: uuid(2, n), customerId: uuid(4, n), namaTampil: `Pelanggan ${n}`, tanggalKirim: "2026-12-06", jamKirim: null,
    cara: null, alamat: null, status: "aktif", total: 100000, sumber: "chat", item: [],
  } as never, { raw: true, include: [{ association: Order.associations.item }] }));
  const menu = () => MenuItem.build({
    id: uuid(1, 1), nama: "Paket A", harga: 35000, satuan: "box", alias: [], isi: null, aktif: true,
  } as never, { raw: true });

  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string | { query: string }) => {
    const teks = typeof perintah === "string" ? perintah : perintah.query;
    sql.push(teks);
    if (teks.startsWith("INSERT")) throw new UniqueConstraintError({});
    if (teks.startsWith("UPDATE")) return 1;
    if (teks.includes("SUM(")) return nomor.map((n) => ({ orderId: uuid(2, n), dibayar: "40000" }));
    if (teks.includes('FROM "public"."orders"')) return pesanan();
    if (teks.includes('FROM "public"."customers"')) return teks.includes('"Customer"."id" =') ? ada ? pelanggan()[0] : null : pelanggan();
    if (teks.includes('FROM "public"."menu_items"')) return teks.includes('"MenuItem"."id" =') ? ada ? menu() : null : [menu()];
    return Account.build({ namaUsaha: "Dapur Bu Sari", namaPemilik: "Bu Sari", kota: "Sleman", demo: true, nomorWa: nomorFiktif } as never, { raw: true });
  }) as never);

  return { model, sql };
}

describe("pelanggan", () => {
  it.each([1, 50])("daftar %i pelanggan: empat kueri milik akun", async (banyak) => {
    const { model, sql } = dbUji(banyak);
    const hasil = DaftarPelangganSchema.parse({ baris: await daftarPelanggan(akun, undefined, model) });
    expect(sql).toHaveLength(4);
    for (const perintah of sql) expect(perintah).toContain(`'${akun}'`);
    expect(hasil.baris).toHaveLength(banyak);
    expect(hasil.baris[0]).toMatchObject({ namaLain: ["Langganan 1"], pesanan: 1, nilai: 100000, belumLunas: 60000 });
  });

  it("mengembalikan nama lain pada baris hasil perubahan", async () => {
    const { model } = dbUji(1);
    expect(await ubahPelanggan(akun, uuid(4, 1), { alamat: "Balai" }, model))
      .toMatchObject({ namaLain: ["Langganan 1"] });
  });

  it("mencari lewat nama lain, dan menjawab 404 untuk pelanggan akun lain", async () => {
    const { model, sql } = dbUji(3, false);
    expect((await daftarPelanggan(akun, "langganan 2", model)).map(({ nama }) => nama)).toEqual(["Pelanggan 02"]);
    await expect(ubahPelanggan(akun, uuid(4, 9), { alamat: "Balai" }, model)).rejects.toMatchObject({ status: 404 });
    expect(sql.find((perintah) => perintah.startsWith("UPDATE"))).toContain('"account_id"');
  });
});

describe("menu", () => {
  const isian = { nama: "Paket A", harga: 35000, satuan: "box" as const, alias: ["pkt a"], aktif: true };

  it("membaca daftar sesuai kontrak dan mengubah dengan filter akun", async () => {
    const { model, sql } = dbUji(1);
    DaftarMenuSchema.parse({ baris: await daftarMenu(akun, model) });
    await ubahMenu(akun, uuid(1, 1), isian, model);
    expect(sql).toHaveLength(3);
    expect(sql[1]).toMatch(/^UPDATE/);
    expect(sql[1]).not.toContain('"isi"');
  });

  it("menjawab 409 untuk nama ganda, 404 untuk menu asing, 400 untuk harga di luar batas", async () => {
    const { model } = dbUji(1, false);
    await expect(tambahMenu(akun, isian, model)).rejects.toMatchObject({ status: 409, galat: "nama_menu_dipakai" });
    await expect(ubahMenu(akun, uuid(1, 9), isian, model)).rejects.toMatchObject({ status: 404 });
    await expect(tambahMenu(akun, { ...isian, harga: 3_000_000_000 }, model)).rejects.toMatchObject({ status: 400 });
  });
});

describe("pengaturan", () => {
  it("memberi profil, nomor publik, dan status sambungan dengan nomor pemilik tersamar", async () => {
    const { model, sql } = dbUji(1);
    vi.stubEnv("KIRIMDEV_API_KEY", "");
    vi.stubEnv("CATHETEN_WA_NUMBER", " ");
    const awal = await ambilPengaturan(akun, model);
    expect(awal).toMatchObject({
      akunDemo: true, demo: true, nomorCatheten: null, nomorPemilik: "0800-xxxx-x000", sambungan: { whatsapp: false },
    });
    expect(JSON.stringify(awal)).not.toContain(nomorFiktif);
    vi.stubEnv("CATHETEN_WA_NUMBER", nomorFiktif);
    for (const nama of ["KIRIMDEV_API_KEY", "KIRIMDEV_PHONE_NUMBER_ID", "KIRIMDEV_WEBHOOK_SECRET"]) {
      vi.stubEnv(nama, "rahasia-uji");
    }
    const hasil = PengaturanSchema.parse(
      await ubahPengaturan(akun, { namaUsaha: "Dapur", namaPemilik: "Bu Sari", kota: " " }, model),
    );
    expect(hasil).toMatchObject({
      akunDemo: true, nomorCatheten: nomorFiktif, nomorPemilik: "0800-xxxx-x000", sambungan: { whatsapp: true },
    });
    expect(JSON.stringify(hasil)).not.toContain("rahasia");
    for (const perintah of sql) expect(perintah).toMatch(/SELECT|UPDATE/);
    expect(sql).toHaveLength(3);
  });

  it("menyebut WhatsApp belum tersambung bila nomor CATHETEN belum dipasang", async () => {
    const { model } = dbUji(1);
    for (const nama of ["KIRIMDEV_API_KEY", "KIRIMDEV_PHONE_NUMBER_ID", "KIRIMDEV_WEBHOOK_SECRET"]) {
      vi.stubEnv(nama, "rahasia-uji");
    }
    vi.stubEnv("CATHETEN_WA_NUMBER", " ");
    expect(await ambilPengaturan(akun, model)).toMatchObject({ nomorCatheten: null, sambungan: { whatsapp: false } });
  });
});
