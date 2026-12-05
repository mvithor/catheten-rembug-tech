import { campurMono, turunkanSampel } from "./sampel";
import { kodeWav, LAJU_SAMPEL_WAV } from "./wav";

/** Durasi rekaman maksimum dalam detik (kontrak POST /api/web/tambah). */
export const DURASI_REKAM_MAKS = 90;

/** Format MediaRecorder yang dicoba berurutan: webm di Chrome, mp4 di Safari. */
const FORMAT_REKAM = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

export function pilihFormatRekam(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") return undefined;
  // Safari (termasuk semua browser di iPhone) paling andal mengurai rekaman mp4 miliknya sendiri.
  const ua = typeof navigator === "undefined" ? "" : navigator.userAgent;
  const safari = /iPad|iPhone|iPod/.test(ua) || /^((?!chrome|chromium|android|edg).)*safari/i.test(ua);
  const urutan = safari ? ["audio/mp4", ...FORMAT_REKAM.filter((f) => f !== "audio/mp4")] : FORMAT_REKAM;
  return urutan.find((format) => MediaRecorder.isTypeSupported(format));
}

/** Hitung waktu rekam "m:ss" (0:00 sampai 1:30). */
export function formatDurasi(detik: number): string {
  const utuh = Math.max(0, Math.floor(detik));
  return `${Math.floor(utuh / 60)}:${String(utuh % 60).padStart(2, "0")}`;
}

/** Mengubah rekaman MediaRecorder (webm/mp4) menjadi WAV mono 16 kHz PCM 16-bit. */
export async function rekamanKeWav(rekaman: Blob): Promise<Blob> {
  const Konteks = globalThis.OfflineAudioContext
    ?? (globalThis as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  if (!Konteks) throw new Error("Browser ini belum bisa mengolah rekaman.");

  const data = await rekaman.arrayBuffer();
  const konteks = new Konteks(1, 1, 44_100);
  const audio = await new Promise<AudioBuffer>((selesai, gagal) => {
    // Bentuk callback tetap dipakai agar Safari lama yang belum mengembalikan Promise ikut jalan.
    const janji = konteks.decodeAudioData(data, selesai, gagal);
    janji?.catch(gagal);
  });

  const saluran = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const batas = Math.min(audio.length, Math.ceil(audio.sampleRate * DURASI_REKAM_MAKS));
  const mono = campurMono(saluran).subarray(0, batas);
  const sampel = turunkanSampel(mono, audio.sampleRate, LAJU_SAMPEL_WAV);
  return new Blob([kodeWav(sampel, LAJU_SAMPEL_WAV)], { type: "audio/wav" });
}
