import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { putuskanDraf } from "@/lib/proses/setujui";
import { balasPutusanDraf } from "../../putusan";

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const parameter = kontrakWeb["POST draf/:id/setujui"].parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID draf tidak valid.");
    return balasPutusanDraf(await putuskanDraf({ accountId, draftId: parameter.data.id, aksi: "setujui" }));
  });
}
