import { expect, it } from "vitest";
import { teksKartu, teksSasaranDraf } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { periksa, type MasukanPeriksa } from "./periksa";
import { terapkanPerubahan } from "./perubahan";
import type { PesananAktif } from "./sasaran";

const rina: PesananAktif = {
  id: "rina", namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00",
  item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }], total: 700000,
  cara: "diantar", alamat: "Jl. Contoh", dibayar: 500000, statusBayar: "dp",
};

function periksaUji(teks: string, data: MasukanPeriksa["ekstraksi"], opsi: Partial<MasukanPeriksa> = {}) {
  return periksa({ teks, ekstraksi: data, menu: MENU, sekarang: SEKARANG, pesananAktif: [rina], ...opsi });
}

const nama = (nilai: string) => ({ nama: nilai, bukti: nilai });
const jumlah = (nilai: number) => item({ menu: "Paket A", jumlah: nilai, bukti: `Paket A ${nilai} box` });
const minggu = kirim({ tanggal: "2026-12-06", jam: "10:00", frasa_tanggal: "Minggu", bukti: "Minggu jam 10" });

it("menandai satuan di pesanan baru dan menyasar menu tunggal pada revisi jumlah", () => {
  const baru = periksaUji("Desi mau pesan 50 porsi", ekstraksi({ pelanggan: nama("Desi"),
    item: [item({ teks: "50 porsi", jumlah: 50, bukti: "50 porsi" })],
  }));
  expect(baru.data.item[0]).toMatchObject({ menu: null, teks: null, jumlah: 50 });
  expect(baru.pemeriksaan).toContainEqual({ kolom: "item.0.menu", lulus: false, pesan: "Menu belum disebut." });
  expect(teksKartu({ ...baru, jenis: "pesanan_baru", menu: MENU })).toContain("*Belum jelas*\n1. Menu yang mana?");
  const ubah = periksaUji("Bu Rina revisi jadi 35 porsi", ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"),
    item: [item({ teks: "35 porsi", jumlah: 35, bukti: "35 porsi" })],
  }));
  expect(ubah.orderId).toBe(rina.id);
  expect(terapkanPerubahan(rina.item, ubah.data.item, MENU)).toEqual([{ ...rina.item[0], jumlah: 35 }]);
});

it("U1 memilih perubahan untuk nama dan tanggal yang cocok, dan mengganti jumlah", () => {
  const pesan = (nilai: number) => `Rina pesan Paket A ${nilai} box Minggu jam 10`;
  const data = (nilai: number) => ekstraksi({ pelanggan: nama("Rina"), item: [jumlah(nilai)], kirim: minggu });
  const hasil = periksaUji(pesan(25), data(25));
  expect(hasil.data.intent).toBe("ubah");
  expect(hasil.orderId).toBe(rina.id);
  expect(terapkanPerubahan(rina.item, hasil.data.item, MENU)).toEqual([{ ...rina.item[0], jumlah: 25 }]);
  const sama = periksaUji(pesan(20), data(20));
  expect(sama.data.intent).toBe("pesanan_baru");
  expect(sama.pemeriksaan).toContainEqual(expect.objectContaining({ kolom: "ganda", lulus: false }));
  const dua = periksaUji(pesan(25), data(25), { pesananAktif: [rina, { ...rina, id: "lain" }] });
  expect(dua.orderId).toBeNull();
  expect(dua.pilihanSasaran).toHaveLength(2);
  const pilih = periksaUji("Ubah Rina yang jam 8 jadi Paket A 25 box", ekstraksi({
    intent: "ubah", pelanggan: nama("Rina"), item: [jumlah(25)],
  }), { pesananAktif: [rina, { ...rina, id: "lebih-pagi", jamKirim: "08:00" }] });
  expect(pilih.orderId).toBe("lebih-pagi");
  expect(pilih.data.kirim.jam).toBeNull();
});

it("U2 memakai alias menu untuk menambah jumlah item yang sama", () => {
  const hasil = periksaUji("Bu Rina pkt a tambah 5", ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"),
    item: [item({ menu: "pkt a", selisih: 5, bukti: "pkt a tambah 5" })] }));
  expect(hasil.orderId).toBe(rina.id);
  expect(terapkanPerubahan(rina.item, hasil.data.item, MENU)).toEqual([{ ...rina.item[0], jumlah: 25 }]);
});

it("U3 mengenali perubahan yang nilainya persis sama", () => {
  const hasil = periksaUji("Ubah pesanan Bu Rina jadi Paket A 20 box", ekstraksi({
    intent: "ubah", pelanggan: nama("Bu Rina"), item: [jumlah(20)],
  }));
  expect(hasil.tanpaPerubahan).toBe(true);
});

it("U4 kartu WhatsApp menunjukkan nilai lama dan perubahan tanpa kolom kosong", () => {
  const hasil = periksaUji("Ubah pesanan Bu Rina jadi Paket A 25 box", ekstraksi({
    intent: "ubah", pelanggan: nama("Bu Rina"), item: [jumlah(25)],
  }));
  const kartu = teksKartu({ ...hasil, jenis: "ubah", sasaran: rina, menu: MENU });
  // Hanya yang berubah; sisanya diringkas satu baris.
  for (const baris of ["*PERUBAHAN · Bu Rina*", "Paket A: ~20~ → *25 box*", "Yang lain tetap."]) {
    expect(kartu).toContain(baris);
  }
  for (const baris of ["(tidak berubah)", "Jl. Contoh", "DP Rp500.000"]) expect(kartu).not.toContain(baris);
});

