import { describe, expect, it } from "vitest";
import { ekstraksi, kirim, pesanan } from "@/lib/periksa/contoh";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import {
  pilihSasaranSelesai, TEKS_SELESAI_NAMA_BELUM_JELAS, TEKS_SELESAI_SATU_PER_SATU, TEKS_SELESAI_TANPA_NAMA,
} from "./buat-draf-selesai";

// Minggu, 6 Des, 18.00 WIB.
const SEKARANG = new Date("2026-12-06T18:00:00+07:00");
const aktif = (id: string, nama: string, tanggal: string, ubahan: Partial<PesananAktif> = {}): PesananAktif =>
  ({ ...pesanan(id, nama, tanggal), status: "aktif", dibayar: 0, ...ubahan });
const minta = (nama: string | null, teks: string, ubahan: Parameters<typeof ekstraksi>[0] = {}) =>
  ekstraksi({ intent: "selesai", pelanggan: { nama, bukti: nama }, ...ubahan });

const RINA = aktif("rina-6", "Bu Rina", "2026-12-06");
const RINA_DEPAN = aktif("rina-13", "Bu Rina", "2026-12-13");
const BUDI = aktif("budi-6", "Pak Budi", "2026-12-06", { jamKirim: "15:00" });

describe("sasaran tandai selesai dari WhatsApp", () => {
  it("nama ada: satu kartu untuk pesanan yang sudah lewat atau hari ini, bukan yang mendatang", () => {
    const teks = "pesanan bu rina sudah diantar";
    const hasil = pilihSasaranSelesai(minta("bu rina", teks), teks, [RINA, RINA_DEPAN, BUDI], SEKARANG);
    expect(hasil).toMatchObject({ orderId: "rina-6", sasaran: RINA, pertanyaan: [] });
    if (!("data" in hasil)) throw new Error("harus kartu");
    expect(hasil.data).toMatchObject({ intent: "selesai", item: [], bayar: { status: null, nominal: null } });
    expect(hasil.pemeriksaan).toEqual([{ kolom: "sasaran", lulus: true, pesan: "Pesanan ditemukan." }]);
  });

  it("nama tidak ada: dijawab tanpa kartu, dengan saran nama mirip", () => {
    const teks = "pak zulkifli sudah ambil";
    expect(pilihSasaranSelesai(minta("pak zulkifli", teks), teks, [RINA, BUDI], SEKARANG))
      .toEqual({ pesan: "Tidak ada pesanan aktif atas nama pak zulkifli sampai hari ini." });
    const mirip = "bu rini sudah ambil";
    const hasil = pilihSasaranSelesai(minta("bu rini", mirip), mirip, [RINA], SEKARANG);
    expect("pesan" in hasil && hasil.pesan).toContain("Maksudnya Bu Rina (Minggu");
  });

  it("nama ganda: daftar pilihan; tanggal atau jam yang disebut memilih satu", () => {
    const kemarin = aktif("rina-5", "Bu Rina", "2026-12-05");
    const teks = "bu rina sudah diantar";
    const hasil = pilihSasaranSelesai(minta("bu rina", teks), teks, [kemarin, RINA], SEKARANG);
    expect("pesan" in hasil && hasil.pesan.split("\n")).toEqual([
      "Pesanan yang mana?",
      expect.stringContaining("Bu Rina (Sabtu, 5 Des"),
      expect.stringContaining("Bu Rina (Minggu, 6 Des"),
      "Kirim ulang dengan tanggal pesanan atau sebut “yang jam …”.",
    ]);
    const bertanggal = minta("bu rina", teks, { kirim: kirim({ tanggal: "2026-12-05", frasa_tanggal: "kemarin" }) });
    expect(pilihSasaranSelesai(bertanggal, "bu rina kemarin sudah diantar", [kemarin, RINA], SEKARANG))
      .toMatchObject({ orderId: "rina-5" });
  });

  it("'yang minggu sudah dikirim semua': daftar dan minta satu per satu, tidak menandai banyak sekaligus", () => {
    const teks = "yang minggu sudah dikirim semua";
    // AI bisa membaca "minggu" sebagai Minggu depan; program memakai Minggu terakhir sampai hari ini.
    const data = minta(null, teks, { kirim: kirim({ tanggal: "2026-12-13", frasa_tanggal: "minggu" }) });
    const hasil = pilihSasaranSelesai(data, teks, [RINA, BUDI, RINA_DEPAN], SEKARANG);
    expect("pesan" in hasil && hasil.pesan.split("\n")).toEqual([
      "Ada 2 pesanan aktif untuk Minggu, 6 Des:",
      expect.stringContaining("Bu Rina"),
      expect.stringContaining("Pak Budi"),
      TEKS_SELESAI_SATU_PER_SATU,
    ]);
    expect(pilihSasaranSelesai(data, teks, [RINA], SEKARANG)).toMatchObject({ orderId: "rina-6" });
    expect(pilihSasaranSelesai(data, teks, [], SEKARANG)).toEqual({ pesan: "Tidak ada pesanan aktif untuk Minggu, 6 Des." });
  });

  it("tanpa nama dan tanpa tanggal, atau nama tidak tertulis di pesan: bertanya, tanpa kartu", () => {
    const teks = "sudah diantar semua";
    expect(pilihSasaranSelesai(minta(null, teks), teks, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_TANPA_NAMA });
    const karangan = ekstraksi({ intent: "selesai", pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" } });
    expect(pilihSasaranSelesai(karangan, teks, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_NAMA_BELUM_JELAS });
  });

  it("yang sudah selesai dijawab sudah ditandai; lebih dari 14 hari tidak dicari", () => {
    const teks = "bu rina sudah ambil";
    expect(pilihSasaranSelesai(minta("bu rina", teks), teks, [{ ...RINA, status: "selesai" }], SEKARANG))
      .toEqual({ pesan: "Pesanan bu rina sudah ditandai selesai." });
    expect(pilihSasaranSelesai(minta("bu rina", teks), teks, [aktif("lama", "Bu Rina", "2026-11-21")], SEKARANG))
      .toMatchObject({ pesan: expect.stringContaining("Tidak ada pesanan aktif") });
    expect(pilihSasaranSelesai(minta("bu rina", teks), teks, [aktif("lama", "Bu Rina", "2026-11-22")], SEKARANG))
      .toMatchObject({ orderId: "lama" });
  });
});
