// Tata letak semua pesan bot WhatsApp (Spek 12): satu uji ringkas per jenis pesan. Snapshot ini adalah
// contoh keluaran nyata; bila berubah, periksa dulu apakah tampilannya masih ringan dibaca.
import { describe, expect, it } from "vitest";
import { ekstraksi, item, kirim, MENU, pesanan } from "@/lib/periksa/contoh";
import { KOLOM_MENU_LAIN } from "@/lib/periksa/menu-lain";
import { bersih, coret, miring, tebal } from "./format-wa";
import {
  penjelasanSasaran, penjelasanSudahSelesai, TEKS_BUKAN_PESANAN, TEKS_FORMAT_PESAN, TEKS_GAGAL_BACA, TEKS_JUDUL_TANYA,
  TEKS_KARTU_DIPERBARUI, TEKS_KARTU_TANPA_PERUBAHAN, TEKS_PUTUSAN_DITUNDA, TEKS_WA_BATAS_PEMAKAIAN,
  teksDibatalkan, teksDitolak, teksHariIni, teksKartu, teksKartuAmbigu, teksTersimpan, teksTersimpanBayar, teksTersimpanUbah,
} from "./teks";
import { teksKartuSelesai, teksSelesaiTersimpan } from "./teks-selesai";

const rina = { ...pesanan("rina", "Bu Rina", "2026-12-06", 20), item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }],
  total: 700000, dibayar: 300000, statusBayar: "dp" as const, cara: "diantar" as const, alamat: "Jl. Mawar 5" };
const paketA = (jumlah: number, ubahan = {}) => item({ menu: "Paket A", jumlah, bukti: `paket a ${jumlah}`, ...ubahan });

describe("pembantu format WhatsApp", () => {
  it("membuang karakter format dari data pengguna sebelum membungkus", () => {
    expect(tebal("Bu *Rina*_")).toBe("*Bu Rina*");
    expect(miring("a\n~b~")).toBe("_a_\n_b_");
    expect(coret("*_~`")).toBe("");
    expect(bersih("  Jl.  Mawar\n5 ")).toBe("Jl. Mawar 5");
  });

  it("nama berformat tidak merusak kartu", () => {
    const kartu = teksKartu({ jenis: "pesanan_baru", pemeriksaan: [], menu: MENU, data: ekstraksi({
      pelanggan: { nama: "Bu *Rina* _x_", bukti: null }, item: [paketA(5)], kirim: kirim({ tanggal: "2026-12-06", cara: "diambil" }),
    }) });
    expect(kartu).toContain("*Bu Rina x*");
    expect(kartu).not.toMatch(/[*_~][^\n]*[*_~][^\n]*\*Bu/);
  });
});

