import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiWebError, apiWeb } from "./api";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiWeb", () => {
  it("mengambil JSON dengan sesi dan meneruskan sinyal pembatalan", async () => {
    const signal = new AbortController().signal;
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ menunggu: 2 }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiWeb<{ menunggu: number }>("ringkas", { signal })).resolves.toEqual({ menunggu: 2 });
    expect(fetchMock).toHaveBeenCalledWith("/api/web/ringkas", expect.objectContaining({
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    }));
  });

  it("mengirim JSON dengan metode yang dipilih", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);

    await apiWeb("tambah", { metode: "POST", isi: { teks: "Pesan 20 box" } });
    expect(fetchMock).toHaveBeenCalledWith("/api/web/tambah", expect.objectContaining({
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: '{"teks":"Pesan 20 box"}',
    }));
  });

  it("mengirim FormData apa adanya tanpa Content-Type JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetchMock);
    const isi = new FormData();
    isi.append("berkas", new Blob(["x"], { type: "image/jpeg" }), "nota.jpg");

    await apiWeb("tambah", { metode: "POST", isi });
    expect(fetchMock).toHaveBeenCalledWith("/api/web/tambah", expect.objectContaining({
      method: "POST",
      headers: { Accept: "application/json" },
      body: isi,
    }));
  });

  it("menjaga pesan dan kode galat dari API", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ galat: "isian_kurang", pesan: "Isi jam kirim." }, { status: 409 }),
    ));

    const hasil = await apiWeb("draf/contoh/setujui", { metode: "POST" }).catch((error: unknown) => error);
    expect(hasil).toBeInstanceOf(ApiWebError);
    expect(hasil).toMatchObject({ message: "Isi jam kirim.", galat: "isian_kurang", status: 409 });
  });

  it("mengalihkan status 401 ke halaman masuk", async () => {
    const replace = vi.fn();
    vi.stubGlobal("window", { location: { pathname: "/", replace } });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status: 401 })));

    await expect(apiWeb("ringkas")).rejects.toMatchObject({
      message: "Sesi berakhir. Masuk lagi untuk melanjutkan.",
      status: 401,
    });
    expect(replace).toHaveBeenCalledWith("/masuk");
  });

  it("memberi pesan Indonesia untuk galat jaringan dan respons yang bukan JSON", async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(new Response("<html>Bad Gateway</html>", { status: 502 }))
      .mockResolvedValueOnce(new Response("<html>OK</html>"));
    vi.stubGlobal("fetch", fetchMock);

    await expect(apiWeb("ringkas")).rejects.toThrow("Tidak bisa terhubung ke server.");
    await expect(apiWeb("ringkas")).rejects.toMatchObject({ message: "Permintaan belum berhasil.", status: 502 });
    await expect(apiWeb("ringkas")).rejects.toThrow("Balasan server tidak bisa dibaca.");
  });

  it("tidak mengalihkan jika permintaan sudah dibatalkan", async () => {
    const replace = vi.fn();
    const controller = new AbortController();
    vi.stubGlobal("window", { location: { pathname: "/", replace } });
    vi.stubGlobal("fetch", vi.fn().mockImplementation(async () => {
      controller.abort();
      return new Response(null, { status: 401 });
    }));

    await expect(apiWeb("ringkas", { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("apiWeb batas pemakaian", () => {
  it("membawa pesan server untuk 429 batas_pemakaian", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(
      Response.json({ galat: "batas_pemakaian", pesan: "Batas pemakaian per jam tercapai. Coba lagi nanti." }, { status: 429 }),
    ));
    await expect(apiWeb("tambah", { metode: "POST", isi: { teks: "x" } })).rejects.toMatchObject({
      status: 429, galat: "batas_pemakaian", message: "Batas pemakaian per jam tercapai. Coba lagi nanti.",
    });
  });

  it("memakai cadangan batas pemakaian bila 429 datang tanpa badan JSON", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Too Many Requests", { status: 429 })));
    await expect(apiWeb("tambah", { metode: "POST", isi: { teks: "x" } })).rejects.toMatchObject({
      status: 429, message: "Batas pemakaian per jam tercapai. Coba lagi nanti.",
    });
  });
});
