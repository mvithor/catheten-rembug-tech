import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { ubahDraf } from "@/lib/layanan/draf";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";

export function PATCH(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const skema = kontrakWeb["PATCH draf/:id"];
    const parameter = skema.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID draf tidak valid.");
    const isi = skema.body.safeParse(await permintaan.json().catch(() => null));
    if (!isi.success) return balasGalat(400, "isian_salah", "Periksa kembali isian draf.");
    const hasil = await ubahDraf(accountId, parameter.data.id, isi.data);
    switch (hasil.status) {
      case "ok": return hasil.draf;
      case "tidak_ada": return balasGalat(404, "draf_tidak_ada", "Draf tidak ditemukan.");
      case "sudah_diputus": return balasGalat(409, "draf_sudah_diputus", "Draf ini sudah diputuskan.");
      case "isian_salah": return balasGalat(400, "isian_salah", hasil.pesan);
    }
  });
}
