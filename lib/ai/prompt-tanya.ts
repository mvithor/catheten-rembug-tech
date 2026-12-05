// Bagian prompt untuk pertanyaan pemilik (Spek 12, gelombang 1). AI hanya mengisi formulir `tanya`.
import { formatTanggal } from "@/lib/format";
import type { TanyaPesanan } from "@/lib/kontrak";

export const ATURAN_TANYA = `- Pemilik bertanya atau meminta melihat data usaha yang sudah tercatat: intent "tanya_pesanan". Isi hanya \`tanya\`, jangan menjawab; kolom lain null atau kosong dan \`pertanyaan\` kosong. Intent lain: \`tanya\` null. Memesan, mengubah atau membatalkan sebuah pesanan, atau memberi kabar sudah membayar BUKAN "tanya_pesanan".
- Mengubah harga atau menu, mengubah data pelanggan (nama atau nomor telepon pelanggan), atau menghapus banyak data sekaligus belum bisa lewat chat: intent tetap "tanya_pesanan" (bukan "ubah" atau "batal"), jenis "ubah_di_web", topik "ubah_menu", "ubah_pelanggan", atau "hapus". Mengganti jumlah, jadwal, atau alamat kirim sebuah pesanan tetap "ubah".
- \`tanya.jenis\`: "pesanan" (isi pesanan seseorang atau suatu tanggal, sudah bayar atau belum), "jadwal" (jadwal atau kiriman suatu hari), "daftar_masak" (apa yang harus dimasak), "uang_masuk" (pembayaran yang diterima), "tagihan" (siapa yang belum bayar, tagihan seseorang), "penjualan" (omzet atau penjualan, menu terlaris, pelanggan terbesar), "pelanggan" (data pelanggan: sudah pesan berapa kali, alamat, nomor), "menu" (daftar menu atau harga), "belum_dicek" (yang belum dicek atau disetujui), "riwayat" (riwayat atau perubahan pesanan), "excel" (minta berkas Excel atau unduhan), "ubah_di_web" (permintaan ubah di atas).
- \`tanya.nama\` nama pelanggan yang disebut, apa adanya. \`tanya.menu\` nama menu yang disebut, juga bila pertanyaan pesanan, jadwal, atau belum bayar menyebut menu; nama menu jangan diisikan ke \`tanya.nama\`. Yang tidak disebut null.
- \`tanya.tanggal_dari\` dan \`tanya.tanggal_sampai\` diisi hanya bila waktunya disebut ("kemarin", "besok", atau satu hari: keduanya tanggal itu; "mulai" atau "sejak" suatu hari: hanya \`tanggal_dari\`; "sampai" suatu hari: hanya \`tanggal_sampai\`; "minggu ini": Senin sampai Minggu; "bulan ini" atau nama bulan: tanggal 1 sampai hari terakhir bulan itu).
- \`tanya.status_bayar\` hanya bila pertanyaannya menyaring: "belum bayar" atau "belum lunas" = "belum_lunas", "belum DP sama sekali" = "belum_bayar", "sudah lunas" = "lunas".
- \`tanya.topik\`: "isi", "bayar", "jadwal", "alamat", "menu_terlaris", "pelanggan_terbesar", atau null. Ditanya untung, laba, atau rugi: jenis "penjualan", topik "laba". Ditanya pesanan yang sudah dibatalkan: jenis "pesanan", topik "batal".`;

type ContohTanya = { diterima: string; isi: string; tanya: TanyaPesanan };

const isian = (jenis: TanyaPesanan["jenis"], ubahan: Partial<TanyaPesanan> = {}): TanyaPesanan => ({
  jenis, nama: null, tanggal_dari: null, tanggal_sampai: null, status_bayar: null, topik: null, menu: null, ...ubahan,
});
const hari = (tanggal: string) => ({ tanggal_dari: tanggal, tanggal_sampai: tanggal });

