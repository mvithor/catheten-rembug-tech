import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { ubahPelanggan } from "@/lib/layanan/pelanggan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../../pesanan/balas";

export function PATCH(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    const kontrak = kontrakWeb["PATCH pelanggan/:id"];
    const parameter = kontrak.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pelanggan tidak valid.");
    const isi = kontrak.body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Periksa isian pelanggan.");
    return tangkapGalat(() => ubahPelanggan(accountId, parameter.data.id, isi.data));
  });
}
