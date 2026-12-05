import { literal, type QueryInterface } from "sequelize";
import { KAPASITAS_MAKS, KAPASITAS_MIN, kolomTambahanKapasitas } from "../models/kolom-kapasitas";

// Batas masak per hari dalam box. Hanya untuk peringatan; tidak memblokir pesanan.
const tabel = { tableName: "accounts", schema: "public" };
const kolom = "kapasitas_box_harian";
const cek = "accounts_kapasitas_box_harian_cek";

export async function up(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    await db.addColumn(tabel, kolom, { ...kolomTambahanKapasitas.accounts.kapasitasBoxHarian }, { transaction });
    await db.addConstraint(tabel, {
      type: "check", name: cek, fields: [kolom],
      where: literal(`${kolom} IS NULL OR ${kolom} BETWEEN ${KAPASITAS_MIN} AND ${KAPASITAS_MAKS}`),
      transaction,
    });
  });
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    await db.removeConstraint(tabel, cek, { transaction });
    await db.removeColumn(tabel, kolom, { transaction });
  });
}
