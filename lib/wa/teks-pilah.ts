// Balasan saat satu pesan memuat beberapa pesanan. Bot tidak menebak pembagiannya.
export const TEKS_BANYAK_PESANAN =
  "Pesan ini memuat lebih dari satu pesanan. Kirim satu pesan untuk satu pesanan, supaya tiap pesanan punya kartunya sendiri.";

export const TEKS_BANYAK_PESANAN_WEB = "Teks ini memuat lebih dari satu pesanan. Tempel satu pesanan setiap kali.";

export const teksKartuSenama = (jumlah: number, nama: string) =>
  `Ada ${jumlah} kartu menunggu atas nama ${nama}. Balas (geser) kartu yang dimaksud, lalu kirim perubahannya.`;
