// Batas panjang isian AI (pagar luar topik). Fungsi murni.
// Isian yang terlalu panjang hampir pasti bukan nama, alamat, atau menu, misalnya
// permintaan menulis puisi yang tersalin sebagai nama pelanggan.
import { PESAN_LEBIH_SISA, PESAN_LUNAS_KURANG } from "./rencana-bayar";
import type { EkstraksiV1 } from "@/lib/kontrak";
import { tanyaTanggalKirim } from "./tanggal";

export const BATAS_ISIAN = { nama: 60, kataNama: 6, alamat: 200, item: 60, transkrip: 4000 } as const;
export const KOLOM_ANGKA_BELUM_DIPAKAI = "angka.belum_dipakai";
export const pesanAngkaBelumDipakai = (pemeriksaan: { kolom: string; lulus: boolean; pesan: string }[]) =>
  pemeriksaan.find(({ kolom, lulus }) => kolom === KOLOM_ANGKA_BELUM_DIPAKAI && !lulus)?.pesan;

export type TemuanBatas = {
  kolom: string;
  pesan: string;
  /** Kelompok urutan tanya di `periksa`. */
  tanya: { jenis: "nama" | "kirim" | "item"; teks: string };
};

// Pesan dan pertanyaan kegagalan batas; dipakai ulang untuk menahan Setujui lewat WhatsApp.
const NAMA = { pesan: "Isian ini tidak tampak seperti nama.", tanya: "Atas nama siapa?" };
const ALAMAT = { pesan: "Isian ini tidak tampak seperti alamat.", tanya: "Diantar ke alamat mana?" };
const MENU = { pesan: "Isian ini tidak tampak seperti menu.", tanya: "Menu yang mana?" };

const potong = (teks: string, batas: number) => (teks.length > batas ? teks.slice(0, batas).trimEnd() : teks);
const banyakKata = (teks: string) => teks.split(/\s+/).filter(Boolean).length;

/** Memotong isian yang melewati batas dan mengembalikan kolom yang harus gagal. */
export function periksaBatas(ekstraksi: EkstraksiV1): { data: EkstraksiV1; temuan: TemuanBatas[] } {
  const data = structuredClone(ekstraksi);
  const temuan: TemuanBatas[] = [];
  if (data.transkrip) data.transkrip = potong(data.transkrip, BATAS_ISIAN.transkrip);
  if (data.intent === "bukan_pesanan") return { data, temuan };

  const nama = data.pelanggan.nama;
  if (nama && (nama.length > BATAS_ISIAN.nama || banyakKata(nama) > BATAS_ISIAN.kataNama)) {
    data.pelanggan.nama = potong(nama, BATAS_ISIAN.nama);
    temuan.push({
      kolom: "pelanggan.nama",
      pesan: NAMA.pesan,
      tanya: { jenis: "nama", teks: NAMA.tanya },
    });
  }

  const alamat = data.kirim.alamat;
  if (alamat && alamat.length > BATAS_ISIAN.alamat) {
    data.kirim.alamat = potong(alamat, BATAS_ISIAN.alamat);
    temuan.push({
      kolom: "kirim.alamat",
      pesan: ALAMAT.pesan,
      tanya: { jenis: "kirim", teks: ALAMAT.tanya },
    });
  }

  data.item.forEach((item, i) => {
    const panjang = [item.teks, item.menu].some((teks) => teks && teks.length > BATAS_ISIAN.item);
    if (!panjang) return;
    if (item.teks) item.teks = potong(item.teks, BATAS_ISIAN.item);
    if (item.menu) item.menu = potong(item.menu, BATAS_ISIAN.item);
    temuan.push({
      kolom: `item.${i}.menu`,
      pesan: MENU.pesan,
      tanya: { jenis: "item", teks: MENU.tanya },
    });
  });

  return { data, temuan };
}

/** Kegagalan batas hanya terlihat saat nilai pertama kali dipotong, jadi harus dibawa dari hasil lama. */
export const gagalBatas = ({ lulus, pesan }: { lulus: boolean; pesan: string }) =>
  !lulus && [NAMA.pesan, ALAMAT.pesan, MENU.pesan].includes(pesan);

/**
 * Kegagalan yang harus dibereskan sebelum draf boleh disetujui. Null bila tidak ada.
 */
export function tanyaSebelumSetujui(pemeriksaan: { kolom: string; lulus: boolean; pesan: string }[]): string | null {
  const tanya = new Set<string>();
  const tanggal = tanyaTanggalKirim(pemeriksaan);
  if (tanggal) tanya.add(tanggal);
  for (const { kolom, lulus, pesan } of pemeriksaan) {
    if (lulus) continue;
    if (kolom === "pelanggan.nama") tanya.add(NAMA.tanya);
    else if (kolom === "kirim.alamat" && pesan === ALAMAT.pesan) tanya.add(ALAMAT.tanya);
    else if (/^item\.\d+\.menu$/.test(kolom) && pesan === MENU.pesan) tanya.add(MENU.tanya);
    else if (kolom === "bayar.nominal" && (pesan === PESAN_LUNAS_KURANG || pesan === PESAN_LEBIH_SISA)) tanya.add(pesan);
    else if (kolom === KOLOM_ANGKA_BELUM_DIPAKAI) tanya.add(pesan);
  }
  return tanya.size ? [...tanya].join("\n") : null;
}
