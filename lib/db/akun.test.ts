import { Op, Sequelize, type Model, type ModelStatic } from "sequelize";
import { describe, expect, it, vi } from "vitest";
import { siapkanModel } from "../../db/models";
import { cariAkunDenganNomor, tabelAkun } from "./akun";
import { opsiKoneksi } from "./koneksi";

function tabelUji(kunci: "id" | "accountId" = "accountId") {
  const model = {
    findOne: vi.fn(), findAll: vi.fn(), count: vi.fn(),
    create: vi.fn(), bulkCreate: vi.fn(), update: vi.fn(), destroy: vi.fn(),
  };
  type MenuUji = Model<{ id: string; accountId: string; nama: string }, { id?: string; accountId: string; nama: string }>;
  const modelUji = model as unknown as ModelStatic<MenuUji>;
  return { model, modelUji, tabel: tabelAkun(modelUji, "akun-a", kunci) };
}

describe("pembantu kueri per akun", () => {
  it("menggabungkan filter dengan AND pada setiap operasi baca dan hapus", () => {
    const { model, tabel } = tabelUji();
    const where = { [Op.or]: [{ accountId: "akun-b" }, { nama: "Paket A" }] };
    tabel.findOne({ where });
    tabel.findAll({ where });
    tabel.count({ where });
    tabel.destroy({ where });
    for (const kueri of [model.findOne, model.findAll, model.count, model.destroy]) {
      expect(kueri).toHaveBeenCalledExactlyOnceWith({ where: { [Op.and]: [{ accountId: "akun-a" }, where] } });
    }
  });

  it("menetapkan akun pada insert tunggal dan batch, termasuk jika data membawa kolom fisik", () => {
    const { model, tabel } = tabelUji();
    const data = { accountId: "akun-b", account_id: "akun-c", nama: "Paket A" };
    tabel.create(data);
    tabel.bulkCreate([data, data]);
    const milikAkun = { accountId: "akun-a", nama: "Paket A" };
    expect(model.create).toHaveBeenCalledExactlyOnceWith(milikAkun, undefined);
    expect(model.bulkCreate).toHaveBeenCalledExactlyOnceWith([milikAkun, milikAkun], undefined);
  });

  it("membuang perubahan kepemilikan saat update dan tetap memfilter baris", () => {
    const { model, tabel } = tabelUji();
    const data = { accountId: "akun-b", account_id: "akun-c", nama: "Baru" };
    tabel.update(data, { where: { accountId: "akun-b" } });
    expect(model.update).toHaveBeenCalledExactlyOnceWith({ nama: "Baru" }, {
      where: { [Op.and]: [{ accountId: "akun-a" }, { accountId: "akun-b" }] },
    });
  });

  it("T2 dan T3 memetakan versi kartu dan pesanan ke update Sequelize selain nilai bisnis", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      const { Draft, Order } = siapkanModel(sequelize);
      const update = vi.spyOn(sequelize.getQueryInterface(), "bulkUpdate").mockResolvedValue({});
      const id = "20000000-0000-4000-8000-000000000001";
      const akun = "10000000-0000-4000-8000-000000000001";
      const versi = new Date("2026-12-05T04:00:00.012Z");
      await tabelAkun(Draft, akun).update({ kartuWaId: null, updatedAt: versi }, { where: { id }, silent: true });
      await tabelAkun(Order, akun).update({ total: 700000, updatedAt: versi }, { where: { id }, silent: true });
      expect(update.mock.calls[0][1]).toEqual({ kartu_wa_id: null, updated_at: versi });
      expect(update.mock.calls[1][1]).toEqual({ total: 700000, updated_at: versi });
      for (const [, , where] of update.mock.calls) expect(where).toEqual({ [Op.and]: [{ account_id: akun }, { id }] });
    } finally {
      await sequelize.close();
    }
  });

  it("memakai id untuk accounts dan menolak akun kosong", () => {
    const { model, modelUji, tabel } = tabelUji("id");
    tabel.findOne();
    tabel.update({ id: "akun-b", nama: "Baru" }, {});
    expect(model.findOne).toHaveBeenCalledExactlyOnceWith({ where: { id: "akun-a" } });
    expect(model.update).toHaveBeenCalledExactlyOnceWith({ nama: "Baru" }, { where: { id: "akun-a" } });
    expect(() => tabelAkun(modelUji, "")).toThrow();
  });

  it("memfilter relasi bertingkat dan tetap mengizinkan relasi opsional", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      const { Order, OrderItem } = siapkanModel(sequelize);
      const pencarian = vi.spyOn(Order, "findAll").mockResolvedValue([]);
      await tabelAkun(Order, "akun-a").findAll({ include: [{
        association: "item",
        include: [{ association: "menu", where: { accountId: "akun-b" } }],
      }] });

      expect(pencarian).toHaveBeenCalledExactlyOnceWith({
        where: { accountId: "akun-a" },
        include: [expect.objectContaining({
          association: Order.associations.item,
          where: { accountId: "akun-a" },
          required: false,
          include: [expect.objectContaining({
            association: OrderItem.associations.menu,
            where: { [Op.and]: [{ accountId: "akun-a" }, { accountId: "akun-b" }] },
            required: true,
          })],
        })],
      });
    } finally {
      await sequelize.close();
    }
  });

  it("mencegah truncate lewat opsi hapus", () => {
    const { model, tabel } = tabelUji();
    const opsi = { where: { nama: "Paket A" }, truncate: true };
    tabel.destroy(opsi);
    expect(model.destroy).toHaveBeenCalledExactlyOnceWith({
      where: { [Op.and]: [{ accountId: "akun-a" }, opsi.where] },
    });
  });

  it("memuat relasi tanpa include bersarang melalui validasi Sequelize", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      const { Order } = siapkanModel(sequelize);
      const pilih = vi.spyOn(sequelize.getQueryInterface(), "select").mockResolvedValue([]);
      await expect(tabelAkun(Order, "akun-a").findAll({ include: [{ association: "item" }] })).resolves.toEqual([]);
      expect(pilih).toHaveBeenCalledTimes(1);
    } finally {
      await sequelize.close();
    }
  });

  it("mengabaikan nomor dengan format yang tidak terdaftar tanpa kueri", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      const model = siapkanModel(sequelize);
      const pencarian = vi.spyOn(model.Account, "findOne").mockResolvedValue(null);
      expect(await cariAkunDenganNomor("nomor-tidak-sah", model)).toBeNull();
      expect(pencarian).not.toHaveBeenCalled();
    } finally {
      await sequelize.close();
    }
  });

  it.each([
    ["nomor utama", "628000000001"],
    ["nomor tambahan anggota tim", "628000000002"],
  ])("mencari akun lewat %s dengan satu kueri yang mencakup account_numbers", async (_jenis, nomor) => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      const model = siapkanModel(sequelize);
      const sql: string[] = [];
      vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
        sql.push(perintah);
        return model.Account.build({ id: "akun-a", nomorWa: "628000000001" } as never, { raw: true });
      }) as never);
      const akun = await cariAkunDenganNomor(nomor, model);
      expect(akun?.getDataValue("id")).toBe("akun-a");
      expect(sql).toHaveLength(1);
      expect(sql[0]).toContain(`"nomor_wa" = '${nomor}'`);
      expect(sql[0]).toContain(
        `"id" IN (SELECT "account_id" FROM "public"."account_numbers" WHERE "nomor_wa" = '${nomor}')`,
      );
      expect(sql[0]).toMatch(/ OR /);
    } finally {
      await sequelize.close();
    }
  });

  it("memetakan nama fisik setiap atribut tanpa menukarnya dengan atribut bertipe sama", async () => {
    const sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
    try {
      for (const model of Object.values(siapkanModel(sequelize))) {
        for (const [atribut, definisi] of Object.entries(model.rawAttributes)) {
          const kolom = atribut.replace(/[A-Z]/g, (huruf) => `_${huruf.toLowerCase()}`);
          expect(definisi.field, `${model.name}.${atribut}`).toBe(kolom);
        }
      }
    } finally {
      await sequelize.close();
    }
  });
});
