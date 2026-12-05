import { describe, expect, it } from "vitest";
import { identitasAkun, labelDataContoh, teksIdentitas } from "./akun";

const akun = { namaUsaha: "Warung Uji", namaPemilik: "bu tini wati", demo: false };

describe("identitas di rangka", () => {
  it("memakai nama dari server", () => {
    expect(identitasAkun(akun)).toEqual({ usaha: "Warung Uji", pemilik: "bu tini wati", inisial: "BT" });
    expect(identitasAkun({ ...akun, namaPemilik: "Sari" })?.inisial).toBe("S");
  });

  it("tidak mengarang nama selama server belum menjawab", () => {
    expect(identitasAkun(undefined)).toBeUndefined();
  });
});

describe("label Data contoh", () => {
  it("mengikuti penanda akun demo dari server", () => {
    expect(labelDataContoh(true)).toBe("Data contoh");
    expect(labelDataContoh(false)).toBeUndefined();
    expect(labelDataContoh(undefined)).toBeUndefined();
  });

  it("menampilkan nama usaha di HP untuk akun biasa dan akun demo", () => {
    expect(teksIdentitas(akun.namaUsaha, false)).toBe("Warung Uji");
    expect(teksIdentitas(akun.namaUsaha, true)).toBe("Warung Uji · Data contoh");
    expect(teksIdentitas(undefined, undefined)).toBe("");
  });
});
