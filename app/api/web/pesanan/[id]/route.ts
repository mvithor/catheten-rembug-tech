import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { detailPesanan } from "@/lib/layanan/pesanan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

type Konteks = { params: Promise<{ id: string }> };

export function GET(permintaan: NextRequest, konteks: Konteks) {
  return layaniWeb(permintaan, async (accountId) => {
    const parameter = kontrakWeb["GET pesanan/:id"].parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");
    return (await detailPesanan(accountId, parameter.data.id))
      ?? balasGalat(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
  });
}
