/** Laju sampel rekaman yang dikirim ke server (kontrak POST /api/web/tambah). */
export const LAJU_SAMPEL_WAV = 16_000;

/**
 * Menulis sampel mono (-1..1) menjadi berkas WAV PCM 16-bit little-endian.
 * Header RIFF 44 bita, lalu data. Sampel di luar rentang dipotong.
 */
export function kodeWav(sampel: Float32Array, lajuSampel = LAJU_SAMPEL_WAV): ArrayBuffer {
  const bitaPerSampel = 2;
  const panjangData = sampel.length * bitaPerSampel;
  const buffer = new ArrayBuffer(44 + panjangData);
  const view = new DataView(buffer);

  tulisTeks(view, 0, "RIFF");
  view.setUint32(4, 36 + panjangData, true);
  tulisTeks(view, 8, "WAVE");
  tulisTeks(view, 12, "fmt ");
  view.setUint32(16, 16, true); // ukuran blok fmt
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, lajuSampel, true);
  view.setUint32(28, lajuSampel * bitaPerSampel, true); // bita per detik
  view.setUint16(32, bitaPerSampel, true); // block align
  view.setUint16(34, 16, true); // bit per sampel
  tulisTeks(view, 36, "data");
  view.setUint32(40, panjangData, true);

  for (let i = 0; i < sampel.length; i++) {
    const nilai = Math.max(-1, Math.min(1, sampel[i] || 0));
    view.setInt16(44 + i * bitaPerSampel, nilai < 0 ? nilai * 0x8000 : nilai * 0x7fff, true);
  }
  return buffer;
}

function tulisTeks(view: DataView, posisi: number, teks: string) {
  for (let i = 0; i < teks.length; i++) view.setUint8(posisi + i, teks.charCodeAt(i));
}
