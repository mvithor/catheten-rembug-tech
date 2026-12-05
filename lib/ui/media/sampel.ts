/** Rata-rata semua saluran menjadi satu saluran mono. */
export function campurMono(saluran: readonly Float32Array[]): Float32Array {
  if (saluran.length === 0) return new Float32Array(0);
  if (saluran.length === 1) return saluran[0];
  const panjang = Math.min(...saluran.map((s) => s.length));
  const hasil = new Float32Array(panjang);
  for (const s of saluran) {
    for (let i = 0; i < panjang; i++) hasil[i] += s[i] / saluran.length;
  }
  return hasil;
}

/**
 * Menurunkan laju sampel dengan merata-ratakan sampel asal di tiap jendela keluaran
 * (penyaring kotak sederhana agar tidak terjadi aliasing kasar pada suara).
 * Bila laju asal sama atau lebih rendah, sampel dikembalikan tanpa diubah.
 */
export function turunkanSampel(masukan: Float32Array, lajuAsal: number, lajuTujuan: number): Float32Array {
  if (!(lajuAsal > 0) || !(lajuTujuan > 0)) throw new RangeError("Laju sampel tidak sah.");
  if (lajuTujuan >= lajuAsal) return masukan;

  const rasio = lajuAsal / lajuTujuan;
  const panjang = Math.floor(masukan.length / rasio);
  const hasil = new Float32Array(panjang);
  for (let i = 0; i < panjang; i++) {
    const awal = Math.floor(i * rasio);
    const akhir = Math.min(masukan.length, Math.floor((i + 1) * rasio));
    let jumlah = 0;
    for (let j = awal; j < akhir; j++) jumlah += masukan[j];
    hasil[i] = akhir > awal ? jumlah / (akhir - awal) : masukan[awal] ?? 0;
  }
  return hasil;
}
