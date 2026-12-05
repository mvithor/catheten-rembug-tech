import { balasGalat } from "@/lib/layanan/sesi";
import type { putuskanDraf } from "@/lib/proses/setujui";

export function balasPutusanDraf(hasil: Awaited<ReturnType<typeof putuskanDraf>>) {
  switch (hasil.status) {
    case "disetujui": return { orderId: hasil.orderId };
    case "ditolak": return { ok: true };
    case "tidak_ada": return balasGalat(404, "draf_tidak_ada", "Draf tidak ditemukan.");
    case "belum_lengkap": return balasGalat(409, "draf_belum_lengkap", hasil.pesan);
    case "kartu_belum_dilihat":
    case "kartu_basi": return balasGalat(409, "kartu_diperbarui", "Kartu ini sudah diperbarui. Periksa sebelum menyetujui.");
    case "sudah_diputus": return balasGalat(409, "draf_sudah_diputus", "Draf ini sudah diputuskan.");
  }
}
