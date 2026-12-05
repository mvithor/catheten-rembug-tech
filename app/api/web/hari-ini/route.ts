import type { NextRequest } from "next/server";
import { QueryHariIniSchema } from "@/lib/kontrak";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = QueryHariIniSchema.safeParse(Object.fromEntries(permintaan.nextUrl.searchParams));
    if (!isi.success) return balasGalat(400, "isian_salah", "Tanggal tidak dikenali.");
    return ambilHariIni(accountId, isi.data.tanggal);
  });
}
