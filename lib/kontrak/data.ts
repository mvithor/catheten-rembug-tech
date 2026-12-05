import { z } from "zod";

export const SumberPesanMasukSchema = z.enum(["whatsapp", "web"]);
export const TipePesanMasukSchema = z.enum(["teks", "suara", "foto", "tombol"]);
export const StatusPesanMasukSchema = z.enum(["baru", "diproses", "selesai", "gagal"]);
export const JENIS_DRAF_K1 = ["pesanan_baru", "ubah", "batal", "info_bayar"] as const;
export const JenisDrafSchema = z.enum([...JENIS_DRAF_K1, "ubah_pelanggan", "ubah_menu", "selesai"]);
export const StatusDrafSchema = z.enum(["menunggu", "disetujui", "ditolak", "digantikan"]);
export const CaraKirimSchema = z.enum(["diantar", "diambil"]);
export const StatusPesananSchema = z.enum(["aktif", "selesai", "batal"]);
/** Keterangan riwayat saat pesanan ditandai selesai. Riwayatnya berjenis "ubah" (enum order_events tetap). */
export const KETERANGAN_SELESAI = "Pesanan ditandai selesai.";
export const SumberPesananSchema = z.enum(["chat", "suara", "foto", "web"]);
export const StatusBayarSchema = z.enum(["belum_bayar", "dp", "lunas"]);
export const JenisRiwayatPesananSchema = z.enum(["dibuat", "ubah", "bayar", "batal"]);
export const CaraBayarSchema = z.enum(["tunai", "transfer", "qris"]);
export const SatuanMenuSchema = z.enum(["box", "porsi", "dus"]);
export const TujuanAiSchema = z.enum(["ekstraksi", "uji"]);

export type SumberPesanMasuk = z.infer<typeof SumberPesanMasukSchema>;
export type TipePesanMasuk = z.infer<typeof TipePesanMasukSchema>;
export type StatusPesanMasuk = z.infer<typeof StatusPesanMasukSchema>;
export type JenisDraf = z.infer<typeof JenisDrafSchema>;
export type StatusDraf = z.infer<typeof StatusDrafSchema>;
export type CaraKirim = z.infer<typeof CaraKirimSchema>;
export type StatusPesanan = z.infer<typeof StatusPesananSchema>;
export type SumberPesanan = z.infer<typeof SumberPesananSchema>;
export type StatusBayar = z.infer<typeof StatusBayarSchema>;
export type JenisRiwayatPesanan = z.infer<typeof JenisRiwayatPesananSchema>;
export type CaraBayar = z.infer<typeof CaraBayarSchema>;
export type SatuanMenu = z.infer<typeof SatuanMenuSchema>;
export type TujuanAi = z.infer<typeof TujuanAiSchema>;

export const IdSchema = z.uuid();
export const TanggalSchema = z.iso.date();
export const JamSchema = z.iso.time({ precision: -1 });
export const WaktuSchema = z.iso.datetime({ offset: true });
