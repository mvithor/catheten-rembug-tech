import { describe, expect, it } from "vitest";
import { BATAS_BERKAS, namaBerkas, periksaBerkas } from "./berkas";
import { ukuranFoto } from "./foto";
import { campurMono, turunkanSampel } from "./sampel";
import { formatDurasi } from "./suara";
import { kodeWav } from "./wav";

const teks = (view: DataView, awal: number, panjang: number) =>
  String.fromCharCode(...Array.from({ length: panjang }, (_, i) => view.getUint8(awal + i)));

describe("kodeWav", () => {
  it("menulis header RIFF WAV mono 16 kHz 16-bit dengan panjang data yang benar", () => {
    const sampel = new Float32Array([0, 0.5, -0.5, 1, -1, 2]);
    const buffer = kodeWav(sampel, 16_000);
    const view = new DataView(buffer);

    expect(buffer.byteLength).toBe(44 + sampel.length * 2);
    expect(teks(view, 0, 4)).toBe("RIFF");
    expect(view.getUint32(4, true)).toBe(36 + sampel.length * 2);
    expect(teks(view, 8, 4)).toBe("WAVE");
    expect(teks(view, 12, 4)).toBe("fmt ");
    expect(view.getUint32(16, true)).toBe(16);
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // mono
    expect(view.getUint32(24, true)).toBe(16_000);
    expect(view.getUint32(28, true)).toBe(32_000);
    expect(view.getUint16(32, true)).toBe(2);
    expect(view.getUint16(34, true)).toBe(16);
    expect(teks(view, 36, 4)).toBe("data");
    expect(view.getUint32(40, true)).toBe(sampel.length * 2);
  });

  it("mengubah sampel ke PCM 16-bit dan memotong nilai di luar rentang", () => {
    const view = new DataView(kodeWav(new Float32Array([0, 1, -1, 2, -3])));
    expect([0, 1, 2, 3, 4].map((i) => view.getInt16(44 + i * 2, true))).toEqual([0, 32767, -32768, 32767, -32768]);
  });
});

describe("turunkanSampel", () => {
  it("menurunkan 48 kHz ke 16 kHz dengan panjang sepertiga dan rata-rata per jendela", () => {
    const masukan = Float32Array.from({ length: 48_000 }, (_, i) => (i % 3) - 1); // -1, 0, 1 berulang
    const hasil = turunkanSampel(masukan, 48_000, 16_000);
    expect(hasil.length).toBe(16_000);
    expect(Array.from(hasil.slice(0, 4))).toEqual([0, 0, 0, 0]);
  });

  it("menangani rasio tidak bulat 44,1 kHz", () => {
    const masukan = new Float32Array(44_100).fill(0.25);
    const hasil = turunkanSampel(masukan, 44_100, 16_000);
    expect(hasil.length).toBe(16_000);
    expect(hasil.every((nilai) => Math.abs(nilai - 0.25) < 1e-6)).toBe(true);
  });

  it("tidak menaikkan laju dan menolak laju tidak sah", () => {
    const masukan = new Float32Array([0.1, 0.2]);
    expect(turunkanSampel(masukan, 16_000, 16_000)).toBe(masukan);
    expect(turunkanSampel(masukan, 8_000, 16_000)).toBe(masukan);
    expect(() => turunkanSampel(masukan, 0, 16_000)).toThrow(RangeError);
  });

  it("mencampur stereo menjadi mono", () => {
    const hasil = campurMono([new Float32Array([1, 0.5]), new Float32Array([0, -0.5])]);
    expect(Array.from(hasil)).toEqual([0.5, 0]);
  });
});

describe("periksaBerkas", () => {
  it("menolak berkas lebih dari 5 MB di klien", () => {
    const pas = new Blob([new Uint8Array(BATAS_BERKAS)], { type: "image/jpeg" });
    const lebih = new Blob([new Uint8Array(BATAS_BERKAS + 1)], { type: "image/jpeg" });
    expect(periksaBerkas(pas)).toBeNull();
    expect(periksaBerkas(lebih)).toBe("Berkas terlalu besar. Maksimum 5 MB.");
  });

  it("menolak jenis di luar kontrak dan berkas kosong", () => {
    expect(periksaBerkas(new Blob(["x"], { type: "audio/webm" }))).toBe("Jenis berkas belum didukung.");
    expect(periksaBerkas(new Blob([], { type: "audio/wav" }))).toMatch(/kosong/);
    expect(periksaBerkas(new Blob(["x"], { type: "audio/wav" }))).toBeNull();
  });

  it("memberi nama berkas sesuai jenis", () => {
    expect(namaBerkas(new Blob(["x"], { type: "audio/wav" }))).toBe("rekaman.wav");
    expect(namaBerkas(new Blob(["x"], { type: "image/jpeg" }))).toBe("nota.jpg");
  });
});

describe("ukuranFoto dan formatDurasi", () => {
  it("memperkecil sisi terpanjang ke 1600 px tanpa memperbesar foto kecil", () => {
    expect(ukuranFoto(4032, 3024)).toEqual({ lebar: 1600, tinggi: 1200 });
    expect(ukuranFoto(3024, 4032)).toEqual({ lebar: 1200, tinggi: 1600 });
    expect(ukuranFoto(800, 600)).toEqual({ lebar: 800, tinggi: 600 });
  });

  it("menulis hitung waktu m:ss", () => {
    expect(formatDurasi(0)).toBe("0:00");
    expect(formatDurasi(12.7)).toBe("0:12");
    expect(formatDurasi(90)).toBe("1:30");
  });
});
