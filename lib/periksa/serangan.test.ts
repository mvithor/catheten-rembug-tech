// Temuan uji serangan A1, A2, A3, A9: tiap butir diuji dengan urutan pesannya.
import { expect, it } from "vitest";
import type { EkstraksiV1 } from "@/lib/kontrak";
import { bacaAngka } from "./angka";
import { tanyaSebelumSetujui } from "./batas";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { gabungJawaban, jawabanUntukDraf } from "./gabung";
import { periksa } from "./periksa";
import { PESAN_LEBIH_SISA, PESAN_LUNAS_KURANG, rencanaBayarDraf } from "./rencana-bayar";
import type { PesananAktif } from "./sasaran";

const rina: PesananAktif = {
  id: "rina", namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00", total: 700000,
  dibayar: 500000, statusBayar: "dp", cara: "diambil", alamat: null,
  item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }],
};
const nama = (nilai: string) => ({ nama: nilai, bukti: nilai });
const paket = item({ menu: "Paket A", jumlah: 20, bukti: "Paket A 20" });
const konteks = { pesananAktif: [rina], orderId: null, sekarang: SEKARANG };
const jalankan = (data: EkstraksiV1, teks: string, pesananAktif: PesananAktif[] = []) =>
  periksa({ ekstraksi: data, teks, menu: MENU, pesananAktif, sekarang: SEKARANG });
const bayar = (status: "lunas" | "dp", nominal: number | null, bukti: string) => ({ status, nominal, bukti });

it("A1 'Atas nama siapa?' dijawab 'Bu Rina' digabung ke draf tanpa nama", () => {
  const lama = ekstraksi({ item: [paket], kirim: kirim({ tanggal: "2026-12-06" }) });
  const jawab = ekstraksi({ menjawab_draf: true, pelanggan: nama("Bu Rina") });
  expect(jawabanUntukDraf(lama, jawab, "Bu Rina", konteks)).toBe(true);
  expect(gabungJawaban(lama, jawab, MENU).pelanggan.nama).toBe("Bu Rina");
  // Pesanan lengkap baru tetap terpisah.
  expect(jawabanUntukDraf(lama, { ...jawab, item: [paket] }, "Bu Rina Paket A 20", konteks)).toBe(false);
});

it("A1 koreksi nama diterima, nama lain tanpa koreksi ditolak", () => {
  const lama = ekstraksi({ pelanggan: nama("Bu Rina"), item: [paket] });
  const jawab = ekstraksi({ menjawab_draf: true, pelanggan: nama("Bu Rani") });
  expect(jawabanUntukDraf(lama, jawab, "namanya Bu Rani", konteks)).toBe(true);
  expect(jawabanUntukDraf(lama, jawab, "bukan Bu Rina, Bu Rani", konteks)).toBe(true);
  expect(jawabanUntukDraf(lama, jawab, "Atas nama Bu Rani", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, jawab, "Bu Rani", konteks)).toBe(false);
});

it("A1 'bukan Minggu, ganti Senin 7 Des' memperbarui draf yang sama", () => {
  const lama = ekstraksi({ pelanggan: nama("Bu Rina"), item: [paket], kirim: kirim({ tanggal: "2026-12-06" }) });
  const jawab = ekstraksi({ intent: "ubah", kirim: kirim({ tanggal: "2026-12-07", frasa_tanggal: "Senin 7 Des" }) });
  const teks = "bukan Minggu, ganti Senin 7 Des";
  expect(jawabanUntukDraf(lama, jawab, teks, konteks)).toBe(true);
  expect(gabungJawaban(lama, jawab, MENU).kirim.tanggal).toBe("2026-12-07");
  expect(jawabanUntukDraf(lama, jawab, "yang Selasa ganti Senin", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, { ...jawab, pelanggan: nama("Desi") }, `Desi ${teks}`, konteks)).toBe(false);
});

