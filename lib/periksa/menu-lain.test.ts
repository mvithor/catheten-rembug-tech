import { describe, expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { gabungJawaban, jawabanUntukDraf } from "./gabung";
import { buktiHargaManual, hargaMenuLain, itemMenuLain, namaMenuLain } from "./menu-lain";
import { periksa } from "./periksa";

const TEKS = "Bu Ani pesan nasi liwet 20 box harga 30rb, Selasa 8 Des jam 10, ambil sendiri, belum bayar";
const dasar = (ubahan: Parameters<typeof item>[0]) => ekstraksi({
  pelanggan: { nama: "Bu Ani", bukti: "Bu Ani" },
  item: [item({ teks: "nasi liwet", jumlah: 20, bukti: "nasi liwet 20 box", ...ubahan })],
  kirim: kirim({ tanggal: "2026-12-08", frasa_tanggal: "Selasa 8 Des", jam: "10:00", cara: "diambil", bukti: "Selasa 8 Des jam 10, ambil sendiri" }),
  bayar: { status: "belum_bayar", nominal: null, bukti: "belum bayar" },
});
const jalankan = (data: ReturnType<typeof dasar>, teks = TEKS) => periksa({ ekstraksi: data, teks, menu: MENU, pesananAktif: [], sekarang: SEKARANG });

describe("menu di luar daftar", () => {
  it("nama dirapikan; satuan dan angka bukan nama menu", () => {
    expect(namaMenuLain(item({ teks: "nasi liwet" }))).toBe("Nasi Liwet");
    expect(namaMenuLain(item({ teks: "box" }))).toBeNull();
    expect(namaMenuLain(item({ menu: "porsi", teks: "kotak" }))).toBeNull();
    expect(namaMenuLain(item({ teks: "20" }))).toBeNull();
  });

  it("harga wajib >= Rp1.000 dengan kutipan harga sah, termasuk isian web", () => {
    expect(hargaMenuLain({ harga_satuan: 30000, bukti_harga: "harga 30rb" })).toBe(30000);
    expect(hargaMenuLain({ harga_satuan: 500, bukti_harga: "harga 500" })).toBeNull();
    expect(hargaMenuLain({ harga_satuan: 30000, bukti_harga: "30000" })).toBe(30000);
    expect(hargaMenuLain({ harga_satuan: 30000, bukti_harga: buktiHargaManual(30000) })).toBe(30000);
    expect(itemMenuLain(item({ teks: "nasi liwet", harga_satuan: 30000, bukti_harga: "30rb" })))
      .toEqual({ menuItemId: null, namaMenu: "Nasi Liwet", hargaSatuan: 30000 });
  });

  it("harga sah: peringatan tanpa memblokir, total ikut dihitung di kartu", () => {
    const hasil = jalankan(dasar({ harga_satuan: 30000, bukti_harga: "harga 30rb" }));
    const gagal = hasil.pemeriksaan.filter((p) => !p.lulus);
    expect(gagal).toEqual([{ kolom: "menu_lain.0", lulus: false, pesan: "Menu di luar daftar: Nasi Liwet Rp30.000. Periksa." }]);
    expect(hasil.pertanyaan).toEqual([]);
    expect(hasil.data.item[0]).toMatchObject({ menu: null, teks: "Nasi Liwet", harga_satuan: 30000 });
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU });
    expect(kartu).toContain("Menu di luar daftar: Nasi Liwet Rp30.000. Periksa.");
    expect(kartu).toContain("Nasi Liwet × *20 box* · Rp30.000");
    expect(kartu).toContain("Total *Rp600.000*");
    expect(kartu).not.toContain("Belum jelas");
  });

  it("tanpa harga: tidak Rp0, bot bertanya harga, jawaban memperbarui kartu", () => {
    const teks = "Bu Ani pesan nasi liwet 20 box, Selasa 8 Des jam 10, ambil sendiri, belum bayar";
    const hasil = jalankan(dasar({}), teks);
    expect(hasil.pertanyaan).toEqual(["Berapa harga per box untuk Nasi Liwet?"]);
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU });
    expect(kartu).toContain("Berapa harga per box untuk Nasi Liwet?");
    expect(kartu).not.toContain("Total *");

    const jawaban = ekstraksi({ menjawab_draf: true, item: [item({ teks: "Nasi Liwet", harga_satuan: 30000, bukti_harga: "30rb", bukti: "30rb" })] });
    expect(jawabanUntukDraf(hasil.data, jawaban, "30rb", { pesananAktif: [], orderId: null, sekarang: SEKARANG })).toBe(true);
    const ulang = jalankan(gabungJawaban(hasil.data, jawaban, MENU), `${teks}\n30rb`);
    expect(ulang.data.item).toHaveLength(1);
    expect(ulang.data.item[0]).toMatchObject({ teks: "Nasi Liwet", jumlah: 20, harga_satuan: 30000 });
    expect(ulang.pertanyaan).toEqual([]);
    expect(ulang.pemeriksaan.filter((p) => !p.lulus).map((p) => p.kolom)).toEqual(["menu_lain.0"]);
  });

  it("harga kurang dari Rp1.000 dibuang lalu ditanyakan", () => {
    const hasil = jalankan(dasar({ harga_satuan: 500, bukti_harga: "harga 500" }), TEKS.replace("30rb", "500"));
    expect(hasil.data.item[0].harga_satuan).toBeNull();
    expect(hasil.pertanyaan).toContain("Berapa harga per box untuk Nasi Liwet?");
  });
});
