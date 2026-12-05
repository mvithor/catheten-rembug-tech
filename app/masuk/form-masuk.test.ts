import { afterEach, describe, expect, it, vi } from "vitest";
import { masukDemo } from "@/lib/ui/api";

afterEach(() => vi.unstubAllGlobals());

describe("masuk akun demo", () => {
  it("mengirim kode dalam JSON ke endpoint masuk demo", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await expect(masukDemo(" contoh ")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith("/api/masuk/demo", expect.objectContaining({
      method: "POST", credentials: "same-origin", body: '{"kode":"contoh"}',
    }));
  });

  it("menampilkan galat 401 sebagai kode tidak cocok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      galat: "kode_salah", pesan: "Kode akun demo tidak cocok.",
    }, { status: 401 })));
    await expect(masukDemo("salah")).rejects.toThrow("Kode tidak cocok.");
  });

  it("menangani endpoint yang belum tersedia tanpa masuk ke dasbor", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 404 })));
    await expect(masukDemo("contoh")).rejects.toThrow("Layanan masuk demo belum tersedia.");
  });

  it("menolak balasan HTML yang tidak berisi hasil masuk", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html></html>")));
    await expect(masukDemo("contoh")).rejects.toThrow("Balasan masuk demo tidak bisa dibaca.");
  });
});
