import type { Draf } from "@/lib/kontrak";
import { ringkasPerubahanUsaha } from "@/lib/ui/data/perubahan-usaha";

export const BATAS_KARTU_WA = 1024;

export function teksKartuDataUsaha(data: Draf["data"], pemeriksaan: Draf["pemeriksaan"]) {
  if (!data.perubahanUsaha) return "Perubahan data tidak tersedia. Tolak kartu ini lalu kirim ulang pesannya.";
  const { judul, label, lama, baru, catatan } = ringkasPerubahanUsaha(data.perubahanUsaha);
  return [
    judul, `${label}: ${lama} → ${baru}`, catatan,
    ...pemeriksaan.filter(({ kolom }) => kolom === "media").map(({ pesan }) => pesan),
  ].filter(Boolean).join("\n");
}
