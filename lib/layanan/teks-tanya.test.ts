import { describe, expect, it } from "vitest";
import { ekstraksi, item, kirim } from "@/lib/periksa/contoh";
import { teksTanyaPelanggan } from "./teks-tanya";

const ayu = ekstraksi({
  pelanggan: { nama: "Mbak Ayu", bukti: "Mbak Ayu" },
  item: [item({ menu: "Snack Box", jumlah: 25 })],
  kirim: kirim({ tanggal: "2026-12-08", bagian_hari: "sore", cara: "diantar" }),
});

describe("teks tanya pelanggan", () => {
  it("menulis contoh persis", () => {
    expect(teksTanyaPelanggan("pesanan_baru", ayu)).toBe(
      "Mbak Ayu, terima kasih pesanannya: Snack Box 25 box untuk Selasa, 8 Des.\n"
      + "Boleh minta alamat lengkap pengirimannya dan jam berapa paling pas diantar? 🙏",
    );
  });

  it("null bila isian lengkap atau bukan pesanan baru", () => {
    const lengkap = { ...ayu, kirim: { ...ayu.kirim, jam: "15:00", alamat: "Jl. Uji 1" } };
    expect(teksTanyaPelanggan("pesanan_baru", lengkap)).toBeNull();
    expect(teksTanyaPelanggan("ubah", { ...ayu, intent: "ubah" })).toBeNull();
  });

  it("menyapa Kak bila nama kosong, tanpa tanggal, dan menggabung tiga pertanyaan", () => {
    const data = ekstraksi({ item: [item({ menu: "Snack Box", jumlah: 25 }), item({ menu: "Paket A", jumlah: 10 })] });
    expect(teksTanyaPelanggan("pesanan_baru", data)).toBe(
      "Kak, terima kasih pesanannya: Snack Box 25 box dan Paket A 10 box.\n"
      + "Boleh tahu untuk tanggal berapa, mau diantar atau diambil sendiri, dan jam berapa paling pas? 🙏",
    );
  });

  it("diambil tanpa jam", () => {
    const data = { ...ayu, kirim: kirim({ tanggal: "2026-12-08", cara: "diambil" }) };
    expect(teksTanyaPelanggan("pesanan_baru", data)).toBe(
      "Mbak Ayu, terima kasih pesanannya: Snack Box 25 box untuk Selasa, 8 Des.\n"
      + "Boleh tahu jam berapa paling pas diambil? 🙏",
    );
  });
});
