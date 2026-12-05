import type { NextRequest } from "next/server";
import { QueryDaftarPesananSchema } from "@/lib/kontrak";
import { daftarPesanan } from "@/lib/layanan/pesanan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = QueryDaftarPesananSchema.safeParse(Object.fromEntries(permintaan.nextUrl.searchParams));
    if (!isi.success) return balasGalat(400, "isian_salah", "Saringan pesanan tidak dikenali.");
    return daftarPesanan(accountId, isi.data);
  });
}
