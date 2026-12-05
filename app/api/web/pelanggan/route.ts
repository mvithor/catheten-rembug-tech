import type { NextRequest } from "next/server";
import { QueryPelangganSchema } from "@/lib/kontrak";
import { daftarPelanggan } from "@/lib/layanan/pelanggan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export function GET(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = QueryPelangganSchema.safeParse(Object.fromEntries(permintaan.nextUrl.searchParams));
    if (!isi.success) return balasGalat(400, "isian_salah", "Pencarian tidak dikenali.");
    return { baris: await daftarPelanggan(accountId, isi.data.cari) };
  });
}
