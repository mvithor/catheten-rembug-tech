import type { NextRequest } from "next/server";
import { hitungDrafMenunggu } from "@/lib/layanan/draf";
import { layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => ({ menunggu: await hitungDrafMenunggu(accountId) }));
}
