// Batas panjang isian AI (pagar luar topik). Fungsi murni.
// Isian yang terlalu panjang hampir pasti bukan nama, alamat, atau menu, misalnya
// permintaan menulis puisi yang tersalin sebagai nama pelanggan.
import type { EkstraksiV1 } from "@/lib/kontrak";

export const BATAS_ISIAN = { nama: 60, kataNama: 6, alamat: 200, item: 60, transkrip: 4000 } as const;

export type TemuanBatas = {
  kolom: string;
  pesan: string;
  /** Kelompok urutan tanya di `periksa`. */
  tanya: { jenis: "nama" | "kirim" | "item"; teks: string };
};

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
      pesan: "Isian ini tidak tampak seperti nama.",
      tanya: { jenis: "nama", teks: "Atas nama siapa?" },
    });
  }

  const alamat = data.kirim.alamat;
  if (alamat && alamat.length > BATAS_ISIAN.alamat) {
    data.kirim.alamat = potong(alamat, BATAS_ISIAN.alamat);
    temuan.push({
      kolom: "kirim.alamat",
      pesan: "Isian ini tidak tampak seperti alamat.",
      tanya: { jenis: "kirim", teks: "Diantar ke alamat mana?" },
    });
  }

  data.item.forEach((item, i) => {
    const panjang = [item.teks, item.menu].some((teks) => teks && teks.length > BATAS_ISIAN.item);
    if (!panjang) return;
    if (item.teks) item.teks = potong(item.teks, BATAS_ISIAN.item);
    if (item.menu) item.menu = potong(item.menu, BATAS_ISIAN.item);
    temuan.push({
      kolom: `item.${i}.menu`,
      pesan: "Isian ini tidak tampak seperti menu.",
      tanya: { jenis: "item", teks: "Menu yang mana?" },
    });
  });

  return { data, temuan };
}
