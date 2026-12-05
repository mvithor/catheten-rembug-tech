import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { ubahMenu } from "@/lib/layanan/menu";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../../pesanan/balas";

export function PATCH(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const kontrak = kontrakWeb["PATCH menu/:id"];
    const parameter = kontrak.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID menu tidak valid.");
    const isi = kontrak.body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Isi nama, harga, dan satuan menu dengan benar.");
    return tangkapGalat(() => ubahMenu(accountId, parameter.data.id, isi.data));
  });
}
