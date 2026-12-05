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
    const { ambilDraf, ambilHariIni, ambilRingkas, setujuiDraf, urungkanPersetujuan } = await demo();
    const [ayu] = (await ambilDraf()).draf;
    const tanggal = ayu.data.kirim.tanggal!;
    await setujuiDraf(ayu.id);
    expect((await ambilHariIni(tanggal)).jadwal).toHaveLength(1);
    await urungkanPersetujuan(ayu.id);
    expect((await ambilRingkas()).menunggu).toBe(2);
    expect((await ambilHariIni(tanggal)).jadwal).toEqual([]);
  });
});

describe("API harian", () => {
  it("memuat data dari tiga endpoint dan menolak keputusan sampai rute aksi tersedia", async () => {
    vi.stubEnv("NEXT_PUBLIC_HARIAN_CONTOH", "");
    const hari = await import("@/mock/hari-ini.json");
    const draf = await import("@/mock/draf.json");
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ menunggu: 2 }))
      .mockResolvedValueOnce(Response.json(draf.default))
      .mockResolvedValueOnce(Response.json(hari.default))
      .mockResolvedValueOnce(Response.json(hari.default));
    vi.stubGlobal("fetch", fetch);
    const { ambilRingkas, ambilDraf, ambilHariIni, setujuiDraf } = await demo();
    await expect(ambilRingkas()).resolves.toEqual({ menunggu: 2 });
    await expect(ambilDraf()).resolves.toEqual(draf.default);
    await expect(ambilHariIni()).resolves.toMatchObject({ tanggal: hari.tanggal });
    await expect(ambilHariIni(hari.tanggal)).resolves.toMatchObject({ tanggal: hari.tanggal });
    await expect(setujuiDraf(draf.default.draf[0].id)).rejects.toMatchObject({ status: 503 });
    expect(fetch.mock.calls.map(([jalur]) => jalur)).toEqual([
      "/api/web/ringkas", "/api/web/draf", "/api/web/hari-ini", "/api/web/hari-ini?tanggal=" + hari.tanggal,
    ]);
  });
});
