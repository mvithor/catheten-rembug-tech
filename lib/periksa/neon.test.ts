import { expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "./contoh";
import { jawabanUntukDraf } from "./gabung";
import { periksa } from "./periksa";
import { cariSasaran, namaDalamBukti, type PesananAktif } from "./sasaran";
import { bacaAngka } from "./angka";

const rina: PesananAktif = {
  id: "rina-6", namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00", total: 700000,
  dibayar: 500000, statusBayar: "dp", cara: "diambil", alamat: null,
  item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }],
};
const rinaLain = { ...rina, id: "rina-8", tanggalKirim: "2026-12-08" };
const nama = (nama: string) => ({ nama, bukti: nama });
const lama = ekstraksi({ pelanggan: nama("Bu Rina"), kirim: kirim({ tanggal: "2026-12-06" }) });
const koreksi = ekstraksi({ intent: "ubah", item: [item({ jumlah: 25, bukti: "jadi 25" })] });
const konteks = { pesananAktif: [rina, rinaLain], orderId: null, sekarang: SEKARANG };

it("K2 hanya menggabungkan koreksi tanpa nama, hari, atau sasaran lain", () => {
  expect(jawabanUntukDraf(lama, koreksi, "jadi 25", konteks)).toBe(true);
  expect(jawabanUntukDraf(lama, { ...koreksi, pelanggan: nama("Desi") }, "Desi jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(ekstraksi(), { ...koreksi, pelanggan: nama("Bu Rina") }, "Bu Rina jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, koreksi, "yang Selasa jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, koreksi, "yang 8 Des jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, koreksi, "lusa jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, { ...koreksi, kirim: kirim({ tanggal: "2026-12-08" }) }, "tanggalnya ganti", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, koreksi, "Ubah pesanan Bu Rina jadi 25", konteks)).toBe(false);
  expect(jawabanUntukDraf(lama, { ...koreksi, intent: "pesanan_baru", menjawab_draf: true,
    pelanggan: nama("Bu Rina"), item: [item({ menu: "Paket A", jumlah: 20 })] }, "Bu Rina Paket A 20 box", konteks)).toBe(false);
});

function periksaUji(data: ReturnType<typeof ekstraksi>, teks: string) {
  return periksa({ ekstraksi: data, teks, menu: MENU, pesananAktif: [rina], sekarang: SEKARANG });
}

const kartuUbah = (hasil: ReturnType<typeof periksa>) => teksKartu({ ...hasil, jenis: "ubah", sasaran: rina, menu: MENU });

it("K3 pesanan lengkap membandingkan nominal kumulatif dengan DP tercatat", () => {
  for (const [nominal, harapan] of [
    [500000, "DP sudah tercatat."],
    [600000, "Bayar tambahan: *Rp100.000* (total dibayar Rp600.000)"],
    [400000, "lebih kecil dari pembayaran tercatat Rp500.000. Pembayaran tidak diubah."],
  ] as const) {
    const bukti = `DP ${nominal / 1000}rb`;
    const data = ekstraksi({ pelanggan: nama("Bu Rina"), item: [item({ menu: "Paket A", jumlah: 25, bukti: "Paket A 25" })],
      kirim: kirim({ tanggal: "2026-12-06", bukti: "6 Des" }), bayar: { status: "dp", nominal, bukti },
    });
    const hasil = periksaUji(data, `Bu Rina pesan Paket A 25 box, 6 Des, ${bukti}`);
    expect(hasil.orderId).toBe(rina.id);
    expect(kartuUbah(hasil)).toContain(harapan);
  }
});

it("K3 perubahan jumlah tidak mengubah DP, tetapi transfer lagi mencatat penambahan", () => {
  const teks = "Bu Rina tambah 5 box Paket A, DP 100rb";
  const data = ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"),
    item: [item({ menu: "Paket A", selisih: 5, bukti: "tambah 5 box Paket A" })],
    bayar: { status: "dp", nominal: 100000, bukti: "DP 100rb" },
  });
  const biasa = periksaUji(data, teks);
  expect(kartuUbah(biasa)).toContain("Pembayaran tidak diubah.");
  expect(kartuUbah(biasa)).not.toContain("total dibayar Rp600.000");
  const tambahan = periksaUji({ ...data, bayar: { ...data.bayar, bukti: "Rp100.000" } },
    "Bu Rina tambah 5 box Paket A dan transfer lagi Rp100.000");
  expect(tambahan.data.bayar.tambahan).toBe(true);
  expect(kartuUbah(tambahan)).toContain("Bayar tambahan: *Rp100.000* (total dibayar Rp600.000)");
});

it("T1 memerlukan nominal minimal Rp1.000, penanda harga, dan kutipan yang cocok", () => {
  for (const [nominal, bukti, harapan] of [
    [40000, "40,000", 40000], [40000, "40000", null], [40, "Rp40", null], [40000, "harga 50000", null],
  ] as const) {
    const hasil = periksaUji(ekstraksi({ item: [item({ menu: "Paket A", jumlah: 10, bukti: "10 box Paket A",
      harga_satuan: nominal, bukti_harga: bukti,
    })] }), `10 box Paket A ${bukti}`);
    expect(hasil.data.item[0].harga_satuan).toBe(harapan);
  }
  expect(bacaAngka("40,000 dan 1,5 juta").map((a) => a.nilai)).toEqual([40000, 1500000]);
});

it("T3 menandai perubahan yang menyasar pesanan dengan draf pembayaran lain", () => {
  const data = ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"), kirim: kirim({ jam: "11:00", bukti: "jam 11" }) });
  const hasil = periksa({ ekstraksi: data, teks: "Bu Rina pindah jam 11", menu: MENU, pesananAktif: [rina], sekarang: SEKARANG,
    drafMenunggu: [{ id: "bayar-lain", orderId: rina.id, data: ekstraksi({ intent: "info_bayar" }) }],
  });
  expect(hasil.pemeriksaan).toContainEqual(expect.objectContaining({ kolom: "sasaran.ganda", lulus: false }));
  expect(kartuUbah(hasil)).toContain("Ada kartu perubahan atau pembayaran lain untuk pesanan ini.");
});

it("S1 sapaan pada salam tidak menyeberangi tanda baca atau baris", () => {
  for (const isi of ["Halo bu, Darto pesan Paket A", "Halo Bu. Darto pesan Paket A", "Halo Bu\nDarto pesan Paket A"]) {
    expect(namaDalamBukti("Darto", "Darto", isi)).toBe("darto");
  }
  expect(namaDalamBukti("Darto", "Darto", "Halo, Pak Darto pesan Paket A")).toBe("pak darto");
});

it("S3 mengikat tanggal lama angka tanpa menganggap tanggal baru sebagai sasaran", () => {
  const calon = cariSasaran({ ekstraksi: ekstraksi({ intent: "ubah", pelanggan: nama("Bu Rina"),
    kirim: kirim({ tanggal: "2026-12-08", frasa_tanggal: "8 Des" }),
  }), teks: "Bu Rina yang 6 Des pindah 8 Des", pesananAktif: [rina, rinaLain], sekarang: SEKARANG });
  expect(calon.map(({ id }) => id)).toEqual([rina.id]);
});
