import { describe, expect, it } from "vitest";
import { ApiWebError } from "@/lib/ui/api";
import { pesanGagalMasuk, tautanWhatsApp } from "./bantuan";

describe("tautan Buka WhatsApp", () => {
  it("hanya menyisakan angka dari nilai lingkungan", () => {
    expect(tautanWhatsApp("+00 (000) 000-000")).toBe("https://wa.me/00000000000");
  });

  it("memakai alamat dasar bila nilainya kosong", () => {
    for (const kosong of [undefined, "", "   ", "belum diisi"]) {
      expect(tautanWhatsApp(kosong)).toBe("https://wa.me/");
    }
  });
});

describe("pesan gagal masuk", () => {
  it("menandai kolom saat kode tidak dikenali", () => {
    expect(pesanGagalMasuk(new ApiWebError("Kode tidak cocok.", 401, "kode_salah"))).toEqual({
      pesan: "Kode demo tidak dikenali. Periksa lagi huruf dan angkanya, misalnya O dan 0.",
      kodeSalah: true,
    });
  });

  it("meneruskan pesan lain tanpa menandai kolom", () => {
    expect(pesanGagalMasuk(new Error("Server belum bisa dihubungi. Coba lagi."))).toEqual({
      pesan: "Server belum bisa dihubungi. Coba lagi.",
      kodeSalah: false,
    });
    expect(pesanGagalMasuk("entah")).toEqual({ pesan: "Masuk belum berhasil. Coba lagi.", kodeSalah: false });
  });
});
