import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";
import { GalatLayanan } from "@/lib/layanan/pembayaran";

const { ubahPesanan, catatPembayaran, batalkanPesanan } = vi.hoisted(() => ({
  ubahPesanan: vi.fn(), catatPembayaran: vi.fn(), batalkanPesanan: vi.fn(),
}));
vi.mock("@/lib/layanan/pesanan", () => ({ ubahPesanan, batalkanPesanan, detailPesanan: vi.fn() }));
vi.mock("@/lib/layanan/pembayaran", async (asli) => ({
  ...(await asli<typeof import("@/lib/layanan/pembayaran")>()),
  catatPembayaran,
}));
const pesanan = await import("./route");
const bayar = await import("./pembayaran/route");
const batal = await import("./batal/route");

const id = "20000000-0000-4000-8000-000000000002";
const konteks = { params: Promise.resolve({ id }) };

function minta(metode: string, isi: unknown, bersesi = true, asal: string | null = null) {
  return new NextRequest(`https://contoh.example/api/web/pesanan/${id}`, {
    method: metode,
    body: typeof isi === "string" ? isi : JSON.stringify(isi),
    headers: {
      ...(bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {}),
      ...(asal ? { origin: asal } : {}),
    },
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  ubahPesanan.mockReset().mockResolvedValue({ id });
  catatPembayaran.mockReset().mockResolvedValue({ id });
  batalkanPesanan.mockReset().mockResolvedValue({ pesanan: { id }, perluDikembalikan: 0, sudahBatal: false });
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

describe("route batalkan pesanan", () => {
  const asal = "https://contoh.example";

  it("menolak tanpa sesi, asal lain, dan isian rusak sebelum memanggil layanan", async () => {
    expect((await batal.POST(minta("POST", {}, false, asal), konteks)).status).toBe(401);
    expect((await batal.POST(minta("POST", {}), konteks)).status).toBe(403);
    expect((await batal.POST(minta("POST", {}, true, "https://lain.example"), konteks)).status).toBe(403);
    expect((await batal.POST(minta("POST", "bukan json", true, asal), konteks)).status).toBe(400);
    expect((await batal.POST(minta("POST", { alasan: "x".repeat(201) }, true, asal), konteks)).status).toBe(400);
    expect((await batal.POST(minta("POST", { accountId: "akun-b" }, true, asal), konteks)).status).toBe(400);
    expect((await batal.POST(minta("POST", {}, true, asal), { params: Promise.resolve({ id: "bukan-uuid" }) })).status)
      .toBe(400);
    expect(batalkanPesanan).not.toHaveBeenCalled();
  });

  it("badan kosong berarti tanpa alasan; accountId dari sesi", async () => {
    expect((await batal.POST(minta("POST", "", true, asal), konteks)).status).toBe(200);
    expect(batalkanPesanan).toHaveBeenLastCalledWith("akun-a", id, {});
    const balasan = await batal.POST(minta("POST", { alasan: "  Acara diundur " }, true, asal), konteks);
    expect(await balasan.json()).toEqual({ pesanan: { id }, perluDikembalikan: 0, sudahBatal: false });
    expect(batalkanPesanan).toHaveBeenLastCalledWith("akun-a", id, { alasan: "Acara diundur" });
  });

  it("meneruskan 404 dan 409 dari layanan", async () => {
    batalkanPesanan.mockRejectedValueOnce(new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan."));
    expect((await batal.POST(minta("POST", {}, true, asal), konteks)).status).toBe(404);
    batalkanPesanan.mockRejectedValueOnce(
      new GalatLayanan(409, "pesanan_selesai", "Pesanan yang sudah selesai tidak bisa dibatalkan."),
    );
    const balasan = await batal.POST(minta("POST", {}, true, asal), konteks);
    expect(balasan.status).toBe(409);
    expect((await balasan.json()).galat).toBe("pesanan_selesai");
  });
});
