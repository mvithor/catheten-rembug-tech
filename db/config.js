// Config dimuat sebagai CommonJS oleh sequelize-cli, setelah .sequelizerc mendaftarkan tsx.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { opsiKoneksi } = require("../lib/db/koneksi.ts");

// Sequelize CLI memakai koneksi yang sama dengan aplikasi, dengan metadata di public.
const dasar = {
  ...opsiKoneksi(process.env.DATABASE_URL),
  migrationStorageTableSchema: "public",
};

module.exports = { development: dasar, test: dasar, production: dasar };
