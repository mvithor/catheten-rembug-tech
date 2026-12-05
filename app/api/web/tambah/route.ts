import type { NextRequest } from "next/server";
import { TambahSchema } from "@/lib/kontrak";
import { asalSama, balasAsalDitolak, balasGalat, layaniWeb } from "@/lib/layanan/sesi";
import { tambahDariBerkas, tambahDariTeks } from "@/lib/layanan/tambah";
import { TEKS_BATAS_PEMAKAIAN, TEKS_TANYA_WEB } from "@/lib/wa/teks";
import { TEKS_BANYAK_PESANAN_WEB } from "@/lib/wa/teks-pilah";

const MAKS_BERKAS = 5 * 1024 * 1024;
// Kelonggaran untuk batas dan header multipart.
const MAKS_BADAN = MAKS_BERKAS + 64 * 1024;
const JENIS_BERKAS = new Set(["audio/wav", "image/jpeg", "image/png", "image/webp"]);

const terlaluBesar = () => balasGalat(413, "berkas_terlalu_besar", "Berkas terlalu besar. Maksimal 5 MB.");

async function bacaBerkas(permintaan: NextRequest) {
  const panjang = Number(permintaan.headers.get("content-length"));
  if (Number.isFinite(panjang) && panjang > MAKS_BADAN) return terlaluBesar();
  const isian = await permintaan.formData().catch(() => null);
  const berkas = isian?.get("berkas");
  if (!(berkas instanceof File) || berkas.size === 0) {
    return balasGalat(400, "isian_salah", "Pilih rekaman suara atau foto nota.");
  }
  const mimeType = berkas.type.split(";")[0].trim().toLowerCase();
  if (!JENIS_BERKAS.has(mimeType)) {
    return balasGalat(415, "jenis_berkas_tidak_didukung", "Kirim rekaman WAV atau foto JPEG, PNG, atau WebP.");
  }
  if (berkas.size > MAKS_BERKAS) return terlaluBesar();
  return { data: new Uint8Array(await berkas.arrayBuffer()), mimeType };
}

export function POST(permintaan: NextRequest) {
  return layaniWeb(permintaan, async (accountId) => {
    const multipart = permintaan.headers.get("content-type")?.toLowerCase().startsWith("multipart/form-data");
    let hasil;
    if (multipart) {
      if (!asalSama(permintaan)) return balasAsalDitolak();
      const berkas = await bacaBerkas(permintaan);
      if (berkas instanceof Response) return berkas;
      hasil = await tambahDariBerkas(accountId, berkas);
    } else {
      const isi = TambahSchema.safeParse(await permintaan.json().catch(() => null));
      if (!isi.success) {
        const terlaluPanjang = isi.error.issues.find((masalah) => masalah.code === "too_big");
        return balasGalat(400, "isian_salah", terlaluPanjang?.message ?? "Tempel atau ketik teks pesanan.");
      }
      hasil = await tambahDariTeks(accountId, isi.data.teks);
    }
    switch (hasil.status) {
      case "ok": return { draftId: hasil.draftId };
      case "bukan_pesanan": return balasGalat(400, "bukan_pesanan", "Pesan ini sepertinya bukan pesanan. Periksa teks yang ditempel.");
      // Pertanyaan pesanan di Tambah diperlakukan seperti bukan pesanan.
      case "tanya_pesanan": return balasGalat(400, "bukan_pesanan", TEKS_TANYA_WEB);
      case "banyak_pesanan": return balasGalat(400, "banyak_pesanan", TEKS_BANYAK_PESANAN_WEB);
      case "tanpa_sasaran": return balasGalat(400, "pesanan_tidak_ada", hasil.pesan);
      case "batas_pemakaian": return balasGalat(429, "batas_pemakaian", TEKS_BATAS_PEMAKAIAN);
      case "gagal_baca": return balasGalat(500, "gagal_baca", "Teks pesanan belum bisa dibaca. Coba lagi.");
    }
  });
}
