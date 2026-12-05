import { DataTypes, type ModelAttributeColumnOptions } from "sequelize";

// Tambahan migrasi 20261206010000-konteks-balasan.
export const kolomTambahanKonteks = {
  // wamid pesan yang dibalas pemilik (context.id) untuk teks, suara, dan foto.
  inbox_messages: { konteksWaId: { type: DataTypes.STRING(255), allowNull: true } },
  // wamid kartu versi sebelumnya; diisi pemicu database setiap kali kartu_wa_id berganti.
  drafts: { kartuWaLama: { type: DataTypes.ARRAY(DataTypes.STRING(255)), allowNull: false, defaultValue: [] } },
} satisfies Record<string, Record<string, ModelAttributeColumnOptions>>;
