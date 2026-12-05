import type { NextRequest } from "next/server";
import { z } from "zod";
import { kontrakWeb } from "@/lib/kontrak";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { putuskanDraf } from "@/lib/proses/setujui";
import { balasPutusanDraf } from "../../putusan";

const KonfirmasiSchema = z.strictObject({
  angkaDiperiksa: z.string().min(1).optional(),
  versiMenu: z.string().min(1).optional(),
});

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const parameter = kontrakWeb["POST draf/:id/setujui"].parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID draf tidak valid.");
    const mentah = await permintaan.text();
    let isian: unknown = {};
    if (mentah) {
      try {
        isian = JSON.parse(mentah);
      } catch {
        return balasGalat(400, "isian_salah", "Buka kartu terbaru dan periksa kembali angkanya.");
      }
    }
    const isi = KonfirmasiSchema.safeParse(isian);
    if (!isi.success) return balasGalat(400, "isian_salah", "Buka kartu terbaru dan periksa kembali angkanya.");
    return balasPutusanDraf(await putuskanDraf({ accountId, draftId: parameter.data.id, aksi: "setujui", ...isi.data }));
  });
}
