import { describe, expect, it } from "vitest";
import hariIni from "@/mock/hari-ini.json";
import ringkas from "@/mock/ringkas.json";
import draf from "@/mock/draf.json";
import pesanan from "@/mock/pesanan.json";
import pesananDetail from "@/mock/pesanan-detail.json";
import penjualan from "@/mock/penjualan.json";
import pelanggan from "@/mock/pelanggan.json";
import menu from "@/mock/menu.json";
import pengaturan from "@/mock/pengaturan.json";
import {
  DaftarDrafSchema,
  DaftarMenuSchema,
  DaftarPelangganSchema,
  DaftarPesananSchema,
  DrafSchema,
  EkstraksiV1Schema,
  HariIniSchema,
  PengaturanSchema,
  PenjualanSchema,
  PesananDetailSchema,
  QueryDaftarPesananSchema,
  QueryEksporSchema,
  RingkasSchema,
  TipeMediaEkspor,
  UbahDrafSchema,
  kontrakWeb,
  type PesananRingkas,
} from "@/lib/kontrak";

function totalPesanan(baris: PesananRingkas[]) {
  return baris.reduce(
    (hasil, pesanan) => ({
      nilai: hasil.nilai + pesanan.total,
      masuk: hasil.masuk + pesanan.dibayar,
      belum: hasil.belum + pesanan.sisa,
      box: hasil.box + pesanan.totalBox,
    }),
    { nilai: 0, masuk: 0, belum: 0, box: 0 },
  );
}

describe("kontrak K2 dan K3", () => {
  it.each([
    ["hari-ini", HariIniSchema, hariIni],
    ["ringkas", RingkasSchema, ringkas],
    ["draf", DaftarDrafSchema, draf],
    ["pesanan", DaftarPesananSchema, pesanan],
    ["pesanan-detail", PesananDetailSchema, pesananDetail],
    ["penjualan", PenjualanSchema, penjualan],
    ["pelanggan", DaftarPelangganSchema, pelanggan],
    ["menu", DaftarMenuSchema, menu],
    ["pengaturan", PengaturanSchema, pengaturan],
  ] as const)("mock %s sesuai keluaran API", (_nama, skema, data) => {
    expect(skema.parse(data)).toEqual(data);
  });

  it("mempertahankan saran jam di luar data yang diekstrak", () => {
    const ayu = DrafSchema.parse(draf.draf[0]);
    expect(ayu.data.kirim.jam).toBeNull();
    expect(ayu.data.kirim.bagian_hari).toBe("sore");
    expect(ayu.saran.jamKirim).toBe("15:00");
    expect(ayu.data.kirim.alamat).toBeNull();
    expect(EkstraksiV1Schema.safeParse({ ...ayu.data, versi: "2" }).success).toBe(false);
    expect(DrafSchema.parse(draf.draf[1]).data.bayar.status).toBeNull();
  });

  it("memeriksa filter, tanggal, dan masukan perubahan", () => {
    expect(QueryDaftarPesananSchema.parse({ status: "dp", hal: "2", per: "20" }))
      .toEqual({ status: "dp", hal: 2, per: 20 });
    expect(QueryDaftarPesananSchema.parse({})).toEqual({ hal: 1, per: 10 });
    expect(QueryDaftarPesananSchema.safeParse({ dari: "2026-02-30" }).success).toBe(false);
    expect(QueryDaftarPesananSchema.safeParse({ dari: "2026-12-07", sampai: "2026-12-05" }).success)
      .toBe(false);
    expect(QueryDaftarPesananSchema.safeParse({ hal: "0x10" }).success).toBe(false);
    expect(QueryEksporSchema.parse({ isi: "pesanan,masak,bayar" }).isi)
      .toEqual(["pesanan", "masak", "bayar"]);
    expect(QueryEksporSchema.safeParse({ isi: "pesanan,menu" }).success).toBe(false);
    expect(UbahDrafSchema.safeParse({ accountId: pesananDetail.id }).success).toBe(false);
    expect(UbahDrafSchema.safeParse({ jamKirim: "11:30:00" }).success).toBe(false);
    expect(UbahDrafSchema.safeParse({ item: [{ menuItemId: menu.baris[0].id, jumlah: 0 }] }).success)
      .toBe(false);
  });

  it("memeriksa parameter, perubahan, dan keluaran unduhan di kontrak web", () => {
    const id = pesananDetail.id;
    expect(kontrakWeb["GET pesanan/:id"].parameter.parse({ id })).toEqual({ id });
    expect(kontrakWeb["GET pesanan/:id"].parameter.safeParse({ id: "bukan-uuid" }).success)
      .toBe(false);

    const pesananUbah = kontrakWeb["PATCH pesanan/:id"];
    expect(pesananUbah.body.parse({ jamKirim: "10:30", alasan: "Permintaan pelanggan" }))
      .toEqual({ jamKirim: "10:30", alasan: "Permintaan pelanggan" });
    expect(pesananUbah.body.safeParse({ jamKirim: "10:30" }).success).toBe(false);

    const pembayaran = kontrakWeb["POST pesanan/:id/pembayaran"];
    expect(pembayaran.body.parse({ jumlah: 200_000, tanggal: "2026-12-06" }))
      .toEqual({ jumlah: 200_000, tanggal: "2026-12-06" });
    expect(pembayaran.body.safeParse({ jumlah: 0, tanggal: "2026-12-06" }).success).toBe(false);

    const unduhan = kontrakWeb["GET ekspor.xlsx"].keluaran;
    expect(unduhan.safeParse(new Blob([], { type: TipeMediaEkspor })).success).toBe(true);
    expect(unduhan.safeParse(new Blob([], { type: "application/json" })).success).toBe(false);
  });
});

