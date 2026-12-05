import { describe, expect, it } from "vitest";
import {
  ambilMenu,
  ambilPelanggan,
  ambilPengaturan,
  hitungRingkasanPelanggan,
  olahPelanggan,
  paginasiPelanggan,
} from "./usaha";

describe("data usaha", () => {
  it("mengambil daftar pelanggan dan menyaring berdasarkan nama atau alamat", async () => {
    const semua = await ambilPelanggan();
    expect(semua.baris.length).toBeGreaterThan(0);

    const cariNama = await ambilPelanggan({ cari: "rina" });
    expect(cariNama.baris.map((item) => item.nama)).toEqual(["Bu Rina"]);

    const cariAlamat = await ambilPelanggan({ cari: "melati" });
    expect(cariAlamat.baris.map((item) => item.nama)).toEqual(["Bu Rina"]);

    const kosong = await ambilPelanggan({ cari: "tidak-ada-pelanggan" });
    expect(kosong.baris).toEqual([]);
  });

  it("menolak pemanggilan bila signal sudah dibatalkan", async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(ambilPelanggan({}, { signal: controller.signal })).rejects.toThrow();
    await expect(ambilMenu({ signal: controller.signal })).rejects.toThrow();
    await expect(ambilPengaturan({ signal: controller.signal })).rejects.toThrow();
  });

  it("mengambil daftar menu dan pengaturan sesuai kontrak", async () => {
    const menu = await ambilMenu();
    expect(menu.baris.length).toBeGreaterThanOrEqual(4);
    expect(menu.baris.some((item) => item.satuan === "porsi")).toBe(true);

    const pengaturan = await ambilPengaturan();
    expect(pengaturan.namaUsaha).toBe("Dapur Bu Sari");
    expect(pengaturan.sambungan.whatsapp).toBe(true);
  });

  it("menghitung ringkasan dan mengurutkan pelanggan", async () => {
    const { baris } = await ambilPelanggan();
    const ringkasan = hitungRingkasanPelanggan(baris);
    expect(ringkasan.semua).toBe(baris.length);
    expect(ringkasan.belumLunas).toBe(baris.filter((item) => item.belumLunas > 0).length);

    const belumLunas = olahPelanggan(baris, {
      status: "belum_lunas",
      urut: "belumLunas",
      arah: "desc",
    });
    expect(belumLunas.every((item) => item.belumLunas > 0)).toBe(true);
    for (let i = 1; i < belumLunas.length; i += 1) {
      expect(belumLunas[i - 1].belumLunas).toBeGreaterThanOrEqual(belumLunas[i].belumLunas);
    }

    const urutNama = olahPelanggan(baris, {
      status: "semua",
      urut: "nama",
      arah: "asc",
    });
    expect(urutNama[0].nama.localeCompare(urutNama[1].nama, "id")).toBeLessThanOrEqual(0);
  });

  it("mempaginasi daftar pelanggan dan menjaga batas halaman", async () => {
    const { baris } = await ambilPelanggan();
    const hal1 = paginasiPelanggan(baris, 1, 3);
    expect(hal1.baris).toHaveLength(3);
    expect(hal1.totalHalaman).toBe(Math.ceil(baris.length / 3));
    expect(hal1.mulai).toBe(1);
    expect(hal1.selesai).toBe(3);

    const halTerakhir = paginasiPelanggan(baris, 99, 3);
    expect(halTerakhir.halaman).toBe(halTerakhir.totalHalaman);

    const kosong = paginasiPelanggan([], 1, 10);
    expect(kosong).toEqual({
      baris: [],
      halaman: 1,
      totalHalaman: 1,
      total: 0,
      mulai: 0,
      selesai: 0,
    });
  });
});
