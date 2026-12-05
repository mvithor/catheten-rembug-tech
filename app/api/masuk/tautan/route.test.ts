import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";

const { akunDariTautan, pemilikTautan } = vi.hoisted(() => ({ akunDariTautan: vi.fn(), pemilikTautan: vi.fn() }));
vi.mock("@/lib/layanan/masuk", async (asli) => ({
  ...await asli<typeof import("@/lib/layanan/masuk")>(),
  akunDariTautan,
  pemilikTautan,
}));
vi.mock("@/lib/db", () => ({ getDb: vi.fn(), kueriAkun: vi.fn() }));

const { GET } = await import("./route");

const ID = "30000000-0000-4000-8000-000000000000";
const cookieSesi = (balasan: Response) => balasan.headers.get("set-cookie")?.includes(`${NAMA_COOKIE_SESI}=`) ?? false;
const minta = (query: string, sesi?: string) => new NextRequest(`http://localhost:3100/api/masuk/tautan?${query}`, {
  headers: sesi ? { cookie: `${NAMA_COOKIE_SESI}=${sesi}` } : {},
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_URL", "https://contoh.example");
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/masuk/tautan", () => {
  it("token sah dengan tujuan: memasang sesi lalu membuka tujuan", async () => {
    akunDariTautan.mockResolvedValue("akun-a");
    const balasan = await GET(minta(`t=abc&ke=${encodeURIComponent(`/pesanan/${ID}`)}`));
    expect(akunDariTautan).toHaveBeenCalledExactlyOnceWith("abc", `/pesanan/${ID}`);
    expect(balasan.status).toBe(303);
    expect(balasan.headers.get("location")).toBe(`https://contoh.example/pesanan/${ID}`);
    expect(cookieSesi(balasan)).toBe(true);
  });

  it("tujuan jahat diabaikan: dicocokkan sebagai / dan tidak pernah dialihkan ke luar", async () => {
    akunDariTautan.mockResolvedValue("akun-a");
    for (const ke of ["https://jahat.example", "//jahat.example", "/\\jahat.example"]) {
      const balasan = await GET(minta(`t=abc&ke=${encodeURIComponent(ke)}`));
      expect(akunDariTautan).toHaveBeenLastCalledWith("abc", "/");
      expect(balasan.headers.get("location"), ke).toBe("https://contoh.example/");
    }
  });

  it("token habis tanpa sesi: ke halaman tautan kedaluwarsa", async () => {
    akunDariTautan.mockResolvedValue(null);
    const balasan = await GET(minta(`t=abc&ke=%2Fcek%2F${ID}`));
    expect(balasan.headers.get("location")).toBe("https://contoh.example/masuk?galat=tautan");
    expect(cookieSesi(balasan)).toBe(false);
  });

  it("token habis tetapi sesi akun yang sama masih berlaku: tetap ke tujuan tanpa mengganti sesi", async () => {
    akunDariTautan.mockResolvedValue(null);
    pemilikTautan.mockResolvedValue("akun-a");
    const balasan = await GET(minta(`t=abc&ke=%2Fcek%2F${ID}`, buatTokenSesi("akun-a")));
    expect(pemilikTautan).toHaveBeenCalledExactlyOnceWith("abc", `/cek/${ID}`);
    expect(balasan.headers.get("location")).toBe(`https://contoh.example/cek/${ID}`);
    expect(cookieSesi(balasan)).toBe(false);
  });

  it.each([
    ["token tidak terdaftar", null],
    ["token milik akun lain", "akun-b"],
  ])("%s dengan sesi berlaku: ke halaman tautan kedaluwarsa", async (_judul, pemilik) => {
    akunDariTautan.mockResolvedValue(null);
    pemilikTautan.mockResolvedValue(pemilik);
    const balasan = await GET(minta(`t=abc&ke=%2Fcek%2F${ID}`, buatTokenSesi("akun-a")));
    expect(balasan.headers.get("location")).toBe("https://contoh.example/masuk?galat=tautan");
    expect(cookieSesi(balasan)).toBe(false);
  });

  it("token sah tidak memeriksa pemilik tanpa masa berlaku", async () => {
    akunDariTautan.mockResolvedValue("akun-b");
    const balasan = await GET(minta("t=abc", buatTokenSesi("akun-a")));
    expect(pemilikTautan).not.toHaveBeenCalled();
    expect(balasan.headers.get("location")).toBe("https://contoh.example/");
    expect(cookieSesi(balasan)).toBe(true);
  });
});
