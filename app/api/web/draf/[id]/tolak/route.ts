import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { putuskanDraf } from "@/lib/proses/setujui";
import { balasPutusanDraf } from "../../putusan";

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const skema = kontrakWeb["POST draf/:id/tolak"];
    const parameter = skema.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID draf tidak valid.");
    const mentah = await permintaan.text();
    let isian: unknown = {};
    if (mentah) {
      try {
        isian = JSON.parse(mentah);
      } catch {
        return balasGalat(400, "isian_salah", "Alasan penolakan tidak valid.");
      }
    }
    const isi = skema.body.safeParse(isian);
    if (!isi.success) return balasGalat(400, "isian_salah", "Alasan penolakan tidak valid.");
    return balasPutusanDraf(await putuskanDraf({
      accountId, draftId: parameter.data.id, aksi: "tolak", alasan: isi.data.alasan,
    }));
  });
}
