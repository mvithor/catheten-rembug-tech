import { z } from "zod";
import { CaraKirimSchema, JamSchema, JenisDrafSchema, StatusBayarSchema, TanggalSchema } from "./data";
import { TanyaPesananSchema } from "./tanya";
import { IsianDataUsahaSchema, PerubahanDataUsahaSchema, jenisDrafUsaha, jenisIsianUsaha } from "./data-usaha";

export * from "./tanya";
export * from "./data-usaha";

export const IntentSchema = JenisDrafSchema.or(z.enum(["bukan_pesanan", "tanya_pesanan"]));
export const BagianHariSchema = z.enum(["pagi", "siang", "sore", "malam"]);
export const EkstraksiV1Schema = z.strictObject({
  versi: z.literal("1"),
  transkrip: z.string().nullable(),
  intent: IntentSchema,
  menjawab_draf: z.boolean(),
  pelanggan: z.strictObject({
    nama: z.string().nullable(),
    bukti: z.string().nullable(),
    /** Dipilih pemilik saat nama cocok pelanggan lama tetapi alamat/telepon berbeda. */
    pilihan: z.enum(["sama", "baru"]).optional(),
  }),
  item: z.array(z.strictObject({
    menu: z.string().nullable(),
    teks: z.string().nullable(),
    jumlah: z.int().nullable(),
    selisih: z.int().nullable(),
    harga_satuan: z.int().min(0).max(2_147_483_647).nullable().optional(),
    bukti_harga: z.string().nullable().optional(),
    /** Disetel program: harga diisi pemilik di web. Hanya berlaku pada draf tersimpan. */
    harga_manual: z.boolean().optional(),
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
    /** Disetel program bila pesan perubahan menyebut pembayaran tambahan. */
    tambahan: z.boolean().optional(),
  }),
  ragu: z.array(z.strictObject({
    kolom: z.string(),
    alasan: z.string(),
  })),
  pertanyaan: z.array(z.string()),
  /** Hanya untuk intent "tanya_pesanan". Opsional agar data draf lama tetap sah. */
  tanya: TanyaPesananSchema.nullable().optional(),
  perubahan_usaha: IsianDataUsahaSchema.nullable().optional(),
  /** True bila SATU pesan memuat beberapa pesanan yang berdiri sendiri. Program lalu meminta dikirim satu per satu. */
  banyak_pesanan: z.boolean().optional(),
}).refine(({ intent, tanya }) => intent !== "tanya_pesanan" || Boolean(tanya), {
  path: ["tanya"], error: "Intent tanya_pesanan wajib berisi tanya.",
}).refine(({ intent, perubahan_usaha }) => perubahan_usaha
  ? intent === jenisIsianUsaha(perubahan_usaha)
  : !jenisDrafUsaha(intent), {
  path: ["perubahan_usaha"], error: "Isian perubahan usaha harus sesuai dengan intent.",
});

export const DataDrafSchema = EkstraksiV1Schema.safeExtend({
  perubahanUsaha: PerubahanDataUsahaSchema.optional(),
  menuDiperbarui: z.uuid().optional(),
});

export type Intent = z.infer<typeof IntentSchema>;
export type BagianHari = z.infer<typeof BagianHariSchema>;
export type EkstraksiV1 = z.infer<typeof EkstraksiV1Schema>;
export type DataDraf = z.infer<typeof DataDrafSchema>;
