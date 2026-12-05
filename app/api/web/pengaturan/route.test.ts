// Route pelanggan, menu, dan pengaturan: sesi, validasi, dan accountId.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";

const layanan = vi.hoisted(() => ({
  daftarPelanggan: vi.fn(), ubahPelanggan: vi.fn(), daftarMenu: vi.fn(), tambahMenu: vi.fn(), ubahMenu: vi.fn(),
  ambilPengaturan: vi.fn(), ubahPengaturan: vi.fn(),
}));
vi.mock("@/lib/layanan/pelanggan", () => layanan);
vi.mock("@/lib/layanan/menu", () => layanan);
vi.mock("@/lib/layanan/pengaturan", () => layanan);

const pengaturan = await import("./route");
const pelanggan = await import("../pelanggan/route");
const satuPelanggan = await import("../pelanggan/[id]/route");
const menu = await import("../menu/route");
const satuMenu = await import("../menu/[id]/route");

const id = "40000000-0000-4000-8000-000000000001";
const konteks = { params: Promise.resolve({ id }) };
const isiMenu = { nama: "Paket A", harga: 35000, satuan: "box", alias: [], aktif: true };

function minta(jalur: string, metode = "GET", isi?: unknown, bersesi = true) {
  return new NextRequest(`https://contoh.example/api/web/${jalur}`, {
    method: metode,
    body: isi === undefined ? undefined : JSON.stringify(isi),
    headers: bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {},
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  for (const tiruan of Object.values(layanan)) tiruan.mockReset().mockResolvedValue([]);
});
afterEach(() => vi.unstubAllEnvs());

describe("route pelanggan, menu, pengaturan", () => {
  it("menolak tanpa sesi", async () => {
    const balasan = await Promise.all([
      pelanggan.GET(minta("pelanggan", "GET", undefined, false)),
      satuPelanggan.PATCH(minta(`pelanggan/${id}`, "PATCH", {}, false), konteks),
      menu.GET(minta("menu", "GET", undefined, false)),
      menu.POST(minta("menu", "POST", isiMenu, false)),
      satuMenu.PATCH(minta(`menu/${id}`, "PATCH", isiMenu, false), konteks),
      pengaturan.GET(minta("pengaturan", "GET", undefined, false)),
      pengaturan.PATCH(minta("pengaturan", "PATCH", {}, false)),
    ]);
    expect(balasan.map(({ status }) => status)).toEqual(Array(7).fill(401));
    for (const tiruan of Object.values(layanan)) expect(tiruan).not.toHaveBeenCalled();
  });

  it("menolak accountId dari klien dan isian kurang", async () => {
    expect((await menu.POST(minta("menu", "POST", { ...isiMenu, accountId: "akun-b" }))).status).toBe(400);
    expect((await satuMenu.PATCH(minta(`menu/${id}`, "PATCH", { harga: 1 }), konteks)).status).toBe(400);
    expect((await satuPelanggan.PATCH(minta(`pelanggan/${id}`, "PATCH", { accountId: "akun-b" }), konteks)).status).toBe(400);
    expect((await pengaturan.PATCH(minta("pengaturan", "PATCH", { namaUsaha: "x" }))).status).toBe(400);
  });

  it("meneruskan accountId dari sesi dan membungkus daftar dalam baris", async () => {
    expect(await (await pelanggan.GET(minta("pelanggan?cari=rina"))).json()).toEqual({ baris: [] });
    expect(await (await menu.GET(minta("menu"))).json()).toEqual({ baris: [] });
    await menu.POST(minta("menu", "POST", isiMenu));
    expect(layanan.daftarPelanggan).toHaveBeenCalledExactlyOnceWith("akun-a", "rina");
    expect(layanan.tambahMenu).toHaveBeenCalledExactlyOnceWith("akun-a", isiMenu);
  });

  it("kapasitas harian: bilangan bulat 1 sampai 10000 atau null; selain itu 400 dengan kalimat kapasitas", async () => {
    const profil = { namaUsaha: "Dapur", namaPemilik: "Bu Sari", kota: null };
    for (const kapasitasBoxHarian of [0, -5, 12.5, 10001, "150"]) {
      const balasan = await pengaturan.PATCH(minta("pengaturan", "PATCH", { ...profil, kapasitasBoxHarian }));
      expect(balasan.status).toBe(400);
      expect(await balasan.json()).toMatchObject({ galat: "kapasitas_salah" });
    }
    expect(layanan.ubahPengaturan).not.toHaveBeenCalled();
    for (const kapasitasBoxHarian of [150, null]) {
      expect((await pengaturan.PATCH(minta("pengaturan", "PATCH", { ...profil, kapasitasBoxHarian }))).status).toBe(200);
    }
    expect(layanan.ubahPengaturan.mock.calls).toEqual([
      ["akun-a", { ...profil, kapasitasBoxHarian: 150 }],
      ["akun-a", { ...profil, kapasitasBoxHarian: null }],
    ]);
  });
});
