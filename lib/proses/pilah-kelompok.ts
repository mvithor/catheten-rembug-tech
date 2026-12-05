// Beberapa pesan yang datang dalam satu jendela belum tentu satu pesanan: pemilik sering meneruskan
// chat beberapa pelanggan sekaligus. AI memilah nomor pesan per urusan, program memeriksa pembagiannya,
// lalu setiap kelompok diproses sendiri (kartu sendiri). Gagal memilah = satu kelompok seperti semula.
import { MAKS_PESAN_PILAH, pilahUrusan, type PesanPilah } from "@/lib/ai/pilah";
import type { BerkasAI } from "@/lib/ai";
import { kueriAkun } from "@/lib/db";
import { pesanDiteruskan } from "@/lib/layanan/penanda-pesan";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";

type Unduh = (media: PesanDiklaim[]) => Promise<BerkasAI[]>;

export async function pilahKelompok(kelompok: KelompokPesan, unduh: Unduh): Promise<PesanDiklaim[][]> {
  const { pesan, accountId } = kelompok;
  // Percobaan ulang yang sudah tertaut draf hanya mengulang kirim kartu; tidak dipilah lagi.
  if (pesan.length < 2 || pesan.length > MAKS_PESAN_PILAH || pesan.some((satu) => satu.draftId || satu.tipe === "tombol")) return [pesan];

  let masukan: PesanPilah[];
  try {
    masukan = await Promise.all(pesan.map(async (satu) => ({
      tipe: satu.tipe as PesanPilah["tipe"],
      teks: satu.isi,
      diteruskan: pesanDiteruskan(satu),
      berkas: satu.tipe === "suara" || satu.tipe === "foto" ? (await unduh([satu]))[0] ?? null : null,
    })));
  } catch {
    // Lampiran yang gagal diunduh ditangani jalur biasa (dengan percobaan ulang).
    return [pesan];
  }
  const hasil = await pilahUrusan(masukan);
  if (hasil.dipanggil) {
    const { model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat } = hasil;
    await kueriAkun(accountId).panggilanAi.create({
      model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat, draftId: null, tujuan: "ekstraksi",
    });
  }
  return hasil.kelompok.map((indeks) => indeks.map((i) => pesan[i]));
}
