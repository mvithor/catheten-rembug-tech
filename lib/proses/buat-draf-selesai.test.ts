import { describe, expect, it } from "vitest";
import { ekstraksi, kirim, pesanan } from "@/lib/periksa/contoh";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import {
  pilihSasaranSelesai, TEKS_SELESAI_MENDATANG, TEKS_SELESAI_TIDAK_JELAS, TEKS_SELESAI_NAMA_BELUM_JELAS, TEKS_SELESAI_TANPA_NAMA,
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
      .toMatchInlineSnapshot(`
        {
          "pesan": "*TIDAK DIPROSES · Pesanan tidak ditemukan*
        Tidak ada pesanan aktif atas nama *pak zulkifli* sampai hari ini.",
        }
      `);
    const mirip = "bu rini sudah ambil";
    const hasil = pilihSasaranSelesai(minta("bu rini", mirip), mirip, [RINA], SEKARANG);
    expect("pesan" in hasil && hasil.pesan).toContain("Maksudnya Bu Rina (Minggu");
  });

  it("nama ganda: daftar pilihan; tanggal atau jam yang disebut memilih satu", () => {
    const kemarin = aktif("rina-5", "Bu Rina", "2026-12-05");
    const teks = "bu rina sudah diantar";
    const hasil = pilihSasaranSelesai(minta("bu rina", teks), teks, [kemarin, RINA], SEKARANG);
    expect("pesan" in hasil && hasil.pesan.split("\n")).toMatchInlineSnapshot(`
      [
        "*PERLU JAWABAN · Pesanan yang mana*",
        "Ada 2 pesanan atas nama bu rina:",
        "",
        "• Bu Rina (Sabtu, 5 Des, jam 11.00, Snack Box 20)",
        "• Bu Rina (Minggu, 6 Des, jam 11.00, Snack Box 20)",
        "",
        "_Kirim ulang dengan tanggal pesanan atau sebut “yang jam …”._",
      ]
    `);
    const bertanggal = minta("bu rina", teks, { kirim: kirim({ tanggal: "2026-12-05", frasa_tanggal: "kemarin" }) });
    expect(pilihSasaranSelesai(bertanggal, "bu rina kemarin sudah diantar", [kemarin, RINA], SEKARANG))
      .toMatchObject({ orderId: "rina-5" });
  });

  it("'yang minggu sudah dikirim semua': daftar dan minta satu per satu, tidak menandai banyak sekaligus", () => {
    const teks = "yang minggu sudah dikirim semua";
    // Nama hari tanpa tanggal dari AI: Minggu terakhir sampai hari ini.
    const data = minta(null, teks, { kirim: kirim({ tanggal: null, frasa_tanggal: "minggu" }) });
    const hasil = pilihSasaranSelesai(data, teks, [RINA, BUDI, RINA_DEPAN], SEKARANG);
    expect("pesan" in hasil && hasil.pesan.split("\n")).toMatchInlineSnapshot(`
      [
        "*PERLU JAWABAN · Pesanan yang mana*",
        "Ada 2 pesanan aktif untuk Minggu, 6 Des:",
        "",
        "• Bu Rina (Minggu, 6 Des, jam 11.00, Snack Box 20)",
        "• Pak Budi (Minggu, 6 Des, jam 15.00, Snack Box 20)",
        "",
        "_Tandai satu per satu dengan nama pelanggan, misalnya “pesanan Bu Rina sudah diantar”._",
      ]
    `);
    expect(pilihSasaranSelesai(data, teks, [RINA], SEKARANG)).toMatchObject({ orderId: "rina-6" });
    expect(pilihSasaranSelesai(data, teks, [], SEKARANG)).toMatchInlineSnapshot(`
      {
        "pesan": "*TIDAK DIPROSES · Pesanan tidak ditemukan*
      Tidak ada pesanan aktif untuk Minggu, 6 Des.",
      }
    `);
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
      .toMatchInlineSnapshot(`
        {
          "pesan": "*SUDAH SELESAI · Pesanan bu rina*
        Pesanan ini sudah ditandai selesai.",
        }
      `);
    expect(pilihSasaranSelesai(minta("bu rina", teks), teks, [aktif("lama", "Bu Rina", "2026-11-21")], SEKARANG))
      .toMatchObject({ pesan: expect.stringContaining("Tidak ada pesanan aktif") });
    expect(pilihSasaranSelesai(minta("bu rina", teks), teks, [aktif("lama", "Bu Rina", "2026-11-22")], SEKARANG))
      .toMatchObject({ orderId: "lama" });
  });

  it("butir 1: tanggal mendatang yang disebut tidak pernah jatuh ke pesanan tanggal lain", () => {
    const teks = "pesanan Bu Rina besok sudah selesai diantar";
    const besok = minta("Bu Rina", teks, { kirim: kirim({ tanggal: "2026-12-07", frasa_tanggal: "besok" }) });
    expect(pilihSasaranSelesai(besok, teks, [RINA, aktif("rina-7", "Bu Rina", "2026-12-07")], SEKARANG))
      .toEqual({ pesan: TEKS_SELESAI_MENDATANG });
    // AI tidak mengisi tanggal, kata "besok" tetap terbaca.
    expect(pilihSasaranSelesai(minta("Bu Rina", teks), teks, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_MENDATANG });
    const angka = "Bu Rina tanggal 20 Des sudah diantar";
    expect(pilihSasaranSelesai(minta("Bu Rina", angka), angka, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_MENDATANG });
    // Tanggal lampau yang tidak punya pesanan: tidak ada, bukan pesanan hari ini.
    const lalu = minta("Bu Rina", "Bu Rina tanggal 3 sudah diantar", { kirim: kirim({ tanggal: "2026-12-03", frasa_tanggal: "tanggal 3" }) });
    expect(pilihSasaranSelesai(lalu, "Bu Rina tanggal 3 sudah diantar", [RINA], SEKARANG))
      .toMatchObject({ pesan: expect.stringContaining("Tidak ada pesanan aktif") });
  });

  it("butir 2: transfer, selesai dimasak, dan pesanan baru berkata selesai tidak menjadi kartu", () => {
    const transfer = "Bu Rina sudah transfer 200rb";
    expect(pilihSasaranSelesai(minta("Bu Rina", transfer, { bayar: { status: null, nominal: 200000, bukti: "200rb" } }),
      transfer, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_TIDAK_JELAS });
    expect(pilihSasaranSelesai(minta("Bu Rina", transfer), transfer, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_TIDAK_JELAS });
    const masak = "pesanan Bu Rina selesai dimasak jam 10, nanti dikirim jam 11";
    expect(pilihSasaranSelesai(minta("Bu Rina", masak), masak, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_TIDAK_JELAS });
    const baru = "Bu Rina pesan Paket A 20 box, diambil setelah acara selesai";
    const dataBaru = minta("Bu Rina", baru, { item: [{ menu: "Paket A", teks: "Paket A", jumlah: 20, selisih: null, bukti: "Paket A 20 box" }] });
    expect(pilihSasaranSelesai(dataBaru, baru, [RINA], SEKARANG)).toEqual({ pesan: TEKS_SELESAI_TIDAK_JELAS });
  });

  it("tanpa nama di pesan, kartu memakai nama dari pesanan sasaran", () => {
    const teks = "yang minggu sudah dikirim";
    const hasil = pilihSasaranSelesai(minta(null, teks, { kirim: kirim({ frasa_tanggal: "minggu" }) }), teks, [RINA], SEKARANG);
    expect(hasil).toMatchObject({ orderId: "rina-6", data: { pelanggan: { nama: "Bu Rina", bukti: null } } });
  });
});
