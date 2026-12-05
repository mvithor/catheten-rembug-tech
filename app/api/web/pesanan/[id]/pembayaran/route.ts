import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { catatPembayaran } from "@/lib/layanan/pembayaran";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../../balas";

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const kontrak = kontrakWeb["POST pesanan/:id/pembayaran"];
    const parameter = kontrak.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");
    const isi = kontrak.body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Isi nominal dan tanggal pembayaran dengan benar.");
    return tangkapGalat(() => catatPembayaran(accountId, parameter.data.id, isi.data));
  });
}
