import type { NextRequest } from "next/server";
import { QueryEksporSchema, TipeMediaEkspor } from "@/lib/kontrak";
import { eksporPesanan } from "@/lib/layanan/ekspor";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export const runtime = "nodejs";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = QueryEksporSchema.safeParse(Object.fromEntries(permintaan.nextUrl.searchParams));
    if (!isi.success) return balasGalat(400, "isian_salah", "Pilih rentang tanggal dan isi unduhan yang benar.");

    const berkas = await eksporPesanan(accountId, isi.data);
    const rentang = [isi.data.dari, isi.data.sampai].filter(Boolean).join("-sampai-") || "semua";
    return new Response(berkas, {
      headers: {
        "Content-Type": TipeMediaEkspor,
        "Content-Disposition": `attachment; filename="catheten-${rentang}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  });
}
