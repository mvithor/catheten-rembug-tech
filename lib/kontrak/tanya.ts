// "Tanya ke bot" (Spek 12, gelombang 1). Formulir pertanyaan pemilik: AI hanya mengisi ini.
// Program yang mencari lewat lib/layanan dan menjawab dengan templat.
import { z } from "zod";
import { StatusBayarSchema, TanggalSchema } from "./data";

export const JenisTanyaSchema = z.enum([
  "pesanan", "jadwal", "daftar_masak", "uang_masuk", "tagihan", "penjualan",
  "pelanggan", "menu", "belum_dicek", "riwayat", "excel",
  /** Permintaan ubah yang belum didukung lewat chat. */
  "ubah_di_web",
]);
/** "belum_lunas" mencakup belum bayar dan DP. */
export const StatusBayarTanyaSchema = z.enum([...StatusBayarSchema.options, "belum_lunas"]);
export const TopikTanyaSchema = z.enum([
  "isi", "bayar", "jadwal", "alamat", "menu_terlaris", "pelanggan_terbesar",
  /** Ditanya untung atau laba, atau tentang pesanan yang dibatalkan. */
  "laba", "batal",
  /** Hanya untuk "ubah_di_web". */
  "ubah_menu", "ubah_pelanggan", "hapus",
]);

export const TanyaPesananSchema = z.strictObject({
  jenis: JenisTanyaSchema,
  /** Nama pelanggan yang disebut. */
  nama: z.string().nullable(),
  tanggal_dari: TanggalSchema.nullable(),
  tanggal_sampai: TanggalSchema.nullable(),
  status_bayar: StatusBayarTanyaSchema.nullable(),
  topik: TopikTanyaSchema.nullable(),
  /** Nama menu yang disebut. */
  menu: z.string().nullable(),
});

export type JenisTanya = z.infer<typeof JenisTanyaSchema>;
export type StatusBayarTanya = z.infer<typeof StatusBayarTanyaSchema>;
export type TopikTanya = z.infer<typeof TopikTanyaSchema>;
export type TanyaPesanan = z.infer<typeof TanyaPesananSchema>;