/** Contoh pertanyaan pemilik. Terpisah dari contoh-prompt.jsonl yang dijaga sama persis. */
export const CONTOH_TANYA: ContohTanya[] = [
  { diterima: "2026-12-05", isi: "Bu Rina kemarin pesan apa? sudah DP belum?", tanya: isian("pesanan", { nama: "Bu Rina", ...hari("2026-12-04"), topik: "isi" }) },
  { diterima: "2026-12-10", isi: "pesanan Sabtu apa saja?", tanya: isian("pesanan", { ...hari("2026-12-12"), topik: "isi" }) },
  { diterima: "2026-12-05", isi: "besok ada kiriman apa?", tanya: isian("jadwal", { ...hari("2026-12-06"), topik: "jadwal" }) },
  { diterima: "2026-12-05", isi: "besok masak apa saja?", tanya: isian("daftar_masak", hari("2026-12-06")) },
  { diterima: "2026-12-05", isi: "uang masuk hari ini?", tanya: isian("uang_masuk", { ...hari("2026-12-05"), topik: "bayar" }) },
  { diterima: "2026-12-05", isi: "siapa yang belum bayar minggu ini?", tanya: isian("tagihan", { tanggal_dari: "2026-11-30", tanggal_sampai: "2026-12-06", status_bayar: "belum_lunas", topik: "bayar" }) },
  { diterima: "2026-12-05", isi: "tagihan Bu Rina", tanya: isian("tagihan", { nama: "Bu Rina", topik: "bayar" }) },
  { diterima: "2026-12-05", isi: "penjualan bulan ini?", tanya: isian("penjualan", { tanggal_dari: "2026-12-01", tanggal_sampai: "2026-12-31" }) },
  { diterima: "2026-12-05", isi: "menu terlaris?", tanya: isian("penjualan", { topik: "menu_terlaris" }) },
  { diterima: "2026-12-05", isi: "pelanggan terbesar?", tanya: isian("penjualan", { topik: "pelanggan_terbesar" }) },
  { diterima: "2026-12-05", isi: "Bu Rina sudah pesan berapa kali?", tanya: isian("pelanggan", { nama: "Bu Rina" }) },
  { diterima: "2026-12-05", isi: "alamat Bu Rina?", tanya: isian("pelanggan", { nama: "Bu Rina", topik: "alamat" }) },
  { diterima: "2026-12-05", isi: "harga Paket A?", tanya: isian("menu", { menu: "Paket A" }) },
  { diterima: "2026-12-05", isi: "menu apa saja?", tanya: isian("menu") },
  { diterima: "2026-12-05", isi: "yang belum dicek apa saja?", tanya: isian("belum_dicek") },
  { diterima: "2026-12-05", isi: "riwayat pesanan Bu Rina", tanya: isian("riwayat", { nama: "Bu Rina" }) },
  { diterima: "2026-12-05", isi: "minta excel", tanya: isian("excel") },
  { diterima: "2026-12-05", isi: "jadwal mulai besok", tanya: isian("jadwal", { tanggal_dari: "2026-12-06", topik: "jadwal" }) },
  { diterima: "2026-12-05", isi: "untung bulan ini berapa?", tanya: isian("penjualan", { tanggal_dari: "2026-12-01", tanggal_sampai: "2026-12-31", topik: "laba" }) },
  { diterima: "2026-12-05", isi: "pesanan yang dibatalkan apa saja?", tanya: isian("pesanan", { topik: "batal" }) },
  { diterima: "2026-12-05", isi: "naikkan harga Paket A jadi 40rb", tanya: isian("ubah_di_web", { menu: "Paket A", topik: "ubah_menu" }) },
  { diterima: "2026-12-05", isi: "ganti nomor telepon Bu Rina", tanya: isian("ubah_di_web", { nama: "Bu Rina", topik: "ubah_pelanggan" }) },
  { diterima: "2026-12-05", isi: "hapus semua pesanan bulan lalu", tanya: isian("ubah_di_web", { topik: "hapus" }) },
];

const tulisContoh = ({ diterima, isi, tanya }: ContohTanya) => [
  `Jenis: teks dari pemilik. Diterima: ${formatTanggal(diterima).split(",")[0]} ${diterima}.`,
  `Pesan: ${isi}`,
  `Isian: ${JSON.stringify({ intent: "tanya_pesanan", tanya })}`,
].join("\n");

export const BAGIAN_CONTOH_TANYA =
  `CONTOH PERTANYAAN PEMILIK (kolom lain null atau kosong):\n\n${CONTOH_TANYA.map(tulisContoh).join("\n\n")}`;
