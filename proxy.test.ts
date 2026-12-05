import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "./lib/layanan/sesi";
import { proxy } from "./proxy";

const minta = (jalur: string, token?: string) => new NextRequest(`https://contoh.example${jalur}`, {
  headers: token ? { cookie: `${NAMA_COOKIE_SESI}=${token}` } : {},
});
const diteruskan = (balasan: Response) => balasan.headers.get("x-middleware-next") === "1";
const ditulisUlangKe = (balasan: Response) => balasan.headers.get("x-middleware-rewrite");

beforeEach(() => vi.stubEnv("SESSION_SECRET", "rahasia-uji"));
afterEach(() => vi.unstubAllEnvs());

describe("proxy", () => {
  it("menjawab 401 untuk API tanpa sesi sah", async () => {
    for (const jalur of ["/api/web/hari-ini", "/api/web/draf", "/api/web/ekspor.xlsx", "/api/web/x.png", "/api/lain"]) {
      for (const token of [undefined, "palsu.palsu"]) {
        const balasan = proxy(minta(jalur, token));
        expect(balasan.status, jalur).toBe(401);
        expect(await balasan.json()).toEqual({ galat: "belum_masuk", pesan: expect.any(String) });
      }
    }
  });

  it("mengalihkan halaman dasbor lain tanpa sesi ke /masuk", () => {
    for (const jalur of ["/pesanan", "/masuk-lain", "/cek?x=1"]) {
      const balasan = proxy(minta(jalur));
      expect(balasan.status, jalur).toBe(307);
      expect(balasan.headers.get("location")).toBe("https://contoh.example/masuk");
    }
  });

  it("menulis ulang GET / tanpa sesi ke /beranda tanpa mengubah alamat, dan meneruskan / dengan sesi sah", () => {
    const tanpaSesi = proxy(minta("/"));
    expect(tanpaSesi.status).toBe(200);
    expect(tanpaSesi.headers.get("location")).toBeNull();
    expect(ditulisUlangKe(tanpaSesi)).toBe("http://contoh.example/beranda");

    const setelahKeluar = proxy(minta("/", ""));
    expect(setelahKeluar.status).toBe(200);
    expect(ditulisUlangKe(setelahKeluar)).toBe("http://contoh.example/beranda");

    const denganHeaderProxy = proxy(
      new NextRequest("http://localhost:3100/", {
        headers: { "x-forwarded-proto": "https", host: "catheten.abseninaja.com" },
      }),
    );
    expect(denganHeaderProxy.status).toBe(200);
    expect(denganHeaderProxy.headers.get("location")).toBeNull();
    expect(ditulisUlangKe(denganHeaderProxy)).toBe("http://localhost:3100/beranda");

    const token = buatTokenSesi("akun-a");
    const denganSesi = proxy(minta("/", token));
    expect(diteruskan(denganSesi)).toBe(true);
    expect(ditulisUlangKe(denganSesi)).toBeNull();
  });

  it("mengalihkan tautan bot ke API tautan", () => {
    const balasan = proxy(minta("/masuk?t=abc_-1"));
    expect(balasan.headers.get("location")).toBe("https://contoh.example/api/masuk/tautan?t=abc_-1");
  });

  it("meneruskan tujuan tautan bot, juga untuk pengguna yang sudah masuk", () => {
    for (const sesi of [undefined, buatTokenSesi("akun-a")]) {
      const balasan = proxy(minta("/masuk?t=abc&ke=%2Fpesanan", sesi));
      expect(balasan.headers.get("location")).toBe("https://contoh.example/api/masuk/tautan?t=abc&ke=%2Fpesanan");
      expect(balasan.headers.get("cache-control")).toBe("no-store");
      expect(balasan.headers.get("referrer-policy")).toBe("no-referrer");
    }
  });

  it("membuka jalur publik dan aset statis", () => {
    for (const jalur of ["/beranda", "/masuk", "/api/masuk/demo", "/api/webhooks/kirimdev", "/api/webhooks/meta", "/api/webhooks/meta?hub.mode=subscribe", "/api/sehat", "/favicon.ico", "/_next/static/a.js"]) {
      expect(diteruskan(proxy(minta(jalur))), jalur).toBe(true);
    }
  });

  it("meneruskan permintaan bersesi sah", () => {
    const token = buatTokenSesi("akun-a");
    for (const jalur of ["/", "/api/web/ringkas"]) expect(diteruskan(proxy(minta(jalur, token)))).toBe(true);
  });

  it("menutup semuanya bila SESSION_SECRET hilang", () => {
    const token = buatTokenSesi("akun-a");
    vi.stubEnv("SESSION_SECRET", "");
    expect(proxy(minta("/api/web/ringkas", token)).status).toBe(401);
  });
});
