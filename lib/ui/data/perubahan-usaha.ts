import { jenisIsianUsaha, type PerubahanDataUsaha } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";

const satuBaris = (teks: string) => teks.replace(/\s+/g, " ").trim();
const nilaiTeks = (teks: string | null) => teks ? satuBaris(teks) : "Belum diisi";
const hargaPerSatuan = (harga: number, satuan: string) => `${formatUang(harga)} per ${satuan}`;

export function ringkasPerubahanUsaha(perubahan: PerubahanDataUsaha) {
  const { aksi, nama, lama, baru } = perubahan;
  const menu = jenisIsianUsaha({ aksi }) === "ubah_menu";
  const judul = `${menu ? "Menu" : "Pelanggan"} ${satuBaris(nama)}`;
  const catatan = aksi === "harga" ? "Periksa kartu terbaru untuk menyetujui pesanan yang masih menunggu."
    : aksi === "nonaktif" ? "Draf menunggu dan pesanan aktif masih bisa memakai menu ini."
    : menu ? "Berlaku untuk pesanan baru." : null;
  const isi = (label: string, lama: string, baru: string) => ({ judul, label, lama, baru, catatan });
  switch (aksi) {
    case "alamat": return isi("Alamat", nilaiTeks(lama), nilaiTeks(baru));
    case "telepon": return isi("Nomor telepon", nilaiTeks(lama), nilaiTeks(baru));
    case "nama_lain": return isi("Nama lain", nilaiTeks(lama.join(", ")), nilaiTeks(baru.join(", ")));
    case "harga": return isi("Harga", hargaPerSatuan(lama, perubahan.satuan), hargaPerSatuan(baru, perubahan.satuan));
    case "nonaktif": return isi("Status menu", "Bisa dipesan", "Tidak bisa dipesan");
    case "tambah": return isi("Menu baru", "Belum ada di daftar menu", `${hargaPerSatuan(baru.harga, baru.satuan)}, bisa dipesan`);
  }
}
