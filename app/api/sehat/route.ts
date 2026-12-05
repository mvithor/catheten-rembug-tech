import { Client } from "pg";

export const dynamic = "force-dynamic";

export async function GET() {
  const klien = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    connectionTimeoutMillis: 5000,
    query_timeout: 5000,
  });
  try {
    await klien.connect();
    await klien.query("SELECT 1");
    return Response.json({ status: "ok", database: "ok" });
  } catch (galat) {
    console.error("sehat: database gagal", (galat as { code?: string }).code ?? "");
    return Response.json({ status: "gagal", database: "gagal" }, { status: 503 });
  } finally {
    await klien.end().catch(() => {});
  }
}
