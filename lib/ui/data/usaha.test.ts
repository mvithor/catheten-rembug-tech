import { afterEach, describe, expect, it, vi } from "vitest";
import type { Menu, Pelanggan } from "@/lib/kontrak";
import {
  ambilMenu,
  ambilPelanggan,
  ambilPengaturan,
  hitungRingkasanPelanggan,
  olahPelanggan,
  paginasiPelanggan,
  tambahMenu,
  ubahMenu,
  ubahPelanggan,
  ubahPengaturan,
} from "./usaha";

const ID = "3f6f2a1e-8c1d-4a52-9a53-0d9f1d3c7b11";
const pelanggan = (nama: string, nilai: number, belumLunas: number): Pelanggan => ({
  id: ID, nama, alamat: null, telepon: null, pesanan: 1, nilai, belumLunas,
});
const daftar = [
  pelanggan("Pelanggan C", 300_000, 0),
  pelanggan("Pelanggan A", 100_000, 50_000),
  pelanggan("Pelanggan B", 200_000, 75_000),
  pelanggan("Pelanggan D", 400_000, 0),
];
const menu: Menu = { id: ID, nama: "Paket A", harga: 35_000, satuan: "box", alias: [], isi: null, aktif: true };
const pengaturan = {
  namaUsaha: "Dapur Contoh", namaPemilik: "Pemilik", kota: null, demo: true, sambungan: { whatsapp: false },
};

function balas(muatan: unknown, status = 200) {
  const tiruan = vi.fn().mockImplementation(async () => Response.json(muatan, { status }));
  vi.stubGlobal("fetch", tiruan);
  return tiruan;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("data usaha dari API", () => {
  it("membaca pelanggan, menu, dan pengaturan, dengan pencarian di server", async () => {
    let tiruan = balas({ baris: daftar });
    await expect(ambilPelanggan()).resolves.toEqual({ baris: daftar });
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/pelanggan", expect.objectContaining({ method: "GET" }));
    await ambilPelanggan({ cari: "bu & pak" });
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/pelanggan?cari=bu+%26+pak", expect.anything());

    tiruan = balas({ baris: [menu] });
    await expect(ambilMenu()).resolves.toEqual({ baris: [menu] });
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/menu", expect.anything());

    tiruan = balas(pengaturan);
    await expect(ambilPengaturan()).resolves.toEqual(pengaturan);
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/pengaturan", expect.anything());
  });

  it("menulis lewat metode dan jalur kontrak", async () => {
    const isianMenu = { nama: "Paket A", harga: 35_000, satuan: "box" as const, alias: ["paket a"], isi: null, aktif: true };

    const denganNamaLain = { ...daftar[0], namaLain: ["Bu C"] };
    let tiruan = balas(denganNamaLain);
    await expect(ubahPelanggan(ID, { namaLain: denganNamaLain.namaLain })).resolves.toEqual(denganNamaLain);
    expect(tiruan).toHaveBeenLastCalledWith(`/api/web/pelanggan/${ID}`, expect.objectContaining({
      method: "PATCH", body: '{"namaLain":["Bu C"]}',
    }));
    tiruan = balas({ ...denganNamaLain, namaLain: [] });
    await ubahPelanggan(ID, { namaLain: [] });
    expect(tiruan).toHaveBeenLastCalledWith(`/api/web/pelanggan/${ID}`, expect.objectContaining({
      method: "PATCH", body: '{"namaLain":[]}',
    }));

    tiruan = balas(menu);
    await tambahMenu(isianMenu);
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/menu", expect.objectContaining({
      method: "POST", body: JSON.stringify(isianMenu),
    }));
    await ubahMenu(ID, isianMenu);
    expect(tiruan).toHaveBeenLastCalledWith(`/api/web/menu/${ID}`, expect.objectContaining({ method: "PATCH" }));

    tiruan = balas(pengaturan);
    await ubahPengaturan({ namaUsaha: "Dapur Contoh", namaPemilik: "Pemilik", kota: null });
    expect(tiruan).toHaveBeenLastCalledWith("/api/web/pengaturan", expect.objectContaining({ method: "PATCH" }));
  });

  it.each([
    { nomorCatheten: "Nomor bot uji", nomorPemilik: "0800-xxxx-x000" },
    { nomorCatheten: null, nomorPemilik: null },
  ])("meneruskan nomor WhatsApp dari pengaturan: %j", async (nomor) => {
    const balasan = { ...pengaturan, ...nomor };
    balas(balasan);
    await expect(ambilPengaturan()).resolves.toEqual(balasan);
  });

  it("meneruskan pesan galat server dan menolak balasan di luar kontrak", async () => {
    balas({ galat: "nama_menu_dipakai", pesan: "Nama menu itu sudah ada." }, 409);
    await expect(tambahMenu({ nama: "Paket A", harga: 1, satuan: "box", alias: [], aktif: true }))
      .rejects.toThrow("Nama menu itu sudah ada.");

    balas({ baris: [{ id: "bukan-uuid" }] });
    await expect(ambilMenu()).rejects.toThrow("Balasan server tidak bisa dibaca.");
  });
});

describe("olahan daftar pelanggan", () => {
  it("menghitung ringkasan, menyaring, dan mengurutkan", () => {
    expect(hitungRingkasanPelanggan(daftar)).toEqual({ semua: 4, belumLunas: 2 });
    expect(olahPelanggan(daftar, { status: "belum_lunas", urut: "belumLunas", arah: "desc" }).map((p) => p.nama))
      .toEqual(["Pelanggan B", "Pelanggan A"]);
    expect(olahPelanggan(daftar, { status: "semua", urut: "nama", arah: "asc" })[0].nama).toBe("Pelanggan A");
  });

  it("membagi halaman dan menjaga batasnya", () => {
    expect(paginasiPelanggan(daftar, 1, 3)).toMatchObject({ totalHalaman: 2, mulai: 1, selesai: 3 });
    expect(paginasiPelanggan(daftar, 99, 3).halaman).toBe(2);
    expect(paginasiPelanggan([], 1, 10)).toEqual({
      baris: [], halaman: 1, totalHalaman: 1, total: 0, mulai: 0, selesai: 0,
    });
  });
});
