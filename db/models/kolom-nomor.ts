import { DataTypes, literal, type ModelAttributeColumnOptions } from "sequelize";

// Tambahan migrasi 20261205180000-nomor-wa-tambahan. Definisi G1 di kolom-k1 tidak diubah,
// supaya migrasi pertama tetap membuat skema yang sama.
const nomor = { type: DataTypes.STRING(20), allowNull: false } satisfies ModelAttributeColumnOptions;
const nomorOpsional = { type: DataTypes.STRING(20), allowNull: true } satisfies ModelAttributeColumnOptions;
const waktu = { type: DataTypes.DATE, allowNull: false, defaultValue: literal("CURRENT_TIMESTAMP") };

export const kolomTabelNomor = {
  account_numbers: {
    id: { type: DataTypes.UUID, allowNull: false, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
    createdAt: waktu,
    updatedAt: waktu,
    accountId: { type: DataTypes.UUID, allowNull: false },
    nomorWa: { ...nomor, unique: true },
    label: { type: DataTypes.STRING, allowNull: true },
  },
} satisfies Record<string, Record<string, ModelAttributeColumnOptions>>;

/** Kolom baru pada tabel G1. */
export const kolomTambahanNomor = {
  // Nomor penerima kartu: jawaban dan "ya" teks hanya menaut ke draf milik nomor yang sama.
  drafts: { nomorWa: nomorOpsional },
  // Nomor pengirim pesan: semua balasan bot dikirim ke nomor ini.
  inbox_messages: { nomorPengirim: nomorOpsional },
} satisfies Record<string, Record<string, ModelAttributeColumnOptions>>;
