import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DaftarDrafSchema, HariIniSchema } from "@/lib/kontrak";

async function demo() {
  return import("./harian");
}

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("NEXT_PUBLIC_HARIAN_CONTOH", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("alur pesanan demo", () => {
  it("memuat jadwal, daftar masak, dan hari kosong sesuai kontrak", async () => {
    const { ambilHariIni, ambilDraf } = await demo();
    expect(DaftarDrafSchema.parse(await ambilDraf()).draf).toHaveLength(2);
    const hari = HariIniSchema.parse(await ambilHariIni());
    expect(hari.jadwal).toHaveLength(3);
    expect(hari.daftarMasak.reduce((jumlah, item) => jumlah + item.jumlah, 0)).toBe(65);
    expect(hari.pita.find(({ tanggal }) => tanggal === "2026-12-05")).toMatchObject({ totalBox: 25 });
    expect((await ambilHariIni("2026-12-08")).jadwal).toEqual([]);
  });

  it("mode contoh memakai kapasitas 200 seperti akun demo, label sesuai satuan menu hari itu", async () => {
    const { ambilHariIni } = await demo();
    const hari = HariIniSchema.parse(await ambilHariIni());
    expect(hari.kapasitasBoxHarian).toBe(200);
    expect(hari.kapasitasSatuan).toBe(hari.jadwal.some(({ item }) => item.some(({ namaMenu }) => namaMenu === "Tumpeng Mini"))
      ? "box/porsi" : "box");
    expect((await ambilHariIni("2026-12-08")).kapasitasSatuan).toBe("box");
  });

  it("memindahkan pesanan ke jadwal sekali dan memperbarui pita serta lencana", async () => {
    const { ambilDraf, ambilHariIni, ambilRingkas, setujuiDraf, ubahDraf } = await demo();
    const [ayu] = (await ambilDraf()).draf;
    const tanggal = ayu.data.kirim.tanggal!;
    const draf = await ubahDraf(ayu.id, { jamKirim: "16:00", alamat: "Balai desa", statusBayar: "dp", nominal: 200000 });
    expect(draf.pemeriksaan).toEqual([]);
    expect(draf.data.ragu).toEqual([]);
    const hasil = await setujuiDraf(ayu.id);
    expect(await setujuiDraf(ayu.id)).toEqual(hasil);
    expect((await ambilRingkas()).menunggu).toBe(1);
    const hari = HariIniSchema.parse(await ambilHariIni(tanggal));
    expect(hari.pita.find((pita) => pita.tanggal === tanggal)).toMatchObject({ totalBox: 25, menunggu: 0 });
    expect(hari.jadwal).toEqual([expect.objectContaining({ id: hasil.orderId, jamKirim: "16:00", dibayar: 200000 })]);
    expect(hari.pembayaran).toEqual({ nilai: 300000, masuk: 200000, belum: 100000 });
  });

  it("menolak persetujuan tanpa item dan menyimpan penolakan tanpa membuat pesanan", async () => {
    const { ambilDraf, ambilHariIni, ambilRingkas, setujuiDraf, tolakDraf, ubahDraf } = await demo();
    const [, joko] = (await ambilDraf()).draf;
    await ubahDraf(joko.id, { item: [] });
    await expect(setujuiDraf(joko.id)).rejects.toMatchObject({ status: 409 });
    await tolakDraf(joko.id, { alasan: "Pesanan ganda" });
    expect((await ambilRingkas()).menunggu).toBe(1);
    expect((await ambilDraf()).draf[1].status).toBe("ditolak");
    expect((await ambilHariIni(joko.data.kirim.tanggal!)).jadwal).toEqual([]);
    await expect(setujuiDraf(joko.id)).rejects.toMatchObject({ status: 409 });
  });

  it("mengembalikan pesanan ke antrean dan menghapusnya dari jadwal ketika diurungkan", async () => {
    const { ambilDraf, ambilHariIni, ambilRingkas, langgananHarian, setujuiDraf, urungkanPersetujuan } = await demo();
    const kabar = vi.fn();
    const berhenti = langgananHarian(kabar);
    const [ayu] = (await ambilDraf()).draf;
    const tanggal = ayu.data.kirim.tanggal!;
    await setujuiDraf(ayu.id);
    expect((await ambilHariIni(tanggal)).jadwal).toHaveLength(1);
    await urungkanPersetujuan(ayu.id);
    expect((await ambilRingkas()).menunggu).toBe(2);
    expect((await ambilHariIni(tanggal)).jadwal).toEqual([]);
    expect(kabar).toHaveBeenCalledTimes(2);
    berhenti();
  });
});

describe("API harian", () => {
  it("memuat jadwal dari tanggal server dan menyertakan menu nonaktif agar kartu bisa memilih sesuai sasaran", async () => {
    vi.stubEnv("NEXT_PUBLIC_HARIAN_CONTOH", "");
    const hari = await import("@/mock/hari-ini.json");
    const draf = await import("@/mock/draf.json");
    const menu = await import("@/mock/menu.json");
    const nonaktif = { ...menu.baris[0], id: "10000000-0000-4000-8000-000000000099", aktif: false };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ menunggu: 2 }))
      .mockResolvedValueOnce(Response.json(draf.default))
      .mockResolvedValueOnce(Response.json({ baris: [...menu.baris, nonaktif] }))
      .mockResolvedValueOnce(Response.json(hari.default))
      .mockResolvedValueOnce(Response.json(hari.default));
    vi.stubGlobal("fetch", fetch);
    const { ambilRingkas, ambilDraf, ambilHariIni, ambilMenuCek } = await demo();
    await expect(ambilRingkas()).resolves.toEqual({ menunggu: 2 });
    await expect(ambilDraf()).resolves.toEqual(draf.default);
    await expect(ambilMenuCek()).resolves.toEqual([...menu.baris, nonaktif]);
    await expect(ambilHariIni()).resolves.toMatchObject({ tanggal: hari.tanggal });
    await expect(ambilHariIni(hari.tanggal)).resolves.toMatchObject({ tanggal: hari.tanggal });
    expect(fetch.mock.calls.map(([jalur]) => jalur)).toEqual([
      "/api/web/ringkas", "/api/web/draf", "/api/web/menu", "/api/web/hari-ini", "/api/web/hari-ini?tanggal=" + hari.tanggal,
    ]);
  });

  it("mengirim putusan ke endpoint yang tepat dan menyegarkan data setelah berhasil", async () => {
    vi.stubEnv("NEXT_PUBLIC_HARIAN_CONTOH", "");
    const orderId = crypto.randomUUID();
    const id = crypto.randomUUID();
    const { draf: [contoh] } = (await import("@/mock/draf.json")).default;
    const draf = { ...contoh, id };
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ orderId }))
      .mockResolvedValueOnce(Response.json({ ok: true }))
      .mockResolvedValueOnce(Response.json(draf));
    vi.stubGlobal("fetch", fetch);
    const { langgananHarian, setujuiDraf, tolakDraf, ubahDraf } = await demo();
    const kabar = vi.fn();
    const berhenti = langgananHarian(kabar);

    const persetujuan = { angkaDiperiksa: "Periksa 10 box.", versiMenu: '["versi",[]]' };
    await expect(setujuiDraf(id, persetujuan.angkaDiperiksa, persetujuan.versiMenu)).resolves.toEqual({ orderId });
    await expect(tolakDraf(id, { alasan: "Pesanan ganda" })).resolves.toEqual({ ok: true });
    await expect(ubahDraf(id, { jamKirim: "16:00" })).resolves.toEqual(draf);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch).toHaveBeenNthCalledWith(1, `/api/web/draf/${id}/setujui`, expect.objectContaining({
      method: "POST", body: JSON.stringify(persetujuan),
    }));
    expect(fetch).toHaveBeenNthCalledWith(2, `/api/web/draf/${id}/tolak`, expect.objectContaining({
      method: "POST", body: JSON.stringify({ alasan: "Pesanan ganda" }),
    }));
    expect(fetch).toHaveBeenNthCalledWith(3, `/api/web/draf/${id}`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ jamKirim: "16:00" }),
    }));
    expect(kabar).toHaveBeenCalledTimes(3);
    berhenti();
  });

  it("meneruskan pesan konflik dan tidak mengabarkan mutasi gagal", async () => {
    vi.stubEnv("NEXT_PUBLIC_HARIAN_CONTOH", "");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      galat: "draf_belum_lengkap", pesan: "Lengkapi tanggal kirim.",
    }, { status: 409 })));
    const { langgananHarian, setujuiDraf } = await demo();
    const kabar = vi.fn();
    const berhenti = langgananHarian(kabar);
    await expect(setujuiDraf(crypto.randomUUID())).rejects.toMatchObject({
      status: 409, galat: "draf_belum_lengkap", message: "Lengkapi tanggal kirim.",
    });
    expect(kabar).not.toHaveBeenCalled();
    berhenti();
  });
});
