// Syarat draf boleh disetujui (Spek 02).
import { jenisDrafUsaha, PerubahanDataUsahaSchema, type DataDraf, type JenisDraf } from "@/lib/kontrak";

export function syaratSetujui(
  jenis: JenisDraf,
  data: DataDraf,
  orderId: string | null,
): { boleh: boolean; kurang: string[] } {
  const kurang: string[] = [];
  if (jenis === "pesanan_baru") {
    // Menu di luar daftar tanpa harga belum bisa dicatat (tidak disimpan Rp0).
    if (!data.item.some((i) => (i.jumlah ?? 0) > 0 && (i.menu || i.teks))
      || data.item.some((i) => !i.menu && i.teks && i.harga_satuan == null)) kurang.push("item");
    if (!data.kirim.tanggal) kurang.push("kirim.tanggal");
  } else if (jenisDrafUsaha(jenis)) {
    if (data.intent !== jenis || !PerubahanDataUsahaSchema.safeParse(data.perubahanUsaha).success) kurang.push("perubahanUsaha");
  } else if (!orderId) {
    kurang.push("sasaran");
  }
  return { boleh: kurang.length === 0, kurang };
}
