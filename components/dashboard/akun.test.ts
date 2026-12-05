import { describe, expect, it } from "vitest";
import { identitasAkun, tampilDataContoh } from "./akun";

const akun = { namaUsaha: "Warung Uji", namaPemilik: "bu tini wati", demo: false };

describe("identitas di rangka", () => {
  it("memakai nama dari server", () => {
    expect(identitasAkun(akun, false)).toEqual({ usaha: "Warung Uji", pemilik: "bu tini wati", inisial: "BT" });
    expect(identitasAkun({ ...akun, namaPemilik: "Sari" }, true)?.inisial).toBe("S");
  });

  it("tidak mengarang nama selama server belum menjawab", () => {
    expect(identitasAkun(undefined, false)).toBeUndefined();
  });

  it("memakai nama contoh hanya pada mode data contoh lokal", () => {
    expect(identitasAkun(undefined, true)).toEqual({ usaha: "Dapur Bu Sari", pemilik: "Bu Sari", inisial: "BS" });
  });
});

describe("label Data contoh", () => {
  it("mengikuti penanda akun demo dari server", () => {
    expect(tampilDataContoh({ akunDemo: true, contohLokal: false, bawaan: false })).toBe(true);
    expect(tampilDataContoh({ akunDemo: false, contohLokal: false, bawaan: true })).toBe(false);
  });

  it("tetap tampil bila layar membaca data contoh lokal", () => {
    expect(tampilDataContoh({ akunDemo: false, contohLokal: true, bawaan: false })).toBe(true);
  });

  it("memakai aturan bawaan bila penanda belum ada", () => {
    expect(tampilDataContoh({ akunDemo: undefined, contohLokal: false, bawaan: true })).toBe(true);
    expect(tampilDataContoh({ akunDemo: undefined, contohLokal: false, bawaan: false })).toBe(false);
  });
});
