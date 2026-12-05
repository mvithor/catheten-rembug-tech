import type { EkstraksiV1, Draf } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { periksaDataUsaha } from "@/lib/periksa/data-usaha";
import { BATAS_KARTU_WA, teksKartuDataUsaha } from "@/lib/wa/teks-data-usaha";

export async function siapkanDrafDataUsaha(
  kueri: ReturnType<typeof kueriAkun>, ekstraksi: EkstraksiV1, teks: string, media: ("suara" | "foto")[],
) {
  const sumber = [...new Set(media)];
  const transkrip = sumber.length ? ekstraksi.transkrip : null;
  const cek = await periksaDataUsaha(kueri, ekstraksi, [teks, transkrip].filter(Boolean).join("\n"));
  if ("pesan" in cek) return cek;

  const { perubahan } = cek;
  const data: Draf["data"] = { ...ekstraksi, transkrip, menjawab_draf: false, ragu: [], pertanyaan: [], perubahanUsaha: perubahan };
  const pemeriksaan: Draf["pemeriksaan"] = sumber.length && (perubahan.aksi === "harga" || perubahan.aksi === "tambah")
    ? [{ kolom: "media", pesan: `Harga dari ${sumber.join(" dan ")}, cek ulang.`, lulus: false }]
    : [];
  if (teksKartuDataUsaha(data, pemeriksaan).length > BATAS_KARTU_WA) {
    return { pesan: "Nilai lama dan baru terlalu panjang untuk satu kartu WhatsApp. Buka dasbor untuk mengubahnya." };
  }
  return { data, pemeriksaan, pertanyaan: [], orderId: null };
}