describe("kartu", () => {
  it("pesanan baru: jam belum ada ditanyakan, tanpa kutipan untuk isian yang lolos", () => {
    const data = ekstraksi({ pelanggan: { nama: "Desi", bukti: "desi" }, item: [paketA(10)],
      kirim: kirim({ tanggal: "2026-12-06", cara: "diambil", bukti: "ambil minggu" }), bayar: { status: "belum_bayar", nominal: null, bukti: null },
      pertanyaan: ["Jam berapa diambil?"] });
    const kartu = teksKartu({ jenis: "pesanan_baru", data, menu: MENU,
      pemeriksaan: [{ kolom: "kirim.jam", lulus: false, pesan: "Jam belum disebut." }] });
    expect(kartu).not.toContain("dari:");
    expect(kartu).toMatchInlineSnapshot(`
      "*PERLU DICEK · Pesanan baru*

      *Desi*

      Paket A × *10 box*

      Ambil sendiri, *Minggu, 6 Des*

      Total *Rp350.000* · belum bayar

      *Belum jelas*
      1. Jam berapa diambil?

      _Balas dengan jawabannya, atau ketuk tombol._"
    `);
  });

  it("pesanan baru dari suara: kutipan hanya pada isian yang perlu dicek, peringatan dikumpulkan", () => {
    const data = ekstraksi({ pelanggan: { nama: "Bu Rina", bukti: "bu rina" },
      item: [paketA(20), item({ menu: null, teks: "Nasi Liwet", jumlah: 10, harga_satuan: 30000, bukti: "10 nasi liwet 30rb" })],
      kirim: kirim({ tanggal: "2026-12-06", jam: "11:00", cara: "diantar", alamat: "Jl. Mawar 5", bukti: "minggu jam 11 ke jl mawar 5" }),
      bayar: { status: "belum_bayar", nominal: null, bukti: null } });
    const kartu = teksKartu({ jenis: "pesanan_baru", data, menu: MENU, pemeriksaan: [
      { kolom: "media", lulus: false, pesan: "Tanggal dan jumlah dari pesan suara, cek ulang." },
      { kolom: "ganda", lulus: false, pesan: "Mungkin ganda. Mirip pesanan Bu Rina, Minggu, 6 Des, Paket A 20 (disetujui)." },
      { kolom: `${KOLOM_MENU_LAIN}.1`, lulus: false, pesan: "Menu di luar daftar: Nasi Liwet Rp30.000. Periksa." },
    ] });
    expect(kartu).toMatchInlineSnapshot(`
      "*PERLU DICEK · Pesanan baru*
      _Tanggal dan jumlah dari pesan suara, cek ulang._

      *Bu Rina*

      Paket A × *20 box*
      _dari: "paket a 20"_
      Nasi Liwet × *10 box* · Rp30.000
      _dari: "10 nasi liwet 30rb"_

      Diantar, *Minggu, 6 Des*, jam *11.00*
      _dari: "minggu jam 11 ke jl mawar 5"_
      Jl. Mawar 5

      Total *Rp1.000.000* · belum bayar

      *Cek dulu*
      • *Mungkin ganda*. Mirip pesanan Bu Rina, Minggu, 6 Des, Paket A 20 (disetujui).
      • Menu di luar daftar: Nasi Liwet Rp30.000. Periksa.

      _Bila sama dengan pesanan lama, ketuk Tolak._"
    `);
  });

  it("perubahan pesanan: hanya yang berubah, total dan sisa lama menjadi baru", () => {
    const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "bu rina" },
      item: [item({ menu: "Paket A", jumlah: 25, bukti: "paket a nya jadi 25" })] });
    const kartu = teksKartu({ jenis: "ubah", data, menu: MENU, sasaran: rina, pemeriksaan: [] });
    expect(kartu).not.toContain("tidak berubah");
    expect(kartu).toMatchInlineSnapshot(`
      "*PERUBAHAN · Bu Rina*
      Pesanan *Minggu, 6 Des*

      Paket A: ~20~ → *25 box*
      Total: ~Rp700.000~ → *Rp875.000*
      Sisa: ~Rp400.000~ → *Rp575.000*

      Yang lain tetap.

      _Periksa, lalu ketuk tombol._"
    `);
  });

  it("batal: pesanan yang dibatalkan dan DP yang sudah masuk", () => {
    expect(teksKartu({ jenis: "batal", data: ekstraksi({ intent: "batal" }), menu: MENU, sasaran: rina, pemeriksaan: [] }))
      .toMatchInlineSnapshot(`
        "*PERUBAHAN · Batalkan pesanan*

        *Bu Rina* · *Minggu, 6 Des*

        Paket A × *20 box* · Rp700.000

        Sudah DP *Rp300.000*

        Setelah disetujui, pesanan keluar dari daftar masak dan tagihan.

        _Ketuk Setujui untuk membatalkan._"
      `);
  });

  it("pembayaran: bayar dan sisa lama menjadi baru", () => {
    const data = ekstraksi({ intent: "info_bayar", bayar: { status: "lunas", nominal: 400000, bukti: "lunas 400rb" } });
    expect(teksKartu({ jenis: "info_bayar", data, menu: MENU, sasaran: rina, pemeriksaan: [] })).toMatchInlineSnapshot(`
      "*PERUBAHAN · Pembayaran*

      *Bu Rina* · *Minggu, 6 Des*

      Bayar *Rp400.000*
      Sisa: ~Rp400.000~ → *Rp0, lunas*

      _Periksa, lalu ketuk tombol._"
    `);
  });

  it("tandai selesai", () => {
    expect(teksKartuSelesai(rina, "Bu Rina", MENU)).toMatchInlineSnapshot(`
      "*PERLU DICEK · Tandai selesai*

      *Bu Rina* · *Minggu, 6 Des*
      Paket A × *20 box*
      Diantar, jam *11.00*

      Sisa tagihan *Rp400.000*

      Setelah selesai, pesanan tidak bisa diubah. Pembayaran tetap bisa dicatat.

      _Periksa, lalu ketuk tombol._"
    `);
    expect(teksKartu({ jenis: "selesai", data: ekstraksi({ intent: "selesai" }), pemeriksaan: [], sasaran: null })).toMatchInlineSnapshot(`
      "*PERLU DICEK · Tandai selesai*
      Atas nama: belum jelas
      Pesanan tidak ditemukan.

      _Tolak kartu ini, lalu kirim ulang._"
    `);
  });

  it("data pelanggan dan harga menu", () => {
    const alamat = ekstraksi({ intent: "ubah_pelanggan" });
    const harga = ekstraksi({ intent: "ubah_menu" });
    expect(teksKartu({ jenis: "ubah_pelanggan", pemeriksaan: [], data: { ...alamat,
      perubahanUsaha: { aksi: "alamat", id: "p1", nama: "Bu Rina", lama: "Jl. Mawar 5", baru: "Jl. Kenanga 5" } } })).toMatchInlineSnapshot(`
        "*PERUBAHAN · Data pelanggan*

        *Bu Rina*
        Alamat: ~Jl. Mawar 5~ → *Jl. Kenanga 5*

        _Periksa, lalu ketuk tombol._"
      `);
    expect(teksKartu({ jenis: "ubah_menu", pemeriksaan: [], data: { ...harga,
      perubahanUsaha: { aksi: "harga", id: "m1", nama: "Paket A", lama: 35000, baru: 37000, satuan: "box" } } })).toMatchInlineSnapshot(`
        "*PERUBAHAN · Harga menu*

        *Paket A*
        ~Rp35.000~ → *Rp37.000* per box

        Berlaku untuk pesanan baru. Pesanan yang sudah tercatat tetap Rp35.000.
        Periksa kartu terbaru untuk menyetujui pesanan yang masih menunggu.

        _Periksa, lalu ketuk tombol._"
      `);
  });

  it("kartu terpanjang (5 item, 3 peringatan, kutipan) tetap di bawah 1024 karakter dan tidak membuang peringatan", () => {
    const menu = Array.from({ length: 5 }, (_, i) => `Nasi Kotak Spesial Nomor ${i + 1}`);
    const data = ekstraksi({ pelanggan: { nama: "Bu Rina Wulandari Kusumawardani", bukti: "bu rina" },
      item: menu.map((nama, i) => item({ menu: null, teks: nama, jumlah: 100 + i, harga_satuan: 30000 + i, bukti: `${nama} sebanyak seratus lebih` })),
      kirim: kirim({ tanggal: "2026-12-06", jam: "11:00", cara: "diantar", alamat: "Jl. Mawar Merah Putih Nomor 5 RT 2 RW 3, Sleman", bukti: "minggu jam 11 diantar ke jl mawar merah putih nomor 5" }),
      bayar: { status: "dp", nominal: 300000, bukti: "DP 300rb sudah ditransfer tadi malam" } });
    const pemeriksaan = [
      { kolom: "media", lulus: false, pesan: "Tanggal, jumlah, dan nominal dari pesan suara, cek ulang." },
      { kolom: "ganda", lulus: false, pesan: "Mungkin ganda. Mirip pesanan Bu Rina, Minggu, 6 Des, Nasi Kotak Spesial Nomor 1 100 (menunggu dicek)." },
      ...menu.slice(0, 2).map((nama, i) => ({ kolom: `${KOLOM_MENU_LAIN}.${i}`, lulus: false, pesan: `Menu di luar daftar: ${nama} Rp3${i}.000. Periksa.` })),
      { kolom: "kapasitas", lulus: false, pesan: "Minggu, 6 Des: 510 dari kapasitas 150 box (lewat 360)." },
    ];
    const kartu = teksKartu({ jenis: "pesanan_baru", data, pemeriksaan, menu: MENU });
    expect(kartu.length).toBeLessThanOrEqual(1024);
    expect(kartu).not.toContain("dari:");
    expect(kartu).toContain("Mungkin ganda");
    expect(kartu).toContain("kapasitas 150");
    expect(kartu.endsWith("_Bila sama dengan pesanan lama, ketuk Tolak._")).toBe(true);
    expect(kartu).toMatchInlineSnapshot(`
      "*PERLU DICEK · Pesanan baru*
      _Tanggal, jumlah, dan nominal dari pesan suara, cek ulang._

      *Bu Rina Wulandari Kusumawardani*

      Nasi Kotak Spesial Nomor 1 × *100 box* · Rp30.000
      Nasi Kotak Spesial Nomor 2 × *101 box* · Rp30.001
      Nasi Kotak Spesial Nomor 3 × *102 box* · Rp30.002
      Nasi Kotak Spesial Nomor 4 × *103 box* · Rp30.003
      Nasi Kotak Spesial Nomor 5 × *104 box* · Rp30.004

      Diantar, *Minggu, 6 Des*, jam *11.00*
      Jl. Mawar Merah Putih Nomor 5 RT 2 RW 3, Sleman

      Total *Rp15.301.030* · DP *Rp300.000*

      *Cek dulu*
      • *Mungkin ganda*. Mirip pesanan Bu Rina, Minggu, 6 Des, Nasi Kotak Spesial Nomor 1 100 (menunggu dicek).
      • Menu di luar daftar: Nasi Kotak Spesial Nomor 1 Rp30.000. Periksa.
      • Menu di luar daftar: Nasi Kotak Spesial Nomor 2 Rp31.000. Periksa.
      • Minggu, 6 Des: 510 dari kapasitas 150 box (lewat 360).

      _Bila sama dengan pesanan lama, ketuk Tolak._"
    `);
  });
});

