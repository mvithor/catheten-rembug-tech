// Balasan saat satu pesan memuat beberapa pesanan, atau koreksi menunjuk beberapa kartu senama.
// Bot tidak menebak pembagiannya.
import { bersih, tebal } from "./format-wa";
import { tidakDiproses } from "./teks-hasil";

export const TEKS_BANYAK_PESANAN = tidakDiproses(
  "Beberapa pesanan",
  "Pesan ini memuat lebih dari satu pesanan.",
  "Kirim satu pesan untuk satu pesanan, supaya tiap pesanan punya kartunya sendiri.",
);

export const TEKS_BANYAK_PESANAN_WEB = "Teks ini memuat lebih dari satu pesanan. Tempel satu pesanan setiap kali.";

export const teksKartuSenama = (jumlah: number, nama: string) => tidakDiproses(
  "Kartu senama",
  `Ada ${jumlah} kartu menunggu atas nama ${tebal(bersih(nama))}.`,
  "Balas (geser) kartu yang dimaksud, lalu kirim perubahannya.",
);
