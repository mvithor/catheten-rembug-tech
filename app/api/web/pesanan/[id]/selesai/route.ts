import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { tandaiSelesai } from "@/lib/layanan/pesanan-selesai";
import { asalSama, balasAsalDitolak, balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { tangkapGalat } from "../../balas";

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    // Aksi yang tidak bisa diurungkan: hanya dari halaman CATHETEN sendiri.
    if (!asalSama(permintaan)) return balasAsalDitolak();
    const parameter = kontrakWeb["POST pesanan/:id/selesai"].parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");
    return tangkapGalat(() => tandaiSelesai(accountId, parameter.data.id));
  });
}
