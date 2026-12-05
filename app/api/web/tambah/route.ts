import type { NextRequest } from "next/server";
import { TambahSchema } from "@/lib/kontrak";
import { balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { tambahDariTeks } from "@/lib/layanan/tambah";

export function POST(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const isi = TambahSchema.safeParse(await permintaan.json().catch(() => null));
    if (!isi.success) return balasGalat(400, "isian_salah", "Tempel atau ketik teks pesanan.");
    const hasil = await tambahDariTeks(accountId, isi.data.teks);
    switch (hasil.status) {
      case "ok": return { draftId: hasil.draftId };
      case "bukan_pesanan": return balasGalat(400, "bukan_pesanan", "Pesan ini sepertinya bukan pesanan. Periksa teks yang ditempel.");
      case "gagal_baca": return balasGalat(500, "gagal_baca", "Teks pesanan belum bisa dibaca. Coba lagi.");
    }
  });
}
