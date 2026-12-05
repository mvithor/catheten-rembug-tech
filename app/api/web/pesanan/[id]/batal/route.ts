import type { NextRequest } from "next/server";
import { kontrakWeb } from "@/lib/kontrak";
import { batalkanPesanan } from "@/lib/layanan/pesanan";
import { asalSama, balasAsalDitolak, balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { tangkapGalat } from "../../balas";

const isianSalah = () => balasGalat(400, "isian_salah", "Periksa isian. Alasan paling panjang 200 karakter.");

export function POST(permintaan: NextRequest, konteks: { params: Promise<{ id: string }> }) {
  return layaniWeb(permintaan, async (accountId) => {
    // Aksi yang tidak bisa diurungkan: hanya dari halaman CATHETEN sendiri.
    if (!asalSama(permintaan)) return balasAsalDitolak();
    const kontrak = kontrakWeb["POST pesanan/:id/batal"];
    const parameter = kontrak.parameter.safeParse(await konteks.params);
    if (!parameter.success) return balasGalat(400, "id_salah", "ID pesanan tidak valid.");

    // Badan boleh kosong: alasan tidak wajib.
    const mentah = await permintaan.text();
    let isian: unknown = {};
    if (mentah) {
      try {
        isian = JSON.parse(mentah);
      } catch {
        return isianSalah();
      }
    }
    const isi = kontrak.body.safeParse(isian);
    if (!isi.success) return isianSalah();
    return tangkapGalat(() => batalkanPesanan(accountId, parameter.data.id, isi.data));
  });
}
