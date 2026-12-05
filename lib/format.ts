// Satu-satunya tempat format K6: "Jumat, 11 Des", "10.00", "Rp500.000".
// Fungsi murni tanpa impor server, aman dipakai di klien.

const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Masukan "YYYY-MM-DD". */
export function formatTanggal(tanggal: string): string {
  const d = new Date(`${tanggal}T00:00:00Z`);
  return `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}`;
}

/** Masukan "HH:MM" atau "HH:MM:SS". */
export const formatJam = (jam: string) => jam.slice(0, 5).replace(":", ".");

export const formatUang = (nilai: number) => `Rp${String(nilai).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
