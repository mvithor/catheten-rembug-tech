import { DataTypes, type ModelAttributeColumnOptions } from "sequelize";

// Tambahan migrasi 20261206000000-kapasitas-harian. Null berarti batas masak harian tidak dipakai.
export const KAPASITAS_MIN = 1;
export const KAPASITAS_MAKS = 10000;

export const kolomTambahanKapasitas = {
  accounts: { kapasitasBoxHarian: { type: DataTypes.INTEGER, allowNull: true } },
} satisfies Record<string, Record<string, ModelAttributeColumnOptions>>;
