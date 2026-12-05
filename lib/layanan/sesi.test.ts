import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bacaTokenSesi, buatTokenSesi, opsiCookieSesi, UMUR_SESI_DETIK } from "./sesi";

const awal = new Date("2026-12-05T10:00:00+07:00");
const setelah = (detik: number) => new Date(awal.getTime() + detik * 1000);

beforeEach(() => vi.stubEnv("SESSION_SECRET", "rahasia-uji"));
afterEach(() => vi.unstubAllEnvs());

describe("token sesi", () => {
  it("berlaku tujuh hari lalu kedaluwarsa", () => {
    const token = buatTokenSesi("akun-a", awal);
    expect(UMUR_SESI_DETIK).toBe(604800);
    expect(bacaTokenSesi(token, setelah(UMUR_SESI_DETIK - 1))).toMatchObject({ accountId: "akun-a" });
    expect(bacaTokenSesi(token, setelah(UMUR_SESI_DETIK))).toBeNull();
  });

  it("menolak muatan yang diubah, tanda tangan asing, dan bentuk rusak", () => {
    const token = buatTokenSesi("akun-a", awal);
    const [muatan, tanda] = token.split(".");
    const lain = Buffer.from(JSON.stringify({ accountId: "akun-b", habis: 9999999999 })).toString("base64url");
    const asing = createHmac("sha256", "rahasia-lain").update(`sesi.${muatan}`).digest("base64url");
    for (const rusak of [`${lain}.${tanda}`, `${muatan}.${asing}`, `${muatan}.`, `${token}.x`, "acak", "", undefined]) {
      expect(bacaTokenSesi(rusak, awal)).toBeNull();
    }
  });

  it("menolak tanpa SESSION_SECRET, tanpa nilai bawaan", () => {
    const token = buatTokenSesi("akun-a", awal);
    vi.stubEnv("SESSION_SECRET", "");
    expect(bacaTokenSesi(token, awal)).toBeNull();
    expect(() => buatTokenSesi("akun-a", awal)).toThrow("SESSION_SECRET");
  });

  it("cookie httpOnly, lax, dan secure hanya di produksi", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(opsiCookieSesi()).toEqual({ httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 604800 });
    vi.stubEnv("NODE_ENV", "development");
    expect(opsiCookieSesi().secure).toBe(false);
  });
});
