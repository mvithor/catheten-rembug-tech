// Bentuk jawaban pertanyaan pemilik: data saja. Kalimatnya dirangkai lib/wa/teks-jawab.ts.
import type { Draf, HariIni, Pelanggan, Penjualan, PesananRingkas, Menu, TopikTanya } from "@/lib/kontrak";
import type { SaringTanya } from "./formulir";

export const MAKS_HASIL_TANYA = 5;

export type Subjek = "pesanan" | "pelanggan" | "menu";

export type IsiJawaban =
  | { jenis: "tidak_ada"; subjek: Subjek; nama: string; saran: string[] }
  | { jenis: "pilih"; subjek: Subjek; nama: string; pilihan: string[] }
  /** `totalSisa` hanya diisi bila pertanyaannya menyaring yang belum dibayar. */
  | { jenis: "pesanan"; saring: SaringTanya; pesanan: PesananRingkas[]; total: number; totalSisa: number | null }
  | { jenis: "belum_bayar"; saring: SaringTanya; pesanan: PesananRingkas[]; total: number; totalSisa: number }
  /** `teks` kosong bila tidak ada yang perlu ditagih. */
  | {
    jenis: "tagihan"; nama: string; dari: string | null; sampai: string | null;
    pesanan: PesananRingkas[]; total: number; totalSisa: number; teks: string[];
  }
  | { jenis: "jadwal"; tanggal: string; pesanan: PesananRingkas[]; total: number; totalBox: number }
  | { jenis: "daftar_masak"; tanggal: string; perHari: boolean; daftar: HariIni["daftarMasak"]; totalBox: number }
  /**
   * `jumlah` menurut tanggal bayar. `kiriman` menurut tanggal kirim, sama dengan halaman Hari ini;
   * null bila yang ditanyakan beberapa hari.
   */
  | {
    jenis: "uang_masuk"; dari: string; sampai: string; hariIni: boolean;
    kiriman: HariIni["pembayaran"] | null; jumlah: number; dariBatal: number;
    pembayaran: { nama: string; jumlah: number }[]; total: number;
  }
  | { jenis: "penjualan"; bulan: string; sebagian: boolean; topik: TopikTanya | null; data: Penjualan }
  | { jenis: "pelanggan"; topik: TopikTanya | null; pelanggan: Pelanggan }
  | { jenis: "daftar_pelanggan"; pelanggan: Pelanggan[]; total: number }
  /** `diminta` null: daftar semua menu aktif. */
  | { jenis: "menu"; diminta: string | null; menu: Menu[] }
  | { jenis: "belum_dicek"; draf: Draf[] }
  | {
    jenis: "riwayat"; nama: string | null; total: number;
    riwayat: { keterangan: string; waktu: string; tanggalKirim: string | null }[];
  }
  | { jenis: "excel"; dari: string | null; sampai: string | null };

/** `tujuan` adalah halaman web terkait untuk tautan masuk. */
export type Jawaban = IsiJawaban & { tujuan: string };
