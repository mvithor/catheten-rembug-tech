import { describe, expect, it, vi } from "vitest";
import { EkstraksiV1Schema } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { ekstraksi } from "./contoh";
import { periksaDataUsaha } from "./data-usaha";

const baris = <T>(data: T) => ({ get: () => data });
const pelanggan = { id: "p1", nama: "Bu Rina", namaLain: ["Mbak Rin"], alamat: "Jl. Mawar 5", telepon: null };
const menu = { id: "m1", nama: "Paket A", alias: ["pkt a"], harga: 35000, satuan: "box", aktif: true };
const kueri = {
  pelanggan: { findAll: vi.fn(), findOne: vi.fn() },
  menu: { findAll: vi.fn(), findOne: vi.fn() },
};

function periksa(teks: string, perubahan: Record<string, unknown>) {
  const intent = ["alamat", "telepon", "nama_lain"].includes(String(perubahan.aksi)) ? "ubah_pelanggan" : "ubah_menu";
  const data = EkstraksiV1Schema.parse({ ...ekstraksi(), intent, perubahan_usaha: perubahan });
  return periksaDataUsaha(kueri as unknown as ReturnType<typeof kueriAkun>, data, teks);
}

describe("pemeriksaan perubahan data usaha", () => {
  it.each([
    ["alamat Bu Rina sekarang Jl. Kenanga 5", { aksi: "alamat", nama: "Bu Rina", nilai: "Jl. Kenanga 5", bukti: "Jl. Kenanga 5" }, "Jl. Mawar 5", "Jl. Kenanga 5"],
    ["nomor Bu Rina 0800 000 000", { aksi: "telepon", nama: "Bu Rina", nilai: "0800000000", bukti: "0800 000 000" }, null, "0800000000"],
    ["Rina juga dipanggil Bu Rin", { aksi: "nama_lain", nama: "Rina", nilai: "Bu Rin", bukti: "Bu Rin" }, ["Mbak Rin"], ["Mbak Rin", "Bu Rin"]],
  ])("membuat perbandingan pelanggan dari %s", async (teks, perubahan, lama, baru) => {
    kueri.pelanggan.findAll.mockResolvedValue([baris(pelanggan)]);
    kueri.pelanggan.findOne.mockResolvedValue(baris(pelanggan));
    await expect(periksa(teks, perubahan)).resolves.toMatchObject({ perubahan: { id: "p1", nama: "Bu Rina", lama, baru } });
  });

  it("menolak sasaran ganda dan tidak mengisi nama yang hilang", async () => {
    const perubahan = { aksi: "alamat", nama: "Rina", nilai: "Jl. Kenanga 5", bukti: "Jl. Kenanga 5" };
    kueri.pelanggan.findAll.mockResolvedValue([baris(pelanggan), baris({ ...pelanggan, id: "p2", nama: "Rina" })]);
    await expect(periksa("alamat Rina sekarang Jl. Kenanga 5", perubahan)).resolves.toMatchObject({ pesan: expect.stringContaining("Lebih dari satu") });
    kueri.pelanggan.findAll.mockResolvedValue([baris({ ...pelanggan, nama: "Bu Rina Dewi" })]);
    await expect(periksa("alamat Rina sekarang Jl. Kenanga 5", perubahan)).resolves.toMatchObject({ pesan: expect.stringContaining("Tidak ada pelanggan") });
  });

  it.each([
    ["pkt a naik jadi 37rb", { aksi: "harga", nama: "pkt a", nilai: 37000, bukti: "37rb" }, { id: "m1", lama: 35000, baru: 37000 }],
    ["tambah menu Nasi Kuning 30rb per box", { aksi: "tambah", nama: "Nasi Kuning", harga: 30000, satuan: "box", bukti: "30rb" }, { lama: null, baru: { harga: 30000, satuan: "box" } }],
    ["Paket A tidak dijual lagi", { aksi: "nonaktif", nama: "Paket A", bukti: "tidak dijual lagi" }, { id: "m1", lama: true, baru: false }],
  ])("membuat perbandingan menu dari %s", async (teks, perubahan, hasil) => {
    kueri.menu.findAll.mockResolvedValue([baris(menu)]);
    kueri.menu.findOne.mockResolvedValue(baris(menu));
    await expect(periksa(teks, perubahan)).resolves.toMatchObject({ perubahan: hasil });
  });

  it.each([
    [999, "Rp999", "Paket A naik jadi Rp999"],
    [37000, "37rb", "Paket A naik jadi 39rb"],
    [37000, "37rb", "Paket A naik jadi -37rb"],
    [5000, "5rb", "Paket A naik jadi 37,5rb"],
    [37000, "37", "Paket A naik jadi 37"],
  ])("menolak nominal %s dengan bukti %s", async (nilai, bukti, teks) => {
    await expect(periksa(teks, { aksi: "harga", nama: "Paket A", nilai, bukti })).resolves.toMatchObject({ pesan: expect.stringContaining("harga") });
  });

  it.each(["box", "boks", "kotak", "porsi", "dus", "pcs", "bungkus", "pax"])(
    "menolak nilai harga bila diikuti satuan jumlah %s di pesan, walau kutipan AI dipotong",
    async (satuan) => {
      const teks = `Paket A naik jadi 37rb ${satuan}`;
      await expect(periksa(teks, { aksi: "harga", nama: "Paket A", nilai: 37000, bukti: "37rb" }))
        .resolves.toMatchObject({ pesan: expect.stringContaining("Tulis harga baru") });
      await expect(periksa(teks, { aksi: "harga", nama: "Paket A", nilai: 37000, bukti: `37rb ${satuan}` }))
        .resolves.toMatchObject({ pesan: expect.stringContaining("Tulis harga baru") });
    },
  );

  it("menolak isian ekstra, campuran data pelanggan pada intent menu, dan snapshot dari AI", () => {
    const data = { ...ekstraksi(), intent: "ubah_menu", perubahan_usaha: { aksi: "nonaktif", nama: "Paket A", bukti: "tidak dijual lagi" } };
    expect(EkstraksiV1Schema.safeParse(data).success).toBe(true);
    expect(EkstraksiV1Schema.safeParse({ ...data, perubahan_usaha: { ...data.perubahan_usaha, id: "lain" } }).success).toBe(false);
    expect(EkstraksiV1Schema.safeParse({ ...data, intent: "ubah_pelanggan" }).success).toBe(false);
    expect(EkstraksiV1Schema.safeParse({ ...data, perubahanUsaha: { id: "lain" } }).success).toBe(false);
  });
});
