import pg from "pg";
import { Sequelize, type Options } from "sequelize";
import { siapkanModel, type ModelDb } from "../../db/models";

export function opsiKoneksi(databaseUrl: string | undefined): Options {
  if (!databaseUrl) throw new Error("DATABASE_URL wajib diisi dengan URL session pooler.");

  try {
    const url = new URL(databaseUrl);
    if (!/^postgres(?:ql)?:$/.test(url.protocol) || !url.hostname || !url.username || !url.pathname.slice(1)) {
      throw new Error();
    }

    return {
      dialect: "postgres",
      dialectModule: pg,
      host: url.hostname,
      port: url.port ? Number(url.port) : 5432,
      username: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.slice(1)),
      dialectOptions: { ssl: { require: true, rejectUnauthorized: false } },
      pool: { min: 0, max: 6, acquire: 60_000, idle: 10_000 },
      logging: false,
    };
  } catch {
    throw new Error("DATABASE_URL bukan URL PostgreSQL yang sah.");
  }
}

type Database = { sequelize: Sequelize; model: ModelDb };
const globalDb = globalThis as typeof globalThis & { cathetenDb?: Database };

export function getDb(): Database {
  if (!globalDb.cathetenDb) {
    const sequelize = new Sequelize(opsiKoneksi(process.env.DATABASE_URL));
    globalDb.cathetenDb = { sequelize, model: siapkanModel(sequelize) };
  }
  return globalDb.cathetenDb;
}