describe("hasil setelah Setujui dan Tolak", () => {
  const harian = [{ namaMenu: "Paket A", jumlah: 30, satuan: "box" }];

  it("pesanan baru dan teks untuk pelanggan", () => {
    const hasil = teksTersimpan({ tanggalKirim: "2026-12-08", jumlahPesanan: 1, itemHarian: harian, tautan: "<tautan>", untukPelanggan: true,
      pesanan: { nama: "Bu Hartini", item: harian, bayar: { total: 1050000, sisa: 1050000, statusBayar: "belum_bayar" } } });
    expect(hasil.pemilik).toMatchInlineSnapshot(`
      "*TERSIMPAN · Pesanan Bu Hartini*
      *Selasa, 8 Des* · Paket A × *30 box*
      Total *Rp1.050.000* · belum bayar

      Hari itu: 1 pesanan, 30 box
      Lihat pesanan: <tautan>

      _Pesan di atas bisa diteruskan ke pelanggan._"
    `);
    expect(hasil.pelanggan).toMatchInlineSnapshot(`"Baik Bu Hartini, pesanan Paket A 30 box untuk Selasa 8 Des sudah kami catat."`);
    expect(hasil.pelanggan).not.toContain("<tautan>");
  });

  it("perubahan, pembayaran, pembatalan, selesai, dan penolakan", () => {
    const bayar = { total: 875000, sisa: 575000, statusBayar: "dp" as const };
    expect(teksTersimpanUbah({ nama: "Bu Rina", tanggalKirim: "2026-12-06", item: [{ namaMenu: "Paket A", jumlah: 25 }], bayar, tautan: "<tautan>" }))
      .toMatchInlineSnapshot(`
        "*TERSIMPAN · Perubahan pesanan Bu Rina*
        *Minggu, 6 Des*

        Paket A × *25 box*

        Total *Rp875.000* · sisa *Rp575.000*
        Lihat pesanan: <tautan>"
      `);
    expect(teksTersimpanBayar({ nama: "Bu Rina", jumlah: 375000, sisa: 0, tautan: "<tautan>" })).toMatchInlineSnapshot(`
      "*TERSIMPAN · Pembayaran Bu Rina*
      Bayar *Rp375.000*
      Sisa *Rp0, lunas*

      Lihat pesanan: <tautan>"
    `);
    expect(teksDibatalkan({ nama: "Pak Wahyu", tanggalKirim: "2026-12-09", item: [{ namaMenu: "Paket A", jumlah: 15 }], dibayar: 0, tautan: "<tautan>" }))
      .toMatchInlineSnapshot(`
        "*DIBATALKAN · Pesanan Pak Wahyu*
        *Rabu, 9 Des* · Paket A × *15 box*

        Lihat pesanan: <tautan>"
      `);
    expect(teksDibatalkan({ nama: "Pak Wahyu", tanggalKirim: "2026-12-09", item: [{ namaMenu: "Paket A", jumlah: 15 }], dibayar: 200000, tautan: "<tautan>" }))
      .toContain("_Sudah dibayar Rp200.000, perlu dikembalikan._");
    expect(teksSelesaiTersimpan({ nama: "Bu Rina", sisa: 200000, tautan: "<tautan>" })).toMatchInlineSnapshot(`
      "*SELESAI · Pesanan Bu Rina*
      Sisa tagihan *Rp200.000*. Pembayaran tetap bisa dicatat.

      Lihat pesanan: <tautan>"
    `);
    expect(teksDitolak({ nama: "Desi" })).toMatchInlineSnapshot(`
      "*DIBUANG*
      Draf pesanan Desi tidak disimpan."
    `);
    expect(teksDitolak({ usaha: true })).toMatchInlineSnapshot(`
      "*DIBUANG*
      Perubahan data tidak disimpan."
    `);
    expect(teksDibatalkan({ nama: "Pak Wahyu", tanggalKirim: "2026-12-09", item: [], dibayar: 0, tautan: "x" })).not.toContain("0 pesanan");
  });

  it("hari ini", () => {
    const baris = { jamKirim: "10:00", item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }] };
    expect(teksHariIni("2026-12-06", [
      { ...baris, namaTampil: "Bu Rina", statusBayar: "dp", sisa: 200000 },
      { ...baris, namaTampil: "Desi", jamKirim: "13:00", statusBayar: "lunas", sisa: 0 },
    ])).toMatchInlineSnapshot(`
      "*HARI INI · Minggu, 6 Des*
      *2 pesanan* · *40 box*

      10.00 · *Bu Rina* · Paket A × 20 · sisa *Rp200.000*
      13.00 · *Desi* · Paket A × 20 · lunas"
    `);
    expect(teksHariIni("2026-12-05", [])).toMatchInlineSnapshot(`
      "*HARI INI · Sabtu, 5 Des*
      Tidak ada pesanan untuk hari ini."
    `);
  });
});

