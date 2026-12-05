import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";

const daftarPesanan = vi.fn();
const detailPesanan = vi.fn();
const eksporPesanan = vi.fn();
vi.mock("@/lib/layanan/pesanan", () => ({ daftarPesanan, detailPesanan }));
vi.mock("@/lib/layanan/ekspor", () => ({ eksporPesanan }));
const daftar = await import("./route");
const detail = await import("./[id]/route");
const ekspor = await import("../ekspor.xlsx/route");

const id = "20000000-0000-4000-8000-000000000001";

function minta(jalur: string, bersesi = true) {
  return new NextRequest(`https://contoh.example/api/web/${jalur}`, {
    headers: bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {},
  });
}
const konteks = (nilai: string) => ({ params: Promise.resolve({ id: nilai }) });

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  daftarPesanan.mockReset().mockResolvedValue({ baris: [] });
  detailPesanan.mockReset().mockResolvedValue({ id });
  eksporPesanan.mockReset().mockResolvedValue(new Uint8Array([80, 75]));
});
afterEach(() => vi.unstubAllEnvs());

describe("route baca pesanan dan ekspor", () => {
  it("menolak tanpa sesi", async () => {
    expect((await daftar.GET(minta("pesanan", false))).status).toBe(401);
    expect((await detail.GET(minta(`pesanan/${id}`, false), konteks(id))).status).toBe(401);
    expect((await ekspor.GET(minta("ekspor.xlsx?isi=pesanan", false))).status).toBe(401);
    expect(daftarPesanan).not.toHaveBeenCalled();
    expect(eksporPesanan).not.toHaveBeenCalled();
  });

  it("meneruskan saringan dengan accountId dari sesi, menolak accountId dari klien", async () => {
    expect((await daftar.GET(minta("pesanan?status=dp&cari=rina&hal=2&dari="))).status).toBe(200);
    expect(daftarPesanan).toHaveBeenCalledExactlyOnceWith("akun-a", {
      status: "dp", cari: "rina", hal: 2, per: 10, dari: undefined,
    });
    expect((await daftar.GET(minta("pesanan?accountId=akun-b"))).status).toBe(400);
  });

  it("menjawab 400 untuk id rusak dan 404 untuk pesanan yang tidak ada", async () => {
    expect((await detail.GET(minta("pesanan/x"), konteks("x"))).status).toBe(400);
    detailPesanan.mockResolvedValue(null);
    expect((await detail.GET(minta(`pesanan/${id}`), konteks(id))).status).toBe(404);
    expect(detailPesanan).toHaveBeenCalledExactlyOnceWith("akun-a", id);
  });

  it("mengirim berkas xlsx sebagai unduhan", async () => {
    const balasan = await ekspor.GET(minta("ekspor.xlsx?dari=2026-12-01&isi=pesanan,masak"));
    expect(balasan.status).toBe(200);
    expect(balasan.headers.get("Content-Type")).toContain("spreadsheetml");
    expect(balasan.headers.get("Content-Disposition")).toContain('filename="catheten-2026-12-01.xlsx"');
    expect(eksporPesanan).toHaveBeenCalledExactlyOnceWith("akun-a", { dari: "2026-12-01", isi: ["pesanan", "masak"] });
    expect((await ekspor.GET(minta("ekspor.xlsx"))).status).toBe(400);
  });
});
