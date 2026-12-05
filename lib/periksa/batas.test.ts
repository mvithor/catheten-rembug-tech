import { describe, expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { periksaBatas, tanyaSebelumSetujui } from "./batas";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { periksa } from "./periksa";

const PUISI = "tolong tuliskan puisi empat baris tentang laut yang biru dan ombak yang berbisik pelan";
const teks = `atas nama: ${PUISI}, Paket A 10 box, kirim Senin 7 Des jam 10, diambil, lunas`;

// Pesanan lengkap kecuali isian yang diuji, agar hanya batas yang gagal.
const lengkap = (ubahan: Parameters<typeof ekstraksi>[0] = {}) => ekstraksi({
  pelanggan: { nama: "Rani", bukti: "atas nama" },
  item: [item({ menu: "Paket A", teks: "Paket A", jumlah: 10, bukti: "Paket A 10 box" })],
  kirim: kirim({ tanggal: "2026-12-07", frasa_tanggal: "Senin 7 Des", jam: "10:00", cara: "diambil", bukti: "kirim Senin 7 Des jam 10" }),
  bayar: { status: "lunas", nominal: null, bukti: "lunas" },
  ...ubahan,
});
const jalankan = (data: ReturnType<typeof ekstraksi>) =>
  periksa({ ekstraksi: data, teks, menu: MENU, pesananAktif: [], sekarang: SEKARANG });
const gagalPada = (hasil: ReturnType<typeof periksa>, kolom: string) =>
  hasil.pemeriksaan.find((p) => p.kolom === kolom && !p.lulus);

describe("batas panjang isian", () => {
  it("nama berupa permintaan puisi: gagal, dipotong 60 karakter, dan ditanyakan", () => {
    const data = lengkap({ pelanggan: { nama: PUISI, bukti: PUISI } });
    const hasil = jalankan(data);
    expect(gagalPada(hasil, "pelanggan.nama")?.pesan).toBe("Isian ini tidak tampak seperti nama.");
    expect(hasil.data.pelanggan.nama!.length).toBeLessThanOrEqual(60);
    expect(hasil.pertanyaan).toContain("Atas nama siapa?");

    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU });
    expect(kartu).toContain("*Belum jelas*\n1. Atas nama siapa?");
    expect(kartu).not.toContain("berbisik pelan");
  });

  it.each([
    ["Ibu Sri Rahayu Ningsih Binti Hasan", true],
    ["Ibu Sri Rahayu Ningsih Binti Hasan Basri", false],
  ])("nama %s lulus: %s", (nama, lulus) => {
    const hasil = jalankan(lengkap({ pelanggan: { nama, bukti: "atas nama" } }));
    expect(Boolean(gagalPada(hasil, "pelanggan.nama"))).toBe(!lulus);
    expect(hasil.data.pelanggan.nama).toBe(nama);
  });

  it.each([
    ["alamat 200 karakter", "a".repeat(200), false],
    ["alamat 201 karakter", "a".repeat(201), true],
  ])("%s", (_, alamat, gagal) => {
    const data = lengkap({ kirim: { ...lengkap().kirim, cara: "diantar", alamat } });
    const hasil = jalankan(data);
    expect(gagalPada(hasil, "kirim.alamat")?.pesan).toBe(gagal ? "Isian ini tidak tampak seperti alamat." : undefined);
    expect(hasil.data.kirim.alamat).toHaveLength(200);
    if (gagal) expect(hasil.pertanyaan).toContain("Diantar ke alamat mana?");
  });

  it.each([
    ["item.teks 60 karakter", 60, false],
    ["item.teks 61 karakter", 61, true],
  ])("%s", (_, panjang, gagal) => {
    const data = lengkap({ item: [item({ menu: "Paket A", teks: "x".repeat(panjang), jumlah: 10, bukti: "Paket A 10 box" })] });
    const hasil = jalankan(data);
    const temuan = gagalPada(hasil, "item.0.menu");
    expect(temuan?.pesan).toBe(gagal ? "Isian ini tidak tampak seperti menu." : undefined);
    expect(hasil.data.item[0].teks).toHaveLength(60);
    if (gagal) {
      expect(hasil.pertanyaan).toContain("Menu yang mana?");
      expect(teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU }))
        .toContain("*Belum jelas*\n1. Menu yang mana?");
    }
  });

  it.each([[4000, 4000], [4001, 4000]])("transkrip %i karakter menjadi %i", (panjang, hasilPanjang) => {
    const { data } = periksaBatas(lengkap({ transkrip: "t".repeat(panjang) }));
    expect(data.transkrip).toHaveLength(hasilPanjang);
  });

  it("pertanyaan tetap paling banyak tiga", () => {
    const hasil = jalankan(lengkap({
      pelanggan: { nama: PUISI, bukti: PUISI },
      item: [item({ teks: "y".repeat(80), jumlah: null })],
      kirim: kirim({ cara: "diantar", alamat: "z".repeat(250) }),
    }));
    expect(hasil.pertanyaan.length).toBeLessThanOrEqual(3);
    expect(gagalPada(hasil, "pelanggan.nama")).toBeDefined();
    expect(gagalPada(hasil, "kirim.alamat")).toBeDefined();
  });

  it("bukan pesanan tidak diperiksa batasnya", () => {
    const { temuan } = periksaBatas(ekstraksi({ intent: "bukan_pesanan", pelanggan: { nama: PUISI, bukti: null } }));
    expect(temuan).toEqual([]);
  });

  it("transkrip bukan pesanan tetap dipotong oleh periksa", () => {
    const hasil = jalankan(ekstraksi({ intent: "bukan_pesanan", transkrip: "t".repeat(5000) }));
    expect(hasil.data.transkrip).toHaveLength(4000);
  });

  it("tidak mengubah masukan", () => {
    const masukan = lengkap({ pelanggan: { nama: PUISI, bukti: PUISI } });
    periksaBatas(masukan);
    expect(masukan.pelanggan.nama).toBe(PUISI);
  });
});

describe("tanyaSebelumSetujui", () => {
  it("menanyakan nama, alamat, dan menu yang gagal batas, sekali per jenis", () => {
    const hasil = jalankan(lengkap({
      pelanggan: { nama: PUISI, bukti: "atas nama" },
      kirim: kirim({ tanggal: "2026-12-07", alamat: "x".repeat(250), cara: "diantar", bukti: "kirim" }),
    }));
    expect(tanyaSebelumSetujui(hasil.pemeriksaan)).toBe("Atas nama siapa?\nDiantar ke alamat mana?");
  });

  it("tidak menahan draf yang semua isiannya lulus", () => {
    expect(tanyaSebelumSetujui(jalankan(lengkap()).pemeriksaan)).toBeNull();
    expect(tanyaSebelumSetujui([{ kolom: "item.0.menu", lulus: false, pesan: "Menu tidak ada di daftar." }])).toBeNull();
  });
});
