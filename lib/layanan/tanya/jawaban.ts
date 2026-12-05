// Bentuk jawaban pertanyaan pemilik: data saja. Kalimatnya dirangkai lib/wa/teks-jawab.ts.
import type { Draf, HariIni, Pelanggan, Penjualan, PesananRingkas, Menu, TopikTanya } from "@/lib/kontrak";
import type { SatuanKapasitas } from "@/lib/periksa/kapasitas";
import type { SaringTanya } from "./formulir";

export const MAKS_HASIL_TANYA = 5;

export type Subjek = "pesanan" | "pelanggan" | "menu";

export type IsiJawaban =
  | { jenis: "tidak_ada"; subjek: Subjek; nama: string; saran: string[] }
  /** `senama`: nama saja tidak cukup untuk memilih. */
  | { jenis: "pilih"; subjek: Subjek; nama: string; pilihan: string[]; senama: boolean }
  /** `totalSisa` hanya diisi bila pertanyaannya menyaring yang belum dibayar. */
  | { jenis: "pesanan"; saring: SaringTanya; pesanan: PesananRingkas[]; total: number; totalSisa: number | null }
  | { jenis: "belum_bayar"; saring: SaringTanya; pesanan: PesananRingkas[]; total: number; totalSisa: number }
  /** `teks` kosong bila tidak ada yang perlu ditagih. */
  | {
    jenis: "tagihan"; nama: string; menu: string | null; dari: string | null; sampai: string | null;
    pesanan: PesananRingkas[]; total: number; totalSisa: number; teks: string[];
  }
  /** Dengan `menu`, `totalBox` hanya box menu itu. `kapasitas` null bila tidak dipakai atau disaring menu. */
  | {
    jenis: "jadwal"; tanggal: string; menu: string | null; pesanan: PesananRingkas[]; total: number; totalBox: number;
    kapasitas?: number | null; kapasitasSatuan?: SatuanKapasitas;
  }
  | {
    jenis: "daftar_masak"; tanggal: string; perHari: boolean; menu: string | null;
    daftar: HariIni["daftarMasak"]; totalBox: number; kapasitas?: number | null; kapasitasSatuan?: SatuanKapasitas;
  }
  /**
   * `jumlah` menurut tanggal bayar. `kiriman` menurut tanggal kirim, sama dengan halaman Hari ini;
   * null bila yang ditanyakan beberapa hari.
   */
  | {
    jenis: "uang_masuk"; dari: string | null; sampai: string; hariIni: boolean;
    kiriman: HariIni["pembayaran"] | null; jumlah: number; dariBatal: number;
    pembayaran: { nama: string; jumlah: number }[]; total: number;
  }
  /**
   * `rentang`: "lintas" bila yang diminta melewati bulan yang ditampilkan, "sebagian" bila tidak
   * sebulan penuh. `menu` diisi bila pertanyaannya menyebut menu, yang belum bisa disaring.
   */
  | {
    jenis: "penjualan"; bulan: string; nama: string | null; menu: string | null;
    rentang: "lintas" | "sebagian" | null; topik: TopikTanya | null; data: Penjualan;
  }
  /** `sepanjangWaktu`: tanggal disebut, tetapi angka pelanggan mencakup semua waktu. */
  | { jenis: "pelanggan"; topik: TopikTanya | null; sepanjangWaktu: boolean; pelanggan: Pelanggan }
  | { jenis: "daftar_pelanggan"; pelanggan: Pelanggan[]; total: number }
  /** `diminta` null: daftar semua menu aktif. */
  | { jenis: "menu"; diminta: string | null; menu: Menu[] }
  /** `tanpaTanggal`: draf di luar saringan tanggal karena tanggal kirimnya belum ada. */
  | { jenis: "belum_dicek"; dari: string | null; sampai: string | null; draf: Draf[]; tanpaTanggal: number }
  | {
    jenis: "riwayat"; nama: string | null; total: number; tanggalDiabaikan: boolean;
    riwayat: { keterangan: string; waktu: string; tanggalKirim: string | null }[];
  }
  | { jenis: "excel"; dari: string | null; sampai: string | null }
  | { jenis: "ubah_di_web" }
  | { jenis: "pesanan_batal" };

/** `tujuan` adalah halaman web terkait untuk tautan masuk. */
export type Jawaban = IsiJawaban & { tujuan: string };
