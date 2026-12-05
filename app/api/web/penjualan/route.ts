import type { NextRequest } from "next/server";
import { QueryPenjualanSchema } from "@/lib/kontrak";
import { ambilPenjualan } from "@/lib/layanan/penjualan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = QueryPenjualanSchema.safeParse(Object.fromEntries(permintaan.nextUrl.searchParams));
    if (!isi.success) return balasGalat(400, "isian_salah", "Bulan tidak dikenali.");
    return ambilPenjualan(accountId, isi.data.bulan);
  });
}
