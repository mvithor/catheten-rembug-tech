import { describe, expect, it } from "vitest";
import { pesanan } from "@/lib/periksa/contoh";
import { teksKartu } from "./teks";
import { teksKartuSelesai, teksSelesaiSudahTersimpan, teksSelesaiTersimpan } from "./teks-selesai";

const sasaran = { ...pesanan("rina", "Bu Rina", "2026-12-06"), cara: "diambil" as const, dibayar: 240000 };

describe("teks bot tandai selesai", () => {
  it("kartu lunas memakai Ambil sendiri dan tidak menulis sisa; teksKartu bercabang ke kartu selesai", () => {
    const teks = teksKartuSelesai(sasaran, "bu rina");
    expect(teks).toContain("Ambil sendiri: Minggu, 6 Des, jam 11.00");
    expect(teks).toContain("Bayar: Lunas");
    expect(teks).not.toContain("Sisa tagihan");
    expect(teks).not.toContain("—");
    expect(teksKartu({ jenis: "selesai", data: { pelanggan: { nama: "bu rina" } } as never, pemeriksaan: [], sasaran })).toBe(teks);
  });

  it("tanpa sasaran: minta tolak dan kirim ulang", () => {
    expect(teksKartuSelesai(null, null)).toContain("Pesanan tidak ditemukan.");
  });

  it("balasan setelah Setujui dan kartu lama", () => {
    expect(teksSelesaiTersimpan({ nama: "Bu Rina", sisa: 200000, tautan: "https://x/t" }).split("\n")).toEqual([
      "Pesanan Bu Rina ditandai selesai.", "Sisa tagihan Rp200.000. Pembayaran tetap bisa dicatat.", "Lihat pesanan: https://x/t",
    ]);
    expect(teksSelesaiTersimpan({ nama: null, sisa: 0, tautan: "https://x/t" })).not.toContain("Sisa");
    expect(teksSelesaiSudahTersimpan({ nama: "Bu Rina", jam: "18:05", tautan: "https://x/t" }))
      .toBe("Pesanan Bu Rina sudah ditandai selesai pukul 18.05. Lihat: https://x/t");
  });
});
