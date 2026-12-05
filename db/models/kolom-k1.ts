import { DataTypes, literal, type ModelAttributeColumnOptions } from "sequelize";
import {
  CaraBayarSchema,
  CaraKirimSchema,
  JenisDrafSchema,
  JenisRiwayatPesananSchema,
  StatusDrafSchema,
  StatusPesananSchema,
  StatusPesanMasukSchema,
  SumberPesananSchema,
  SumberPesanMasukSchema,
  TipePesanMasukSchema,
} from "../../lib/kontrak/data";

function kolom(type: ModelAttributeColumnOptions["type"], allowNull = false): ModelAttributeColumnOptions {
  return { type, allowNull };
}

const uuid = kolom(DataTypes.UUID);
const uuidOpsional = kolom(DataTypes.UUID, true);
const teks = kolom(DataTypes.STRING);
const teksOpsional = kolom(DataTypes.STRING, true);
const teksPanjangOpsional = kolom(DataTypes.TEXT, true);
const angka = kolom(DataTypes.INTEGER);
const angkaOpsional = kolom(DataTypes.INTEGER, true);
const waktu = kolom(DataTypes.DATE);
const waktuOpsional = kolom(DataTypes.DATE, true);
const larik = { ...kolom(DataTypes.JSONB), defaultValue: [] };

const umum = {
  id: { ...uuid, primaryKey: true, defaultValue: literal("gen_random_uuid()") },
  createdAt: { ...waktu, defaultValue: literal("CURRENT_TIMESTAMP") },
  updatedAt: { ...waktu, defaultValue: literal("CURRENT_TIMESTAMP") },
};

// Definisi gerbang G1. Perubahan skema berikutnya memerlukan migrasi baru.
export const kolomTabel = {
  accounts: {
    ...umum,
    namaUsaha: teks,
    namaPemilik: teks,
    nomorWa: { ...kolom(DataTypes.STRING(20)), unique: true },
    kota: teksOpsional,
    demo: { ...kolom(DataTypes.BOOLEAN), defaultValue: false },
  },
  menu_items: {
    ...umum,
    accountId: uuid,
    nama: teks,
    alias: larik,
    harga: angka,
    satuan: teks,
    isi: teksPanjangOpsional,
    aktif: { ...kolom(DataTypes.BOOLEAN), defaultValue: true },
  },
  customers: {
    ...umum,
    accountId: uuid,
    nama: teks,
    namaLain: larik,
    telepon: teksOpsional,
    alamat: teksPanjangOpsional,
  },
  inbox_messages: {
    ...umum,
    accountId: uuid,
    eventId: { ...teks, unique: true },
    waMessageId: teksOpsional,
    sumber: kolom(DataTypes.ENUM(...SumberPesanMasukSchema.options)),
    tipe: kolom(DataTypes.ENUM(...TipePesanMasukSchema.options)),
    isi: teksPanjangOpsional,
    transkrip: teksPanjangOpsional,
    mediaUrl: teksPanjangOpsional,
    status: kolom(DataTypes.ENUM(...StatusPesanMasukSchema.options)),
    percobaan: { ...angka, defaultValue: 0 },
    galat: teksPanjangOpsional,
    diterimaPada: waktu,
    draftId: uuidOpsional,
  },
  drafts: {
    ...umum,
    accountId: uuid,
    jenis: kolom(DataTypes.ENUM(...JenisDrafSchema.options)),
    status: kolom(DataTypes.ENUM(...StatusDrafSchema.options)),
    data: kolom(DataTypes.JSONB),
    pemeriksaan: larik,
    pertanyaan: larik,
    orderId: uuidOpsional,
    kartuWaId: teksOpsional,
    disetujuiPada: waktuOpsional,
    ditolakPada: waktuOpsional,
    alasanTolak: teksOpsional,
  },
  orders: {
    ...umum,
    accountId: uuid,
    customerId: uuidOpsional,
    namaTampil: { ...teks, defaultValue: "Tanpa nama" },
    tanggalKirim: kolom(DataTypes.DATEONLY),
    jamKirim: kolom(DataTypes.TIME, true),
    cara: kolom(DataTypes.ENUM(...CaraKirimSchema.options), true),
    alamat: teksPanjangOpsional,
    status: kolom(DataTypes.ENUM(...StatusPesananSchema.options)),
    total: angka,
    sumber: kolom(DataTypes.ENUM(...SumberPesananSchema.options)),
    kutipan: kolom(DataTypes.JSONB, true),
    catatan: teksPanjangOpsional,
  },
  order_items: {
    ...umum,
    accountId: uuid,
    orderId: uuid,
    menuItemId: uuidOpsional,
    namaMenu: teks,
    jumlah: angka,
    hargaSatuan: angka,
  },
  order_events: {
    ...umum,
    accountId: uuid,
    orderId: uuid,
    draftId: uuidOpsional,
    jenis: kolom(DataTypes.ENUM(...JenisRiwayatPesananSchema.options)),
    keterangan: teks,
    sebelum: kolom(DataTypes.JSONB, true),
    sesudah: kolom(DataTypes.JSONB, true),
  },
  payments: {
    ...umum,
    accountId: uuid,
    orderId: uuid,
    jumlah: angka,
    cara: kolom(DataTypes.ENUM(...CaraBayarSchema.options), true),
    tanggal: kolom(DataTypes.DATEONLY),
    catatan: teksOpsional,
    draftId: uuidOpsional,
  },
  login_tokens: {
    ...umum,
    accountId: uuid,
    tokenHash: { ...teks, unique: true },
    berlakuSampai: waktu,
  },
  ai_calls: {
    ...umum,
    accountId: uuidOpsional,
    draftId: uuidOpsional,
    model: teks,
    tujuan: teks,
    latensiMs: angka,
    tokenMasuk: angkaOpsional,
    tokenKeluar: angkaOpsional,
    berhasil: kolom(DataTypes.BOOLEAN),
    galat: teksOpsional,
  },
} satisfies Record<string, Record<string, ModelAttributeColumnOptions>>;