describe("penolakan dan pemberitahuan", () => {
  it("setiap pesan tidak diproses menyebut alasan di baris pertama", () => {
    expect([
      TEKS_BUKAN_PESANAN, TEKS_GAGAL_BACA, TEKS_FORMAT_PESAN, TEKS_WA_BATAS_PEMAKAIAN, TEKS_KARTU_DIPERBARUI,
      TEKS_PUTUSAN_DITUNDA, TEKS_KARTU_TANPA_PERUBAHAN, TEKS_JUDUL_TANYA, teksKartuAmbigu(2),
    ]).toMatchInlineSnapshot(`
      [
        "*TIDAK DIPROSES · Di luar pesanan*
      CATHETEN hanya mencatat pesanan dan menjawab soal pesanan.

      _Teruskan chat pesanan pelanggan, atau tanya misalnya "besok masak apa?"._",
        "*TIDAK DIPROSES · Gagal membaca*
      Pesan belum berhasil dibaca.

      _Kirim ulang, atau ketik isinya._",
        "*TIDAK DIPROSES · Jenis pesan*
      Pesan ini tidak bisa dibaca.

      _Kirim teks, voice note, atau foto pesanan._",
        "*TIDAK DIPROSES · Batas tercapai*
      Batas 60 pesan per jam sudah tercapai.

      _Coba lagi nanti, atau catat lewat menu Tambah di web._",
        "*TIDAK DIPROSES · Kartu lama*
      Kartu ini sudah diganti yang lebih baru.

      _Ketuk tombol pada kartu terbaru di bawah._",
        "*TIDAK DIPROSES · Ada pesan baru*
      Ada pesan baru sebelum balasan ini, jadi belum ada yang diputuskan.

      _Periksa kartu terbaru, lalu setujui atau tolak._",
        "*TIDAK ADA YANG BERUBAH*
      Tidak ada yang berubah pada kartu.

      _Ketuk Setujui untuk menyimpan, atau tulis perubahannya._",
        "*TERUSKAN KE PELANGGAN*

      _Tekan lama pesan berikut, lalu Teruskan._",
        "*PERLU JAWABAN · Kartu mana*
      Ada 2 kartu menunggu.

      _Ketuk tombol pada kartu yang dimaksud._",
      ]
    `);
  });

  it("sasaran tidak ditemukan, banyak, atau sudah selesai", () => {
    const hasil = (data: ReturnType<typeof ekstraksi>, ubahan = {}) => ({ data, orderId: null, pilihanSasaran: [], saranSasaran: [],
      pemeriksaan: [], ...ubahan }) as never;
    const batal = ekstraksi({ intent: "batal", pelanggan: { nama: "Pak Zulkifli", bukti: "pak zulkifli" } });
    expect(penjelasanSasaran(hasil(batal))).toMatchInlineSnapshot(`
      {
        "kode": "tidak_ada",
        "wa": "*TIDAK DIPROSES · Pesanan tidak ditemukan*
      Tidak ada pesanan aktif atas nama *Pak Zulkifli*.",
        "web": "Tidak ada pesanan aktif atas nama Pak Zulkifli.",
      }
    `);
    expect(penjelasanSasaran(hasil(batal, { saranSasaran: [rina] }))?.wa).toMatchInlineSnapshot(`
      "*PERLU JAWABAN · Nama*

      Tidak ada pesanan aktif atas nama *Pak Zulkifli*.

      Maksudnya *Bu Rina*?
      Minggu, 6 Des · Paket A 20

      _Balas dengan nama yang benar._"
    `);
    expect(penjelasanSasaran(hasil(batal, { pilihanSasaran: [rina, { ...rina, id: "b", tanggalKirim: "2026-12-07" }] }))?.wa).toMatchInlineSnapshot(`
      "*PERLU JAWABAN · Pesanan yang mana*

      • Bu Rina (Minggu, 6 Des, jam 11.00, Paket A 20)
      • Bu Rina (Senin, 7 Des, jam 11.00, Paket A 20)

      _Kirim ulang dengan tanggal pesanan lama, atau sebut “yang jam …”._"
    `);
    expect(penjelasanSasaran(hasil(ekstraksi({ intent: "ubah" })))?.wa).toMatchInlineSnapshot(`
      "*PERLU JAWABAN · Nama*

      Pesanan itu atas nama siapa?

      _Kirim ulang perintah dengan nama pelanggan._"
    `);
    expect(penjelasanSudahSelesai({ namaTampil: "Bu Rina", tanggalKirim: "2026-12-06" })).toMatchInlineSnapshot(`
      {
        "wa": "*TIDAK DIPROSES · Pesanan sudah selesai*
      Pesanan *Bu Rina* (*Minggu, 6 Des*) sudah selesai, jadi tidak bisa diubah.

      _Pembayaran masih bisa dicatat._",
        "web": "Pesanan Bu Rina (Minggu, 6 Des) sudah selesai, jadi tidak bisa diubah. Pembayaran masih bisa dicatat.",
      }
    `);
  });
});
