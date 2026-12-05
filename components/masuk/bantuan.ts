// Pembantu halaman masuk. Aman dipakai server maupun klien.
import { ApiWebError } from "@/lib/ui/api";

/** Nomor tidak ditulis di repo: pemanggil mengambilnya dari lingkungan server. */
export function tautanWhatsApp(nomor: string | undefined) {
  return `https://wa.me/${(nomor ?? "").replace(/\D/g, "")}`;
}

export function pesanGagalMasuk(sebab: unknown) {
  if (sebab instanceof ApiWebError && sebab.galat === "kode_salah") {
    return { pesan: "Kode demo tidak dikenali. Periksa lagi huruf dan angkanya, misalnya O dan 0.", kodeSalah: true };
  }
  return {
    pesan: sebab instanceof Error ? sebab.message : "Masuk belum berhasil. Coba lagi.",
    kodeSalah: false,
  };
}
