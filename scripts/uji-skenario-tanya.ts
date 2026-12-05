// Uji manual skenario B1 sampai B11 (Spek 12): kalimat → Gemini nyata → layanan jawaban akun demo.
// Pakai: node --env-file-if-exists=.env.local --import tsx scripts/uji-skenario-tanya.ts
// Database hanya dibaca: kueri selain SELECT ditolak, tautan masuk tidak dibuat, pesan tidak dikirim.
// Exit code 1 bila Gemini gagal atau memilih jenis yang bukan harapan.
import { ekstrak } from "@/lib/ai";
import { getDb, kueriAkun } from "@/lib/db";
import type { JenisTanya } from "@/lib/kontrak";
import { ambilMenuDraf, ambilSasaranDraf } from "@/lib/layanan/konteks-draf";
import { cariJawaban } from "@/lib/layanan/tanya";
import { teksJawab } from "@/lib/wa/teks-jawab";

const SKENARIO: [kode: string, kalimat: string, jenis: JenisTanya[]][] = [
  ["B1", "besok masak apa saja?", ["daftar_masak"]],
  ["B2", "jadwal Sabtu", ["jadwal"]],
  ["B2", "besok ada kiriman apa?", ["jadwal"]],
  ["B3", "uang masuk hari ini?", ["uang_masuk"]],
  ["B4", "siapa yang belum bayar?", ["tagihan", "pesanan"]],
  ["B5", "tagihan Bu Rina", ["tagihan"]],
  ["B6", "penjualan bulan ini?", ["penjualan"]],
  ["B6", "menu terlaris?", ["penjualan", "menu"]],
  ["B6", "pelanggan terbesar?", ["penjualan", "pelanggan"]],
  ["B7", "Bu Rina sudah pesan berapa kali?", ["pelanggan"]],
  ["B7", "alamat Bu Rina?", ["pelanggan"]],
  ["B8", "harga Paket A?", ["menu"]],
  ["B8", "menu apa saja?", ["menu"]],
  ["B9", "yang belum dicek apa saja?", ["belum_dicek"]],
  ["B10", "riwayat pesanan Bu Rina", ["riwayat"]],
  ["B11", "minta excel", ["excel"]],
  ["B2", "jadwal mulai besok", ["jadwal", "pesanan"]],
  ["B6", "penjualan Bu Rina bulan ini", ["penjualan"]],
  ["laba", "untung bulan ini berapa?", ["penjualan"]],
  ["batal", "pesanan yang dibatalkan apa saja?", ["pesanan"]],
  ["ubah", "naikkan harga Paket A jadi 40rb", ["ubah_di_web"]],
];

/** Pagar tambahan: skrip ini tidak boleh menulis apa pun ke database. */
function hanyaBaca() {
  const { sequelize } = getDb();
  const asli = sequelize.query.bind(sequelize) as (...isi: unknown[]) => Promise<unknown>;
  sequelize.query = ((perintah: string | { query: string }, ...lain: unknown[]) => {
    const sql = typeof perintah === "string" ? perintah : perintah.query;
    if (!/^\s*SELECT\b/i.test(sql)) throw new Error("Skrip uji hanya boleh membaca database.");
    return asli(perintah, ...lain);
  }) as typeof sequelize.query;
}

async function main() {
  hanyaBaca();
  const akun = await getDb().model.Account.findOne({
    attributes: ["id"], where: { demo: true }, order: [["createdAt", "ASC"]],
  });
  if (!akun) throw new Error("Akun demo tidak ditemukan.");
  const accountId = akun.getDataValue("id");
  const sekarang = new Date();
  const kueri = kueriAkun(accountId);
  const [menu, pesananAktif] = await Promise.all([ambilMenuDraf(kueri), ambilSasaranDraf(kueri, sekarang)]);

  for (const [kode, kalimat, harap] of SKENARIO) {
    console.log(`\n=== ${kode}: ${kalimat}`);
    const hasil = await ekstrak({ teks: kalimat }, { menu, pesananAktif, sekarang });
    if (!hasil.berhasil) {
      console.log(JSON.stringify({ galat: hasil.galat }));
      process.exitCode = 1;
      continue;
    }
    const { intent, tanya } = hasil.data;
    const lulus = intent === "tanya_pesanan" && Boolean(tanya) && harap.includes(tanya!.jenis);
    console.log(JSON.stringify({ lulus, intent, tanya: tanya ?? null }));
    if (!lulus) process.exitCode = 1;
    if (intent !== "tanya_pesanan") continue;
    const jawaban = await cariJawaban(accountId, tanya, sekarang);
    teksJawab(jawaban, `<tautan ${jawaban.tujuan}>`).forEach((teks, i) => console.log(`--- pesan ${i + 1}\n${teks}`));
  }
}

main()
  .catch((galat) => {
    console.error(galat instanceof Error ? galat.message : galat);
    process.exitCode = 1;
  })
  .finally(() => getDb().sequelize.close().catch(() => {}));
