import { describe, expect, it } from "vitest";
import { ApiWebError } from "@/lib/ui/api";
import { AMBANG_SISA, BATAS_TEKS, galatTambah, PESAN_BATAS_PEMAKAIAN, PESAN_BUKAN_PESANAN, teksSisa } from "./logika";

describe("teksSisa", () => {
  it("tersembunyi selama sisa lebih dari 200 karakter", () => {
    expect(teksSisa(0)).toBeNull();
    expect(teksSisa(BATAS_TEKS - AMBANG_SISA - 1)).toBeNull();
  });

  it("muncul saat sisa 200 karakter atau kurang", () => {
    expect(teksSisa(BATAS_TEKS - AMBANG_SISA)).toBe("Sisa 200 karakter");
    expect(teksSisa(1850)).toBe("Sisa 150 karakter");
    expect(teksSisa(BATAS_TEKS - 1)).toBe("Sisa 1 karakter");
    expect(teksSisa(BATAS_TEKS)).toBe("Batas 2000 karakter tercapai.");
  });
});

describe("galatTambah", () => {
  it("memetakan bukan_pesanan ke kalimat tegas tanpa menambah hitungan percobaan", () => {
    const sebab = new ApiWebError("Pesan ini sepertinya bukan pesanan.", 400, "bukan_pesanan");
    expect(galatTambah(sebab, 2)).toEqual({ pesan: PESAN_BUKAN_PESANAN, gagalBaca: 2 });
    expect(PESAN_BUKAN_PESANAN).toBe("CATHETEN hanya mencatat pesanan. Tempel chat pesanan pelanggan.");
  });

  it("menampilkan pesan server untuk 429 batas_pemakaian tanpa menambah hitungan", () => {
    const sebab = new ApiWebError("Batas 60 pesan per jam tercapai. Coba lagi pukul 14.00.", 429, "batas_pemakaian");
    expect(galatTambah(sebab, 1)).toEqual({ pesan: "Batas 60 pesan per jam tercapai. Coba lagi pukul 14.00.", gagalBaca: 1 });
  });

  it("menampilkan pesan 400 dari server apa adanya", () => {
    const sebab = new ApiWebError("Teks terlalu panjang. Maksimal 2000 karakter.", 400, "masukan_tidak_valid");
    expect(galatTambah(sebab, 0)).toEqual({ pesan: "Teks terlalu panjang. Maksimal 2000 karakter.", gagalBaca: 0 });
  });

  it("hanya gagal_baca yang dihitung, dan percobaan ketiga meminta kirim ulang", () => {
    const sebab = new ApiWebError("Teks belum bisa dibaca.", 500, "gagal_baca");
    expect(galatTambah(sebab, 0)).toEqual({ pesan: "Teks belum bisa dibaca.", gagalBaca: 1 });
    expect(galatTambah(sebab, 2)).toEqual({ pesan: "Pesanan belum berhasil dibaca. Coba kirim ulang.", gagalBaca: 3 });
  });

  it("memakai cadangan untuk galat yang bukan Error", () => {
    expect(galatTambah("aneh", 0)).toEqual({ pesan: "Pesanan belum bisa dibaca. Coba lagi.", gagalBaca: 0 });
  });

  it("cadangan batas pemakaian sesuai kontrak", () => {
    expect(PESAN_BATAS_PEMAKAIAN).toBe("Batas pemakaian per jam tercapai. Coba lagi nanti.");
  });
});
