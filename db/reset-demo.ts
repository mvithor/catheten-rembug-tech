import { getDb } from "../lib/db";
import { jalankanDemo } from "./demo/simpan-demo";

async function utama() {
  const { sequelize, model } = getDb();
  try {
    await jalankanDemo(sequelize, model, "reset");
    console.log("Data demo Dapur Bu Sari dikembalikan.");
  } finally {
    await sequelize.close();
  }
}

utama().catch((galat: unknown) => {
  console.error(galat instanceof Error ? galat.message : "Reset data demo gagal.");
  process.exitCode = 1;
});