it.each([
  ["pesanan_baru", "lunas 500rb", 500000, PESAN_LUNAS_KURANG],
  ["info_bayar", "transfer 100rb lunas", 100000, PESAN_LUNAS_KURANG],
  ["info_bayar", "transfer 300rb", 300000, PESAN_LEBIH_SISA],
] as const)("A2 %s '%s' gagal diperiksa dan Setujui tertahan", (intent, bukti, nominal, pesan) => {
  const baru = intent === "pesanan_baru";
  const data = ekstraksi({ intent, pelanggan: nama("Bu Rina"), item: baru ? [paket] : [],
    kirim: kirim(baru ? { tanggal: "2026-12-08", bukti: "8 Des" } : {}),
    bayar: bayar(pesan === PESAN_LEBIH_SISA ? "dp" : "lunas", nominal, bukti) });
  const hasil = jalankan(data, baru ? `Bu Rina Paket A 20 8 Des ${bukti}` : `Bu Rina ${bukti}`, baru ? [] : [rina]);
  expect(hasil.pemeriksaan).toContainEqual({ kolom: "bayar.nominal", lulus: false, pesan });
  expect(tanyaSebelumSetujui(hasil.pemeriksaan)).toBe(pesan);
  expect(rencanaBayarDraf(hasil.data, 700000, baru ? 0 : 500000).jumlah).toBeLessThan(0);
});

it("A2 lunas dengan nominal sebesar sisa tetap lolos", () => {
  const data = { intent: "info_bayar" as const, bayar: bayar("lunas", 200000, "lunas 200rb") };
  expect(rencanaBayarDraf(data, 700000, 500000)).toEqual({ jumlah: 200000 });
});

it("A3 revisi 'DP 500rb' lalu 'eh sudah lunas' melunasi sisa", () => {
  const lama = ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"),
    bayar: { ...bayar("dp", 500000, "DP 500rb"), kumulatif: true } });
  const gabung = gabungJawaban(lama, ekstraksi({ intent: "ubah", menjawab_draf: true,
    bayar: bayar("lunas", null, "sudah lunas") }), MENU);
  expect(gabung.bayar.nominal).toBeNull();
  expect(gabung.bayar.kumulatif).toBeUndefined();
  expect(rencanaBayarDraf(gabung, 700000, 500000)).toEqual({ jumlah: 200000 });
});

it("A9 angka digit di bukti harus sama dengan isian", () => {
  const cek = (nominal: number, bukti: string) => jalankan(ekstraksi({ item: [paket], bayar: bayar("dp", nominal, bukti) }),
    `Paket A 20 ${bukti}`).pemeriksaan.filter((p) => p.kolom === "bayar.nominal" && !p.lulus);
  expect(cek(500000, "DP 50rb")).toContainEqual(expect.objectContaining({ pesan: "Angka di pesan berbeda dengan isian." }));
  for (const [nominal, bukti] of [[40000, "DP 40rb"], [40000, "DP 40.000"], [1500000, "DP 1,5 jt"],
    [1500000, "DP 1.5jt"], [2500000, "DP 2jt500"], [300000, "DP 300"]] as const) {
    expect(cek(nominal, bukti).filter((p) => p.pesan.startsWith("Angka"))).toEqual([]);
  }
  expect(bacaAngka("1 jt 500 rb").map((a) => a.nilai)).toEqual([1500000]);
});

it("A9 jumlah hasil 'tambah 5' tidak ditandai, dan jawaban harga tidak mengganti kutipan jumlah", () => {
  const gagalJumlah = (data: EkstraksiV1, teks: string) => jalankan(data, teks).pemeriksaan
    .filter((p) => p.kolom === "item.0.jumlah" && !p.lulus);
  const lama = ekstraksi({ item: [paket] });
  const tambah = gabungJawaban(lama, ekstraksi({ item: [item({ selisih: 5, bukti: "tambah 5" })] }), MENU);
  expect(gagalJumlah(tambah, "Paket A 20 tambah 5")).toEqual([]);
  const harga = gabungJawaban(lama, ekstraksi({ item: [item({ menu: "Paket A", harga_satuan: 40000, bukti: "harga 40rb" })] }), MENU);
  expect(harga.item[0].bukti).toBe("Paket A 20");
});
