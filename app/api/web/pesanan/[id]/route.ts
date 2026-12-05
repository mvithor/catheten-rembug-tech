import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { detailPesanan, ubahPesanan } from "@/lib/layanan/pesanan";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { bacaIsi, tangkapGalat } from "../balas";

type Konteks = { params: Promise<{ id: string }> };

export function GET(permintaan: NextRequest, konteks: Konteks) {
  return layaniWeb(permintaan, async (accountId) => {
    const parameter = kontrakWeb["GET pesanan/:id"].parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");
    return (await detailPesanan(accountId, parameter.data.id))
      ?? balasGalat(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
  });
}

export function PATCH(permintaan: NextRequest, konteks: Konteks) {
  return layaniWeb(permintaan, async (accountId) => {
    const kontrak = kontrakWeb["PATCH pesanan/:id"];
    const parameter = kontrak.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");
    const isi = kontrak.body.safeParse(await bacaIsi(permintaan));
    if (!isi.success) return balasGalat(400, "isian_salah", "Periksa isian. Alasan perubahan wajib diisi.");
    return tangkapGalat(() => ubahPesanan(accountId, parameter.data.id, isi.data));
  });
}
