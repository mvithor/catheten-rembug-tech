import { z } from "zod";
import { CaraKirimSchema, JamSchema, JenisDrafSchema, StatusBayarSchema, TanggalSchema } from "./data";

export const IntentSchema = JenisDrafSchema.or(z.enum(["bukan_pesanan", "tanya_pesanan"]));
export const BagianHariSchema = z.enum(["pagi", "siang", "sore", "malam"]);
/** "belum_lunas" mencakup belum bayar dan DP. */
export const StatusBayarTanyaSchema = z.enum([...StatusBayarSchema.options, "belum_lunas"]);
export const TopikTanyaSchema = z.enum(["isi", "bayar", "jadwal"]);

/** Formulir pencarian dari pertanyaan pemilik. AI hanya mengisi ini; program yang mencari dan menjawab. */
export const TanyaPesananSchema = z.strictObject({
  nama: z.string().nullable(),
  tanggal_dari: TanggalSchema.nullable(),
  tanggal_sampai: TanggalSchema.nullable(),
  status_bayar: StatusBayarTanyaSchema.nullable(),
  topik: TopikTanyaSchema.nullable(),
});

export const EkstraksiV1Schema = z.strictObject({
  versi: z.literal("1"),
  transkrip: z.string().nullable(),
  intent: IntentSchema,
  menjawab_draf: z.boolean(),
  pelanggan: z.strictObject({
    nama: z.string().nullable(),
    bukti: z.string().nullable(),
  }),
  item: z.array(z.strictObject({
    menu: z.string().nullable(),
    teks: z.string().nullable(),
    jumlah: z.int().nullable(),
    selisih: z.int().nullable(),
    harga_satuan: z.int().min(0).max(2_147_483_647).nullable().optional(),
    bukti_harga: z.string().nullable().optional(),
    bukti: z.string().nullable(),
  })),
  kirim: z.strictObject({
    tanggal: TanggalSchema.nullable(),
    frasa_tanggal: z.string().nullable(),
    jam: JamSchema.nullable(),
    bagian_hari: BagianHariSchema.nullable(),
    cara: CaraKirimSchema.nullable(),
    alamat: z.string().nullable(),
    bukti: z.string().nullable(),
  }),
  bayar: z.strictObject({
    status: StatusBayarSchema.nullable(),
    nominal: z.int().nullable(),
    bukti: z.string().nullable(),
    /** Disetel program saat pesan lengkap diubah menjadi revisi pesanan tercatat. */
    kumulatif: z.boolean().optional(),
  }),
  ragu: z.array(z.strictObject({
    kolom: z.string(),
    alasan: z.string(),
  })),
  pertanyaan: z.array(z.string()),
  /** Hanya untuk intent "tanya_pesanan". Opsional agar data draf lama tetap sah. */
  tanya: TanyaPesananSchema.nullable().optional(),
});

export type Intent = z.infer<typeof IntentSchema>;
export type BagianHari = z.infer<typeof BagianHariSchema>;
export type StatusBayarTanya = z.infer<typeof StatusBayarTanyaSchema>;
export type TopikTanya = z.infer<typeof TopikTanyaSchema>;
export type TanyaPesanan = z.infer<typeof TanyaPesananSchema>;
export type EkstraksiV1 = z.infer<typeof EkstraksiV1Schema>;
