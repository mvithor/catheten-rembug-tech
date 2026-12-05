import type { QueryInterface } from "sequelize";

const jenis = '"public"."enum_drafts_jenis"';
const jenisLama = '"public"."enum_drafts_jenis_k1"';
const tabel = '"public"."drafts"';

export async function up(db: QueryInterface) {
  // Aman dijalankan kembali jika salah satu ALTER sempat berhasil.
  await db.sequelize.query(`ALTER TYPE ${jenis} ADD VALUE IF NOT EXISTS 'ubah_pelanggan'`);
  await db.sequelize.query(`ALTER TYPE ${jenis} ADD VALUE IF NOT EXISTS 'ubah_menu'`);
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    const opsi = { transaction };
    await db.sequelize.query(
      `CREATE TYPE ${jenisLama} AS ENUM ('pesanan_baru', 'ubah', 'batal', 'info_bayar')`,
      opsi,
    );
    // Cast gagal bila ada draf data usaha. Transaksi mempertahankan baris dan tipe semula.
    await db.sequelize.query(`ALTER TABLE ${tabel} ALTER COLUMN "jenis" TYPE ${jenisLama} USING ("jenis"::text::${jenisLama})`, opsi);
    await db.sequelize.query(`DROP TYPE ${jenis}`, opsi);
    await db.sequelize.query(`ALTER TYPE ${jenisLama} RENAME TO "enum_drafts_jenis"`, opsi);
  });
}
