import type { QueryInterface } from "sequelize";

const jenis = '"public"."enum_drafts_jenis"';
const jenisLama = '"public"."enum_drafts_jenis_tanpa_selesai"';
const tabel = '"public"."drafts"';

export async function up(db: QueryInterface) {
  // ADD VALUE tidak boleh dipakai di transaksi yang sama dengan nilai barunya; aman diulang.
  await db.sequelize.query(`ALTER TYPE ${jenis} ADD VALUE IF NOT EXISTS 'selesai'`);
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    const opsi = { transaction };
    await db.sequelize.query(
      `CREATE TYPE ${jenisLama} AS ENUM ('pesanan_baru', 'ubah', 'batal', 'info_bayar', 'ubah_pelanggan', 'ubah_menu')`,
      opsi,
    );
    // Cast gagal bila ada draf selesai. Transaksi mempertahankan baris dan tipe semula.
    await db.sequelize.query(`ALTER TABLE ${tabel} ALTER COLUMN "jenis" TYPE ${jenisLama} USING ("jenis"::text::${jenisLama})`, opsi);
    await db.sequelize.query(`DROP TYPE ${jenis}`, opsi);
    await db.sequelize.query(`ALTER TYPE ${jenisLama} RENAME TO "enum_drafts_jenis"`, opsi);
  });
}
