import { z } from "zod";
import { CaraKirimSchema, JamSchema, JenisDrafSchema, StatusBayarSchema, TanggalSchema } from "./data";

export const IntentSchema = JenisDrafSchema.or(z.literal("bukan_pesanan"));
export const BagianHariSchema = z.enum(["pagi", "siang", "sore", "malam"]);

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
  }),
  ragu: z.array(z.strictObject({
    kolom: z.string(),
    alasan: z.string(),
  })),
  pertanyaan: z.array(z.string()),
});

export type Intent = z.infer<typeof IntentSchema>;
export type BagianHari = z.infer<typeof BagianHariSchema>;
export type EkstraksiV1 = z.infer<typeof EkstraksiV1Schema>;
