import type { NextRequest } from "next/server";
import { daftarDraf } from "@/lib/layanan/draf";
import { layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => ({ draf: await daftarDraf(accountId) }));
}
