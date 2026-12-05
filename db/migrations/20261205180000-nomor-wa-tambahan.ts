import { literal, type ModelAttributeColumnOptions, type QueryInterface } from "sequelize";
import { kolomTabelNomor, kolomTambahanNomor } from "../models/kolom-nomor";

// Satu akun usaha dapat memiliki beberapa nomor WhatsApp (pemilik dan anggota tim).
// accounts.nomor_wa tetap ada sebagai nomor utama.
const tabel = (tableName: string) => ({ tableName, schema: "public" });

function snakeCase(kolom: string) {
  return kolom.replace(/[A-Z]/g, (huruf) => `_${huruf.toLowerCase()}`);
}

function kolomFisik(kolom: Record<string, ModelAttributeColumnOptions>) {
  return Object.fromEntries(Object.entries(kolom).map(([atribut, definisi]) => [snakeCase(atribut), { ...definisi }]));
}

export async function up(db: QueryInterface) {
  const sequelize = db.sequelize;
  await sequelize.transaction(async (transaction) => {
    await db.createTable(tabel("account_numbers"), kolomFisik(kolomTabelNomor.account_numbers), { transaction });
    await sequelize.query('ALTER TABLE "public"."account_numbers" ENABLE ROW LEVEL SECURITY', { transaction });
    await db.addConstraint(tabel("account_numbers"), {
      name: "account_numbers_account_fk",
      type: "foreign key",
      fields: ["account_id"],
      references: { table: tabel("accounts"), field: "id" },
      onDelete: "CASCADE",
      onUpdate: "NO ACTION",
      transaction,
    });
    await db.addConstraint(tabel("account_numbers"), {
      type: "check", name: "account_numbers_nomor_wa_cek", fields: ["nomor_wa"],
      where: literal("nomor_wa ~ '^62[0-9]+$'"), transaction,
    });
    await db.addIndex(tabel("account_numbers"), ["account_id"], { transaction });

    // Nomor utama yang sudah ada ikut terdaftar sebagai nomor akun.
    await sequelize.query(`
      INSERT INTO "public"."account_numbers" ("account_id", "nomor_wa", "label")
      SELECT "id", "nomor_wa", 'Pemilik' FROM "public"."accounts"
      ON CONFLICT ("nomor_wa") DO NOTHING
    `, { transaction });

    for (const [nama, kolom] of Object.entries(kolomTambahanNomor)) {
      for (const [atribut, definisi] of Object.entries(kolom)) {
        await db.addColumn(tabel(nama), snakeCase(atribut), { ...definisi }, { transaction });
      }
    }
    // Draf aktif dicari per akun dan nomor penerima kartu.
    await db.addIndex(tabel("drafts"), ["account_id", "nomor_wa", "status"], { transaction });
  });
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    await db.removeIndex(tabel("drafts"), ["account_id", "nomor_wa", "status"], { transaction });
    for (const [nama, kolom] of Object.entries(kolomTambahanNomor)) {
      for (const atribut of Object.keys(kolom)) {
        await db.removeColumn(tabel(nama), snakeCase(atribut), { transaction });
      }
    }
    await db.dropTable(tabel("account_numbers"), { transaction });
  });
}