describe("konsistensi data demo K7", () => {
  const daftar = () => DaftarPesananSchema.parse(pesanan);

  it("menghitung total, jumlah box, sisa, dan status bayar dari data pesanan", () => {
    const { baris, total, jumlahPerStatus } = daftar();
    const hargaMenu = new Map(menu.baris.map(({ nama, harga }) => [nama, harga]));
    for (const order of baris) {
      const totalItem = order.item.reduce((jumlah, item) => {
        expect(item.hargaSatuan).toBe(hargaMenu.get(item.namaMenu));
        return jumlah + item.jumlah * item.hargaSatuan;
      }, 0);
      expect(order.total).toBe(totalItem);
      expect(order.totalBox).toBe(order.item.reduce((jumlah, item) => jumlah + item.jumlah, 0));
      expect(order.sisa).toBe(Math.max(0, totalItem - order.dibayar));
      const status = order.dibayar >= totalItem ? "lunas" : order.dibayar > 0 ? "dp" : "belum_bayar";
      expect(order.statusBayar).toBe(status);
    }
    expect(total).toBe(baris.length);
    expect(jumlahPerStatus).toEqual({
      semua: baris.length,
      belumBayar: baris.filter((order) => order.statusBayar === "belum_bayar").length,
      dp: baris.filter((order) => order.statusBayar === "dp").length,
      lunas: baris.filter((order) => order.statusBayar === "lunas").length,
    });
  });

  it("menyamakan detail dan catatan bayar dengan pesanan yang dirujuk", () => {
    const { kutipan, riwayat, pembayaran, teksTagihan, item, ...detail } = PesananDetailSchema.parse(pesananDetail);
    const itemRingkas = item.map(({ namaMenu, jumlah, hargaSatuan }) => ({ namaMenu, jumlah, hargaSatuan }));
    expect({ ...detail, item: itemRingkas }).toEqual(daftar().baris.find(({ id }) => id === detail.id));
    expect(pembayaran.reduce((jumlah, bayar) => jumlah + bayar.jumlah, 0)).toBe(detail.dibayar);
    expect(kutipan?.bukti.length).toBeGreaterThan(0);
    expect(riwayat[0].jenis).toBe("dibuat");
    expect(teksTagihan).toContain("Rp200.000");
  });

  it("menyamakan jadwal, daftar masak, pembayaran, dan draf menunggu", () => {
    const hari = HariIniSchema.parse(hariIni);
    const { baris } = daftar();
    const orderHariIni = baris.filter((order) => order.tanggalKirim === hari.tanggal);
    const { nilai, masuk, belum, box } = totalPesanan(orderHariIni);
    const drafMenunggu = DaftarDrafSchema.parse(draf).draf.filter(({ status }) => status === "menunggu");
    expect(hari.tanggal).toBe("2026-12-06");
    expect(hari.jadwal).toEqual(orderHariIni);
    expect(hari.pembayaran).toEqual({ nilai, masuk, belum });
    expect(hari.daftarMasak.reduce((jumlah, item) => jumlah + item.jumlah, 0)).toBe(box);
    for (const entri of hari.daftarMasak) {
      const jumlah = orderHariIni.flatMap((order) => order.item)
        .filter((item) => item.namaMenu === entri.namaMenu)
        .reduce((total, item) => total + item.jumlah, 0);
      expect(entri.jumlah).toBe(jumlah);
    }
    expect(RingkasSchema.parse(ringkas).menunggu).toBe(2);
    expect(drafMenunggu).toHaveLength(ringkas.menunggu);
    expect(hari.pita.reduce((jumlah, hari) => jumlah + hari.menunggu, 0)).toBe(ringkas.menunggu);
    for (const entri of hari.pita) {
      const jadwal = baris.filter(({ tanggalKirim }) => tanggalKirim === entri.tanggal);
      expect(entri.totalBox).toBe(totalPesanan(jadwal).box);
      expect(entri.menunggu).toBe(drafMenunggu.filter(({ data }) => data.kirim.tanggal === entri.tanggal).length);
    }
    expect(hari.perluTindakan.filter(({ jenis }) => jenis === "cek").map(({ draftId }) => draftId))
      .toEqual(drafMenunggu.map(({ id }) => id));
    for (const tindakan of hari.perluTindakan.filter(({ jenis }) => jenis === "tagih")) {
      expect(orderHariIni.find(({ id }) => id === tindakan.orderId)?.sisa).toBeGreaterThan(0);
    }
  });

  it("menyamakan penjualan Desember dan ringkasan pelanggan dengan pesanan demo", () => {
    const { baris } = daftar();
    const orderBulanIni = baris.filter(({ tanggalKirim, status }) => tanggalKirim.startsWith("2026-12") && status !== "batal");
    const { nilai, masuk, belum, box } = totalPesanan(orderBulanIni);
    const laporan = PenjualanSchema.parse(penjualan);
    expect(laporan.penjualan).toBe(nilai);
    expect(laporan.uangMasuk).toBe(masuk);
    expect(laporan.belumDibayar).toBe(belum);
    expect(laporan.jumlahPesanan).toBe(orderBulanIni.length);
    expect(laporan.jumlahBox).toBe(box);
    expect(laporan.grafik.map(({ bulan }) => bulan)).toEqual([
      "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12",
    ]);
    expect(laporan.grafik.at(-2)?.nilai).toBe(laporan.bulanLalu);
    expect(laporan.grafik.at(-1)?.nilai).toBe(nilai);
    for (const bulan of laporan.grafik.slice(0, -1)) {
      expect(bulan.nilai).toBeGreaterThanOrEqual(18_000_000);
      expect(bulan.nilai).toBeLessThanOrEqual(27_000_000);
    }
    expect(laporan.tagihanTerbesar).toEqual(orderBulanIni.filter(({ sisa }) => sisa > 0)
      .sort((a, b) => b.sisa - a.sisa));
    expect(laporan.menuTerlaris.reduce((jumlah, item) => jumlah + item.nilai, 0)).toBe(nilai);
    expect(laporan.menuTerlaris.reduce((jumlah, item) => jumlah + item.jumlah, 0)).toBe(box);
    expect(laporan.pelangganTerbesar.reduce((jumlah, item) => jumlah + item.nilai, 0)).toBe(nilai);
    for (const entri of DaftarPelangganSchema.parse(pelanggan).baris) {
      const pesananPelanggan = baris.filter(({ namaTampil }) => namaTampil === entri.nama);
      const { nilai, belum } = totalPesanan(pesananPelanggan);
      expect(entri.telepon).toBeNull();
      expect(entri.pesanan).toBe(pesananPelanggan.length);
      expect(entri.nilai).toBe(nilai);
      expect(entri.belumLunas).toBe(belum);
    }
  });
});
