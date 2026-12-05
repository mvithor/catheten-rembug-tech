// Ringkasan pesanan sasaran untuk WhatsApp. lib/periksa/sasaran.ts menghasilkan teks polos untuk web;
// di sini nama dan menu dari data pengguna dibersihkan dari tanda format dan baris baru.
import { formatJam, formatTanggal } from "@/lib/format";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import { bersih, potongAman } from "./format-wa";

/** "Bu Rina (Sen, 7 Des, Paket A 10)": satu baris, bersih. */
export function ringkasSasaranWa(p: PesananAktif, pakaiJam = false, batas = 135) {
  const tanggal = p.tanggalKirim ? formatTanggal(p.tanggalKirim) : "tanggal belum dicatat";
  const teks = `${bersih(p.namaTampil)} (${[
    pakaiJam ? tanggal : tanggal.split(",")[0],
    pakaiJam && p.jamKirim ? `jam ${formatJam(p.jamKirim)}` : null,
    p.item.map((i) => `${bersih(i.namaMenu)} ${i.jumlah}`).join(" + "),
  ].filter(Boolean).join(", ")})`;
  return potongAman(teks, batas);
}

/** "Maksudnya A atau B?", paling banyak tiga. */
export const teksSaranSasaranWa = (daftar: PesananAktif[]) =>
  `Maksudnya ${daftar.slice(0, 3).map((p) => ringkasSasaranWa(p)).join(" atau ")}?`;