it("U5 perintah dengan nama tanpa sasaran mendapat penjelasan tanpa kartu", () => {
  for (const intent of ["batal", "ubah", "info_bayar"] as const) {
    const hasil = periksaUji("Pak Zulkifli", ekstraksi({ intent, pelanggan: nama("Pak Zulkifli") }));
    expect(teksSasaranDraf(hasil)).toBe("Tidak ada pesanan aktif atas nama Pak Zulkifli.");
  }
});

it("U6 nama berbeda atau nama pembanding yang ditandai tidak memicu ganda", () => {
  const data = (pelanggan: string) => ekstraksi({ pelanggan: nama(pelanggan), item: [jumlah(10)], kirim: minggu });
  const teks = "Desi Paket A 10 box Minggu jam 10";
  const hasil = periksaUji(teks, data("Desi"), { drafMenunggu: [
    { id: "1", data: data("Sari") },
    { id: "2", data: data("Desi"), pemeriksaan: [{ kolom: "pelanggan.nama", lulus: false, pesan: "Nama belum jelas." }] },
  ] });
  expect(hasil.pemeriksaan).not.toContainEqual(expect.objectContaining({ kolom: "ganda" }));
});

it("U7 menyarankan nama mirip dan tidak memilih pesanan", () => {
  const hasil = periksaUji("Batalkan pesanan Bu Rini", ekstraksi({ intent: "batal", pelanggan: nama("Bu Rini") }));
  expect(hasil.orderId).toBeNull();
  expect(teksSasaranDraf(hasil)).toContain("Maksudnya Bu Rina (Minggu, Paket A 20)?");
  const pakRina = { ...rina, namaTampil: "Pak Rina", namaLain: ["Rina"] };
  const bedaSapaan = periksaUji("Batalkan pesanan Bu Rina", ekstraksi({ intent: "batal", pelanggan: nama("Bu Rina") }), { pesananAktif: [pakRina] });
  expect(bedaSapaan.orderId).toBeNull();
  expect(teksSasaranDraf(bedaSapaan)).toContain("Maksudnya Pak Rina (Minggu, Paket A 20)?");
  const revisi = (n: string) => periksaUji(`${n} Paket A 25 box Minggu jam 10`, ekstraksi({
    pelanggan: nama(n), item: [jumlah(25)], kirim: minggu,
  }), { pesananAktif: [pakRina] });
  expect(revisi("Bu Rina").data.intent).toBe("pesanan_baru");
  expect(revisi("Bu Rina").pemeriksaan).not.toContainEqual(expect.objectContaining({ kolom: "ganda" }));
  expect(revisi("Bu Rina").pemeriksaan).toContainEqual(expect.objectContaining({ pesan: "Maksudnya Pak Rina (Minggu, Paket A 20)?" }));
  expect(revisi("Rina").orderId).toBe(rina.id);
  const sapaanHilang = periksaUji("Bu Rina Paket A 25 box Minggu jam 10", ekstraksi({
    pelanggan: nama("Rina"), item: [jumlah(25)], kirim: minggu,
  }), { pesananAktif: [pakRina] });
  expect(sapaanHilang.orderId).toBeNull();
  expect(sapaanHilang.pemeriksaan).not.toContainEqual(expect.objectContaining({ kolom: "ganda" }));
});

it("U8 menandai tanggal, jumlah, dan nominal dari foto dan suara tanpa memblokir", () => {
  const data = ekstraksi({ pelanggan: nama("Desi"), item: [jumlah(10)], kirim: minggu,
    bayar: { status: "dp", nominal: 300000, bukti: "DP 300rb" } });
  for (const sumber of ["foto", "suara"] as const) {
    const hasil = periksaUji("Desi Paket A 10 box Minggu jam 10 DP 300rb", data, { sumberMedia: [sumber] });
    const kartu = teksKartu({ ...hasil, jenis: "pesanan_baru", menu: MENU });
    expect(kartu).toContain(`Tanggal, jumlah, dan nominal dari ${sumber}, cek ulang.`);
    expect(hasil.data.kirim.tanggal).toBe("2026-12-06");
    expect(hasil.data.bayar.nominal).toBe(300000);
  }
});

it("U9 harga satuan dari pesan dipakai untuk pesanan dan diberi peringatan", () => {
  const data = ekstraksi({ item: [item({ ...jumlah(10), harga_satuan: 40000, bukti: "Paket A 10 box harga 40rb", bukti_harga: "harga 40rb" })],
    bayar: { status: "dp", nominal: 375000, bukti: "DP 375rb" } });
  const hasil = periksaUji("Paket A 10 box harga 40rb, DP 375rb", data);
  expect(hasil.pemeriksaan).toContainEqual(expect.objectContaining({ kolom: "bayar.nominal", lulus: true }));
  expect(teksKartu({ ...hasil, jenis: "pesanan_baru", menu: MENU })).toContain("harga beda dari daftar menu (Rp35.000)");
  expect(MENU[0].harga).toBe(35000);
});
