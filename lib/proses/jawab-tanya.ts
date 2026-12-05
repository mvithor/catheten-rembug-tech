// Cabang "tanya_pesanan": cari lewat layanan, rangkai dengan templat, kirim ke pemilik.
// Tidak membuat draf dan tidak mengubah data usaha.
import type { TanyaPesanan } from "@/lib/kontrak";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { cariJawaban } from "@/lib/layanan/tanya";
import { buatKlienWa } from "@/lib/wa";
import { teksJawab } from "@/lib/wa/teks-jawab";

export async function jawabTanya(kelompok: KelompokPesan, tanya: TanyaPesanan | null | undefined, sekarang: Date) {
  const { accountId, nomorWa } = kelompok;
  const jawaban = await cariJawaban(accountId, tanya, sekarang);
  const tautan = await buatTautanMasuk(accountId, { tujuan: jawaban.tujuan });
  const klien = buatKlienWa();
  // Balasan kedua hanya untuk teks tagihan. Kuncinya tetap agar percobaan ulang tidak menggandakan.
  for (const [urutan, teks] of teksJawab(jawaban, tautan).entries()) {
    const tujuan = urutan === 0 ? "tanya-pesanan" : "tanya-tagihan";
    const hasil = await klien.kirimTeks(nomorWa, teks, `${tujuan}:${kelompok.pesan[0].id}`);
    if (!hasil.ok) throw new Error("Balasan WhatsApp gagal dikirim.");
  }
}
