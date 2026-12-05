import { z } from "zod";
import { IdSchema, SatuanMenuSchema } from "./data";

export type JenisDrafUsaha = "ubah_pelanggan" | "ubah_menu";

export function jenisDrafUsaha(jenis: string): jenis is JenisDrafUsaha {
  return jenis === "ubah_pelanggan" || jenis === "ubah_menu";
}

const sasaran = { nama: z.string().nullable(), bukti: z.string().nullable() };
const harga = z.int().max(2_147_483_647);

export const IsianDataUsahaSchema = z.discriminatedUnion("aksi", [
  z.strictObject({ ...sasaran, aksi: z.literal("alamat"), nilai: z.string().nullable() }),
  z.strictObject({ ...sasaran, aksi: z.literal("telepon"), nilai: z.string().nullable() }),
  z.strictObject({ ...sasaran, aksi: z.literal("nama_lain"), nilai: z.string().nullable() }),
  z.strictObject({ ...sasaran, aksi: z.literal("harga"), nilai: harga.nullable() }),
  z.strictObject({ ...sasaran, aksi: z.literal("tambah"), harga: harga.nullable(), satuan: SatuanMenuSchema.nullable() }),
  z.strictObject({ ...sasaran, aksi: z.literal("nonaktif") }),
]);

export type IsianDataUsaha = z.infer<typeof IsianDataUsahaSchema>;

export function jenisIsianUsaha({ aksi }: Pick<IsianDataUsaha, "aksi">): JenisDrafUsaha {
  return aksi === "alamat" || aksi === "telepon" || aksi === "nama_lain" ? "ubah_pelanggan" : "ubah_menu";
}

// Hasil pemeriksaan program, disimpan bersama draf dan tidak termasuk dalam skema AI.
const milik = { id: IdSchema, nama: z.string() };
const teks = z.string();
export const PerubahanDataUsahaSchema = z.discriminatedUnion("aksi", [
  z.strictObject({ ...milik, aksi: z.literal("alamat"), lama: teks.nullable(), baru: teks }),
  z.strictObject({ ...milik, aksi: z.literal("telepon"), lama: teks.nullable(), baru: teks }),
  z.strictObject({ ...milik, aksi: z.literal("nama_lain"), lama: z.array(teks), baru: z.array(teks) }),
  z.strictObject({ ...milik, aksi: z.literal("harga"), lama: harga, baru: harga.min(1000), satuan: SatuanMenuSchema }),
  z.strictObject({ ...milik, aksi: z.literal("nonaktif"), lama: z.literal(true), baru: z.literal(false) }),
  z.strictObject({
    aksi: z.literal("tambah"),
    nama: teks,
    lama: z.null(),
    baru: z.strictObject({ harga: harga.min(1000), satuan: SatuanMenuSchema }),
  }),
]);

export type PerubahanDataUsaha = z.infer<typeof PerubahanDataUsahaSchema>;
