import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { tanyaSebelumSetujui } from "./batas";
import { ekstraksi, item, MENU, pesanan, SEKARANG } from "./contoh";
import { periksa } from "./periksa";
import { adaTandaBayarTambahan, PESAN_LEBIH_SISA, rencanaBayarDraf } from "./rencana-bayar";

const lama = {
  ...pesanan("contoh", "Pak Contoh", "2026-12-06", 35),
  statusBayar: "dp" as const, dibayar: 300000,
};
const periksaUji = (data: ReturnType<typeof ekstraksi>, teks?: string) =>
  periksa({ ekstraksi: data, teks, sekarang: SEKARANG, menu: MENU, pesananAktif: [lama] });

it.each([
  "DP ditambah 250 ribu", "DP nambah 250 ribu", "DP tambahan 250 ribu",
  "menambah DP 250 ribu", "tambah DP 250 ribu", "DP lagi 250 ribu",
  "bayar lagi 250 ribu", "transfer lagi 250 ribu", "pelunasan 250 ribu",
])("mengenali tambahan di %s", (teks) => expect(adaTandaBayarTambahan(teks)).toBe(true));

it.each(["DP 250 ribu", "tambah 10 box harga Rp17.000", "nambah 10 kotak"])(
  "tidak menganggap %s sebagai tambahan pembayaran", (teks) => expect(adaTandaBayarTambahan(teks)).toBe(false),
);

it("menampilkan angka yang hilang dari transkrip dan tetap memeriksa batas tambahan DP", () => {
  const data = ekstraksi({
    intent: "ubah", pelanggan: { nama: "Pak Contoh", bukti: "Pak Contoh" },
    transkrip: "Pak Contoh yang Minggu 6 Desember, tambah 150 box lagi. DP ditambah 250 ribu. "
      + "Tambah Snack Box 10 kotak yang harga 17.000.",
    item: [item({ menu: "Snack Box", selisih: 10, bukti: "Tambah Snack Box 10 kotak" })],
    bayar: { status: "dp", nominal: 250000, bukti: "250 ribu" },
  });
  const hasil = periksaUji(data);
  const pesan = "Belum dipakai dari pesan: 150 box, Rp17.000. Periksa sebelum setuju.";
  expect(hasil.orderId).toBe(lama.id);
  expect(hasil.data.bayar.tambahan).toBe(true);
  expect(hasil.pemeriksaan.some(({ lulus, pesan }) => lulus && pesan === "Angka cocok dengan pesan.")).toBe(false);
  const kartuKurang = teksKartu({ ...hasil, jenis: "ubah", sasaran: lama, menu: MENU });
  expect(kartuKurang).toContain(pesan);
  expect(kartuKurang).toContain("Tambahan pembayaran Rp250.000 melebihi sisa pembayaran.");
  expect(tanyaSebelumSetujui(hasil.pemeriksaan)).toContain(pesan);
  expect(rencanaBayarDraf(hasil.data, 540000, 300000)).toEqual({ jumlah: -1, peringatan: PESAN_LEBIH_SISA });
  expect(rencanaBayarDraf(hasil.data, 590000, 300000)).toEqual({ jumlah: 250000 });

  const denganHarga = periksaUji({ ...data, item: [{
    ...data.item[0], harga_satuan: 17000, bukti_harga: "harga 17.000",
  }] });
  const kartu = teksKartu({ ...denganHarga, jenis: "ubah", sasaran: lama, menu: MENU });
  expect(kartu).toContain("Belum dipakai dari pesan: 150 box. Periksa sebelum setuju.");
  expect(kartu).toContain("Bayar tambahan: *Rp250.000* (total dibayar Rp550.000)");
});

it("mendeteksi tambahan yang kebetulan sama dengan jumlah dan DP lama", () => {
  const data = ekstraksi({ intent: "ubah", pelanggan: { nama: "Pak Contoh", bukti: "Pak Contoh" } });
  const teks = "Pak Contoh, tambah Snack Box 35 box. DP ditambah Rp300.000.";
  const hasil = periksaUji(data, teks);
  expect(hasil.pemeriksaan).toContainEqual(expect.objectContaining({
    pesan: "Belum dipakai dari pesan: 35 box, Rp300.000. Periksa sebelum setuju.",
  }));
  const rujukan = periksaUji(data, "Pak Contoh, pesanan lama 35 box dengan DP lama Rp300.000.");
  expect(rujukan.pemeriksaan.some(({ pesan }) => pesan.startsWith("Belum dipakai dari pesan:"))).toBe(false);
});

