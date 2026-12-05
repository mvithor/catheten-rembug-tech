import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";
import { GalatLayanan } from "@/lib/layanan/pembayaran";

const { tandaiSelesai } = vi.hoisted(() => ({ tandaiSelesai: vi.fn() }));
vi.mock("@/lib/layanan/pesanan-selesai", () => ({ tandaiSelesai }));
const selesai = await import("./route");

const id = "20000000-0000-4000-8000-000000000002";
const asal = "https://contoh.example";
const konteks = { params: Promise.resolve({ id }) };

function minta(bersesi = true, dari: string | null = asal) {
  return new NextRequest(`${asal}/api/web/pesanan/${id}/selesai`, {
    method: "POST",
    headers: {
      ...(bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {}),
      ...(dari ? { origin: dari } : {}),
    },
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  tandaiSelesai.mockReset().mockResolvedValue({ id, status: "selesai" });
});
afterEach(() => vi.unstubAllEnvs());

describe("route tandai selesai", () => {
  it("menolak tanpa sesi, asal lain, dan id rusak sebelum memanggil layanan", async () => {
    expect((await selesai.POST(minta(false), konteks)).status).toBe(401);
    expect((await selesai.POST(minta(true, null), konteks)).status).toBe(403);
    expect((await selesai.POST(minta(true, "https://lain.example"), konteks)).status).toBe(403);
    expect((await selesai.POST(minta(), { params: Promise.resolve({ id: "bukan-uuid" }) })).status).toBe(400);
    expect(tandaiSelesai).not.toHaveBeenCalled();
  });

  it("accountId dari sesi dan membalas pesanan", async () => {
    const balasan = await selesai.POST(minta(), konteks);
    expect(balasan.status).toBe(200);
    expect(await balasan.json()).toEqual({ id, status: "selesai" });
    expect(tandaiSelesai).toHaveBeenCalledExactlyOnceWith("akun-a", id);
  });

  it("meneruskan 404 dan 409 dari layanan", async () => {
    tandaiSelesai.mockRejectedValueOnce(new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan."));
    expect((await selesai.POST(minta(), konteks)).status).toBe(404);
    tandaiSelesai.mockRejectedValueOnce(new GalatLayanan(409, "pesanan_batal", "Pesanan yang sudah dibatalkan tidak bisa ditandai selesai."));
    const balasan = await selesai.POST(minta(), konteks);
    expect(balasan.status).toBe(409);
    expect(await balasan.json()).toEqual({
      galat: "pesanan_batal", pesan: "Pesanan yang sudah dibatalkan tidak bisa ditandai selesai.",
    });
  });
});
