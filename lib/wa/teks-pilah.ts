// Balasan saat satu pesan memuat beberapa pesanan. Bot tidak menebak pembagiannya.
import { tidakDiproses } from "./teks-hasil";

export const TEKS_BANYAK_PESANAN = tidakDiproses(
  "Beberapa pesanan",
  "Pesan ini memuat lebih dari satu pesanan.",
  "Kirim satu pesan untuk satu pesanan, supaya tiap pesanan punya kartunya sendiri.",
);