it.each([
  ["DP Rp250.000; snek 35 box sekarang, tambah 10 kotak; harga Rp12.000, DP lama Rp300.000.", []],
  ["DP Rp250.000, tambah 10 kotak @17.000 untuk jam 10.00 WIB, 06/12/2026. Kontak 0812.345.678.", ["Rp17.000"]],
  ["Pak Contoh, kirim 6 Desember jam 11:30 ke rumah No. 12.000, RT 003/RW 015. HP +62 812-345-678.", []],
  ["Jam 08.00, No: 12.000, telepon +62 (812) 345.678. Pesanan 10 box.", []],
  ["Tambah 10 pcs dan 3 bungkus. DP 250rb, harga 17.000, biaya 1,5jt.", ["3 bungkus", "Rp17.000", "Rp1.500.000"]],
  ["Tambah sepuluh kotak. DP dua ratus lima puluh ribu. Enam porsi menyusul.", ["6 porsi"]],
  ["Harga satu juta lima ratus ribu. DP 250rb. Biaya 2jt500.", ["Rp1.500.000", "Rp2.500.000"]],
  ["Harga 250rb untuk 10 box, DP 250rb.", ["Rp250.000"]],
  ["Tambah 10 box harga Rp12.000 dan transfer Rp12.000.", ["Rp12.000"]],
] as const)("memeriksa kelengkapan dalam %s", (teks, sisa) => {
  const hasil = periksaUji(ekstraksi({
    intent: "ubah", pelanggan: { nama: "Pak Contoh", bukti: "Pak Contoh" },
    item: [item({ menu: "Snack Box", selisih: 10, bukti: teks })],
    bayar: { status: "dp", nominal: 250000, bukti: teks },
  }), "Pak Contoh. " + teks);
  const pesan = hasil.pemeriksaan.find(({ pesan }) => pesan.startsWith("Belum dipakai dari pesan:"));
  expect(pesan?.pesan).toBe(sisa.length ? `Belum dipakai dari pesan: ${sisa.join(", ")}. Periksa sebelum setuju.` : undefined);
});

type ContohUji = {
  id: number;
  jenis_masukan: string;
  isi: string;
  jawaban: {
    intent: ReturnType<typeof ekstraksi>["intent"];
    pelanggan: string | null;
    item: Partial<ReturnType<typeof item>>[];
    bayar: Pick<ReturnType<typeof ekstraksi>["bayar"], "status" | "nominal">;
  };
};
const contohUji = readFileSync(new URL("../../docs/data/contoh-uji.jsonl", import.meta.url), "utf8")
  .trim().split("\n").map((baris): ContohUji => JSON.parse(baris));

it.each(contohUji)("memeriksa angka contoh sintetis $id", ({ id, isi, jawaban, jenis_masukan }) => {
  const jumlahLama: Record<number, number> = { 4: 10, 5: 20, 10: 15, 12: 30, 13: 20, 23: 2, 27: 8, 29: 20, 34: 10, 35: 5 };
  const pesananAktif = jumlahLama[id] && jawaban.pelanggan
    ? [pesanan("lama", jawaban.pelanggan, "2026-12-12", jumlahLama[id])] : [];
  const hasil = periksa({
    ekstraksi: ekstraksi({
      intent: jawaban.intent, pelanggan: { nama: jawaban.pelanggan, bukti: jawaban.pelanggan },
      item: jawaban.item.map((satu) => item({ ...satu, bukti: isi })), bayar: { ...jawaban.bayar, bukti: isi },
      transkrip: jenis_masukan === "teks" ? null : isi,
    }),
    teks: jenis_masukan === "teks" ? isi : undefined,
    menu: MENU, pesananAktif, sekarang: SEKARANG, sasaranTerpilih: pesananAktif[0],
  });
  expect(hasil.pemeriksaan.some(({ pesan }) => pesan.startsWith("Belum dipakai dari pesan:"))).toBe(false);
});
