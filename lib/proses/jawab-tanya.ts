// Cabang "tanya_pesanan": cari lewat layanan, rangkai dengan templat, kirim ke pemilik.
// Tidak membuat draf dan tidak mengubah data usaha.
import type { TanyaPesanan } from "@/lib/kontrak";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { cariJawaban } from "@/lib/layanan/tanya";
import { buatKlienWa } from "@/lib/wa";
import { teksGagalJawab, teksJawab } from "@/lib/wa/teks-jawab";

async function susunBalasan({ accountId }: KelompokPesan, tanya: TanyaPesanan | null | undefined, sekarang: Date) {
  const jawaban = await cariJawaban(accountId, tanya, sekarang);
  return teksJawab(jawaban, await buatTautanMasuk(accountId, { tujuan: jawaban.tujuan }));
}

export class GagalJawabTanya extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : "Jawaban belum tersedia.", { cause });
  }
}

export async function balasGagalJawab({ accountId, nomorWa, pesan }: KelompokPesan) {
  // Bila tautan masuk juga gagal dibuat, alamat dasbor biasa tetap berguna.
  const tautan = await buatTautanMasuk(accountId).catch(() => process.env.APP_URL ?? "");
  const hasil = await buatKlienWa().kirimTeks(nomorWa, teksGagalJawab(tautan), `tanya-gagal:${pesan[0].id}`);
  if (!hasil.ok) throw new Error("Balasan gagal jawab tidak terkirim.");
}

export async function jawabTanya(kelompok: KelompokPesan, tanya: TanyaPesanan | null | undefined, sekarang: Date) {
  const kunci = kelompok.pesan[0].id;
  let balasan: string[];
  try {
    balasan = await susunBalasan(kelompok, tanya, sekarang);
  } catch (galat) {
    throw new GagalJawabTanya(galat);
  }
  const klien = buatKlienWa();
  // Balasan kedua hanya untuk teks tagihan. Kuncinya tetap agar percobaan ulang tidak menggandakan.
  for (const [urutan, teks] of balasan.entries()) {
    const tujuan = urutan === 0 ? "tanya-pesanan" : "tanya-tagihan";
    const hasil = await klien.kirimTeks(kelompok.nomorWa, teks, `${tujuan}:${kunci}`);
    if (!hasil.ok) throw new Error("Balasan WhatsApp gagal dikirim.");
  }
}
