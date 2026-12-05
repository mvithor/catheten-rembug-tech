import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";

const ambilHariIni = vi.fn();
vi.mock("@/lib/layanan/hari-ini", () => ({ ambilHariIni }));
const { GET } = await import("./route");

function minta(kueri = "", bersesi = true) {
  return new NextRequest(`https://contoh.example/api/web/hari-ini${kueri}`, {
    headers: bersesi ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi("akun-a")}` } : {},
  });
}

beforeEach(() => {
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  ambilHariIni.mockReset().mockResolvedValue({ tanggal: "2026-12-06" });
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/web/hari-ini", () => {
  it("memakai accountId dari sesi dan tanggal dari kueri", async () => {
    expect((await GET(minta("?tanggal=2026-12-06"))).status).toBe(200);
    expect((await GET(minta())).status).toBe(200);
    expect(ambilHariIni.mock.calls).toEqual([["akun-a", "2026-12-06"], ["akun-a", undefined]]);
  });

  it("menolak tanpa sesi, tanggal rusak, dan accountId dari klien", async () => {
    expect((await GET(minta("", false))).status).toBe(401);
    for (const kueri of ["?tanggal=kemarin", "?accountId=akun-b"]) {
      expect((await GET(minta(kueri))).status).toBe(400);
    }
    expect(ambilHariIni).not.toHaveBeenCalled();
  });

  it("menjawab 500 tanpa membocorkan isi galat", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    ambilHariIni.mockRejectedValue(new Error("rincian rahasia"));
    const balasan = await GET(minta());
    expect(balasan.status).toBe(500);
    expect(await balasan.text()).not.toContain("rahasia");
  });
});
