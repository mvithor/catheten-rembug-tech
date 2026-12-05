import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";
import { GalatLayanan } from "@/lib/layanan/pembayaran";

const { ubahPesanan, catatPembayaran } = vi.hoisted(() => ({ ubahPesanan: vi.fn(), catatPembayaran: vi.fn() }));
vi.mock("@/lib/layanan/pesanan", () => ({ ubahPesanan, detailPesanan: vi.fn() }));
vi.mock("@/lib/layanan/pembayaran", async (asli) => ({
  ...(await asli<typeof import("@/lib/layanan/pembayaran")>()),
  catatPembayaran,
}));
const pesanan = await import("./route");
const bayar = await import("./pembayaran/route");

const id = "20000000-0000-4000-8000-000000000002";
const konteks = { params: Promise.resolve({ id }) };

function minta(metode: string, isi: unknown, bersesi = true) {
  return new NextRequest(`https://contoh.example/api/web/pesanan/${id}`, {
    method: metode,
    body: typeof isi === "string" ? isi : JSON.stringify(isi),
    headers: bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {},
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  ubahPesanan.mockReset().mockResolvedValue({ id });
  catatPembayaran.mockReset().mockResolvedValue({ id });
});
afterEach(() => vi.unstubAllEnvs());

describe("route tulis pesanan", () => {
  it("menolak tanpa sesi dan isian rusak sebelum memanggil layanan", async () => {
    expect((await pesanan.PATCH(minta("PATCH", { alasan: "x" }, false), konteks)).status).toBe(401);
    expect((await pesanan.PATCH(minta("PATCH", { jamKirim: "10:00" }), konteks)).status).toBe(400);
    expect((await pesanan.PATCH(minta("PATCH", { alasan: "x", accountId: "akun-b" }), konteks)).status).toBe(400);
    expect((await bayar.POST(minta("POST", "bukan json"), konteks)).status).toBe(400);
    expect((await bayar.POST(minta("POST", { jumlah: 0, tanggal: "2026-12-06" }), konteks)).status).toBe(400);
    expect(ubahPesanan).not.toHaveBeenCalled();
    expect(catatPembayaran).not.toHaveBeenCalled();
  });

  it("memakai accountId dari sesi dan meneruskan galat usaha", async () => {
    const isi = { jumlah: 200000, tanggal: "2026-12-06" };
    expect((await bayar.POST(minta("POST", isi), konteks)).status).toBe(200);
    expect(catatPembayaran).toHaveBeenCalledExactlyOnceWith("akun-a", id, isi);

    ubahPesanan.mockRejectedValue(new GalatLayanan(409, "pesanan_batal", "Pesanan ini sudah dibatalkan."));
    const balasan = await pesanan.PATCH(minta("PATCH", { alasan: "x" }), konteks);
    expect(balasan.status).toBe(409);
    expect(await balasan.json()).toEqual({ galat: "pesanan_batal", pesan: "Pesanan ini sudah dibatalkan." });
  });
});
