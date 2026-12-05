// Menambah nomor WhatsApp (anggota tim) ke akun demo Dapur Bu Sari. Idempoten.
// Pakai di server, setelah migrasi 20261205180000-nomor-wa-tambahan:
//   npm run tambah-nomor -- 62xxxxxxxxxx "HP Tim 1"
// Keluaran hanya menampilkan nomor yang disamarkan.
import { getDb } from "@/lib/db";
import { GalatNomor, samarkanNomor, tambahNomorAkunDemo } from "@/lib/layanan/nomor-akun";

async function utama() {
  const [nomor, ...sisa] = process.argv.slice(2);
  const nomorBersih = nomor?.replace(/[\s+-]/g, "") ?? "";
  if (!nomorBersih) throw new GalatNomor("Pakai: npm run tambah-nomor -- 62xxxxxxxxxx \"Label\"");

  const { sequelize, model } = getDb();
  try {
    const hasil = await tambahNomorAkunDemo(sequelize, model, nomorBersih, sisa.join(" ") || null);
    const teks = hasil === "ditambahkan" ? "ditambahkan ke" : "sudah terdaftar di";
    console.log(`Nomor ${samarkanNomor(nomorBersih)} ${teks} akun demo Dapur Bu Sari.`);
  } finally {
    await sequelize.close();
  }
}

utama().catch((galat: unknown) => {
  // Galat database dapat memuat nomor lengkap, jadi hanya pesan buatan sendiri yang dicetak.
  console.error(galat instanceof GalatNomor ? galat.message : "Nomor gagal ditambahkan. Periksa koneksi dan migrasi.");
  process.exitCode = 1;
});
