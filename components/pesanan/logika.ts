import type { CaraKirim, PesananRingkas, SumberPesanan } from "@/lib/kontrak";
import { formatTanggal } from "@/lib/format";

export const LABEL_CARA: Record<CaraKirim, string> = { diantar: "Kirim", diambil: "Ambil sendiri" };
export const LABEL_SUMBER: Record<SumberPesanan, string> = {
  chat: "Chat",
  suara: "Voice note",
  foto: "Foto nota",
  web: "Web",
};

export const isiPesanan = (item: PesananRingkas["item"], satuan = "") =>
  item.map((i) => `${i.namaMenu} × ${i.jumlah}${satuan}`).join(", ");

/** "14 Des", dipotong dari format K6 "Senin, 14 Des". */
export const hariBulan = (tanggal: string) => formatTanggal(tanggal).split(", ")[1];

export function labelRentang(dari?: string, sampai?: string): string {
  if (!dari || !sampai) return "Semua tanggal";
  if (dari === sampai) return hariBulan(dari);
  const awal = dari.slice(0, 7) === sampai.slice(0, 7) ? String(Number(dari.slice(8))) : hariBulan(dari);
  return `${awal} sampai ${hariBulan(sampai)}`;
}

/** Centang "Kirim" dan "Ambil sendiri". Tanpa saringan berarti keduanya tercentang. */
export function gantiCara(sekarang: CaraKirim | undefined, ditekan: CaraKirim): CaraKirim | undefined {
  const lain: CaraKirim = ditekan === "diantar" ? "diambil" : "diantar";
  if (sekarang === undefined) return lain;
  return undefined;
}

export type KelompokTanggal = { tanggal: string; baris: PesananRingkas[]; totalBox: number };

/** Baris sudah terurut menurut tanggal kirim. */
export function kelompokPerTanggal(baris: PesananRingkas[]): KelompokTanggal[] {
  const kelompok: KelompokTanggal[] = [];
  for (const pesanan of baris) {
    let akhir = kelompok.at(-1);
    if (akhir?.tanggal !== pesanan.tanggalKirim) {
      akhir = { tanggal: pesanan.tanggalKirim, baris: [], totalBox: 0 };
      kelompok.push(akhir);
    }
    akhir.baris.push(pesanan);
    // Pesanan batal tetap tampil di daftar, tetapi box-nya tidak dimasak.
    if (pesanan.status !== "batal") akhir.totalBox += pesanan.totalBox;
  }
  return kelompok;
}

/** Memecah pesan asli menjadi potongan biasa dan potongan bukti (stabilo). */
export function potongKutipan(teks: string, bukti: string[]): { teks: string; sorot: boolean }[] {
  const rentang = bukti
    .map((b) => [teks.indexOf(b), teks.indexOf(b) + b.length])
    .filter(([awal, akhir]) => awal >= 0 && akhir > awal)
    .sort((a, b) => a[0] - b[0]);

  const hasil: { teks: string; sorot: boolean }[] = [];
  let posisi = 0;
  for (const [awal, akhir] of rentang) {
    if (akhir <= posisi) continue;
    const mulai = Math.max(awal, posisi);
    if (mulai > posisi) hasil.push({ teks: teks.slice(posisi, mulai), sorot: false });
    hasil.push({ teks: teks.slice(mulai, akhir), sorot: true });
    posisi = akhir;
  }
  if (posisi < teks.length) hasil.push({ teks: teks.slice(posisi), sorot: false });
  return hasil;
}
