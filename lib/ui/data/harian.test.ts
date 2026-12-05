import { beforeEach, describe, expect, it, vi } from "vitest";
import { DaftarDrafSchema, HariIniSchema } from "@/lib/kontrak";

async function demo() {
  return import("./harian");
}

beforeEach(() => vi.resetModules());

describe("alur pesanan demo", () => {
  it("memuat jadwal, daftar masak, dan hari kosong sesuai kontrak", async () => {
    const { ambilHariIni, ambilDraf } = await demo();
    expect(DaftarDrafSchema.parse(await ambilDraf()).draf).toHaveLength(2);
    const hari = HariIniSchema.parse(await ambilHariIni());
    expect(hari.jadwal).toHaveLength(3);
    expect(hari.daftarMasak.reduce((jumlah, item) => jumlah + item.jumlah, 0)).toBe(65);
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
});
