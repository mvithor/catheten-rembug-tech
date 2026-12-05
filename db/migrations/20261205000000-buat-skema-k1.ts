import { DataTypes, literal, type QueryInterface } from "sequelize";
import { kolomTabel } from "../models/kolom-k1";

type NamaTabel = keyof typeof kolomTabel;
const tabel = (tableName: NamaTabel) => ({ tableName, schema: "public" });
const daftarTabel = Object.keys(kolomTabel) as NamaTabel[];

const relasi = [
  { asal: "orders", kolom: "customer_id", tujuan: "customers" },
  { asal: "drafts", kolom: "order_id", tujuan: "orders" },
  { asal: "inbox_messages", kolom: "draft_id", tujuan: "drafts" },
  { asal: "order_items", kolom: "order_id", tujuan: "orders", onDelete: "CASCADE" },
  { asal: "order_items", kolom: "menu_item_id", tujuan: "menu_items" },
  { asal: "order_events", kolom: "order_id", tujuan: "orders" },
  { asal: "order_events", kolom: "draft_id", tujuan: "drafts" },
  { asal: "payments", kolom: "order_id", tujuan: "orders" },
  { asal: "payments", kolom: "draft_id", tujuan: "drafts" },
  { asal: "ai_calls", kolom: "draft_id", tujuan: "drafts" },
] satisfies { asal: NamaTabel; kolom: string; tujuan: NamaTabel; onDelete?: string }[];

function snakeCase(kolom: string) {
  return kolom.replace(/[A-Z]/g, (huruf) => `_${huruf.toLowerCase()}`);
}

export async function up(db: QueryInterface) {
  const sequelize = db.sequelize;
  // Umzug membuat tabel ini sebelum migrasi. Perlindungannya tetap aktif jika DDL aplikasi gagal.
  await sequelize.query('ALTER TABLE "public"."SequelizeMeta" ENABLE ROW LEVEL SECURITY');
  await sequelize.transaction(async (transaction) => {
    for (const nama of daftarTabel) {
      const kolom = Object.fromEntries(Object.entries(kolomTabel[nama])
        .map(([atribut, definisi]) => [snakeCase(atribut), { ...definisi }]));
      await db.createTable(tabel(nama), kolom, { transaction });
      await sequelize.query(`ALTER TABLE "public"."${nama}" ENABLE ROW LEVEL SECURITY`, { transaction });
      if (nama !== "accounts") {
        await db.addConstraint(tabel(nama), {
          name: `${nama}_account_fk`,
          type: "foreign key",
          fields: ["account_id"],
          references: { table: tabel("accounts"), field: "id" },
          onDelete: "NO ACTION",
          onUpdate: "NO ACTION",
          transaction,
        });
      }
    }

    // Pasangan ini memastikan rujukan antarbaris selalu menunjuk ke akun yang sama.
    for (const nama of new Set(relasi.map(({ tujuan }) => tujuan))) {
      await db.addConstraint(tabel(nama), {
        name: `${nama}_account_id_unik`, type: "unique", fields: ["account_id", "id"], transaction,
      });
    }
    for (const { asal, kolom, tujuan, onDelete = "NO ACTION" } of relasi) {
      // Deklarasi tipe sequelize-cli belum mendukung referensi ke beberapa kolom.
      await sequelize.query(
        `ALTER TABLE "public"."${asal}" ADD CONSTRAINT "${asal}_${kolom}_fk"
         FOREIGN KEY ("account_id", "${kolom}") REFERENCES "public"."${tujuan}" ("account_id", "id") ON DELETE ${onDelete}`,
        { transaction },
      );
      await db.addIndex(tabel(asal), ["account_id", kolom], { transaction });
    }

    await db.addIndex(tabel("customers"), ["account_id", "nama"], { transaction });
    await db.addIndex(tabel("inbox_messages"), ["status", "diterima_pada"], { transaction });
    await db.addIndex(tabel("orders"), ["account_id", "tanggal_kirim", "status"], { transaction });
    await db.addIndex(tabel("login_tokens"), ["account_id"], { transaction });
    await sequelize.query(
      'CREATE UNIQUE INDEX "menu_items_account_nama_unik" ON "public"."menu_items" ("account_id", lower("nama"))',
      { transaction },
    );

    const pemeriksaan: [NamaTabel, string, string][] = [
      ["accounts", "nomor_wa", "nomor_wa ~ '^62[0-9]+$'"],
      ["menu_items", "harga", "harga >= 0"],
      ["menu_items", "satuan", "satuan IN ('box', 'porsi', 'dus')"],
      ["menu_items", "alias", "jsonb_typeof(alias) = 'array' AND NOT jsonb_path_exists(alias, '$[*] ? (@.type() != \"string\")')"],
      ["customers", "nama_lain", "jsonb_typeof(nama_lain) = 'array' AND NOT jsonb_path_exists(nama_lain, '$[*] ? (@.type() != \"string\")')"],
      ["inbox_messages", "percobaan", "percobaan BETWEEN 0 AND 3"],
      ["orders", "total", "total >= 0"],
      ["order_items", "jumlah", "jumlah > 0"],
      ["order_items", "harga_satuan", "harga_satuan >= 0"],
      ["payments", "jumlah", "jumlah > 0"],
      ["ai_calls", "tujuan", "tujuan IN ('ekstraksi', 'uji')"],
      ["ai_calls", "draft_id", "draft_id IS NULL OR account_id IS NOT NULL"],
    ];
    for (const [nama, kolom, syarat] of pemeriksaan) {
      await db.addConstraint(tabel(nama), {
        type: "check", name: `${nama}_${kolom}_cek`, fields: [kolom], where: literal(syarat), transaction,
      });
    }
  });
}

export async function down(db: QueryInterface) {
  await db.sequelize.transaction(async (transaction) => {
    for (const { asal, kolom } of relasi) {
      await db.removeConstraint(tabel(asal), `${asal}_${kolom}_fk`, { transaction });
    }
    for (const nama of [...daftarTabel].reverse()) {
      await db.dropTable(tabel(nama), { transaction });
      for (const [atribut, definisi] of Object.entries(kolomTabel[nama])) {
        if (definisi.type instanceof DataTypes.ENUM) {
          const enumName = `enum_${nama}_${snakeCase(atribut)}`;
          await db.sequelize.query(`DROP TYPE IF EXISTS "public"."${enumName}"`, { transaction });
        }
      }
    }
    // Metadata tetap terlindung ketika CLI menghapus catatan migrasi setelah down.
  });
}
