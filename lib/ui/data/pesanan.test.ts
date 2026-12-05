import { afterEach, describe, expect, it, vi } from "vitest";
import { PenjualanSchema, TipeMediaEkspor } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import detail from "@/mock/pesanan-detail.json";
import { belumDibayarLainnya, bulanBerjalan, geserBulan, muatPenjualan } from "./penjualan";
import {
  catatPembayaran,
  muatDaftarPesanan,
  muatDetailPesanan,
  rentangCepat,
  tanggalAcuanPesanan,
  tambahPesanan,
  unduhEkspor,
  ubahPesanan,
  urlEkspor,
  waktuWib,
} from "./pesanan";

const dasar = { hal: 1, per: 10 };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("data pesanan", () => {
  it("mengirim saringan, pencarian dan halaman, lalu memakai hasil server", async () => {
    const fetch = vi.fn().mockResolvedValue(Response.json(contoh));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    const saring = { dari: "2026-12-06", sampai: "2026-12-07", status: "dp", cari: " nasi & ayam ", cara: "diantar", hal: 2, per: 20 } as const;
    await expect(muatDaftarPesanan(saring, signal)).resolves.toEqual(contoh);
    const [jalur, opsi] = fetch.mock.calls[0];
    const url = new URL(jalur, "https://contoh.test");
    expect(url.pathname).toBe("/api/web/pesanan");
    expect(Object.fromEntries(url.searchParams)).toEqual({ ...saring, cari: "nasi & ayam", hal: "2", per: "20" });
    expect(opsi).toMatchObject({ method: "GET", signal });
  });

  it("menolak balasan daftar yang tidak sesuai kontrak", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ baris: [] })));
    await expect(muatDaftarPesanan(dasar)).rejects.toThrow("Balasan server tidak bisa dibaca.");
  });

  it("memakai detail server dan mengembalikan null hanya untuk 404", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json(detail))
      .mockResolvedValueOnce(Response.json({}, { status: 404 }))
      .mockResolvedValueOnce(Response.json({ pesan: "Coba lagi." }, { status: 500 }));
    vi.stubGlobal("fetch", fetch);
    await expect(muatDetailPesanan(detail.id)).resolves.toEqual(detail);
    expect(fetch).toHaveBeenCalledWith(`/api/web/pesanan/${detail.id}`, expect.anything());
    await expect(muatDetailPesanan(detail.id)).resolves.toBeNull();
    await expect(muatDetailPesanan(detail.id)).rejects.toMatchObject({ status: 500, message: "Coba lagi." });
  });

  it("membuka kartu hasil baca server dan menolak teks kosong tanpa POST kedua", async () => {
    const draftId = crypto.randomUUID();
    const fetch = vi.fn().mockResolvedValue(Response.json({ draftId }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    await expect(tambahPesanan("Pesan snack 10", signal)).resolves.toEqual({ draftId });
    expect(fetch).toHaveBeenCalledWith("/api/web/tambah", expect.objectContaining({
      method: "POST", body: JSON.stringify({ teks: "Pesan snack 10" }), signal,
    }));
    await expect(tambahPesanan("   ")).rejects.toThrow("Isi teks pesanan");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("membedakan kegagalan pembacaan dari teks yang bukan pesanan", async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce(Response.json({ galat: "gagal_baca", pesan: "Teks belum bisa dibaca." }, { status: 500 }))
      .mockResolvedValueOnce(Response.json({ galat: "bukan_pesanan", pesan: "Periksa teks yang ditempel." }, { status: 400 }));
    vi.stubGlobal("fetch", fetch);
    await expect(tambahPesanan("Pesan snack 10")).rejects.toMatchObject({ status: 500, galat: "gagal_baca" });
    await expect(tambahPesanan("Terima kasih")).rejects.toMatchObject({ status: 400, galat: "bukan_pesanan" });
  });

  it("menghitung rentang cepat melewati batas bulan", () => {
    expect(rentangCepat("tujuh_hari", "2026-12-29")).toEqual({ dari: "2026-12-29", sampai: "2027-01-04" });
    expect(rentangCepat("bulan_lalu", "2026-12-06")).toEqual({ dari: "2026-11-01", sampai: "2026-11-30" });
  });

  it("memakai hari WIB saat UTC masih di tanggal sebelumnya", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-31T17:00:00Z"));
    expect(rentangCepat("hari_ini", tanggalAcuanPesanan())).toEqual({ dari: "2027-01-01", sampai: "2027-01-01" });
  });

  it("mengubah waktu ke WIB, termasuk yang dikirim sebagai UTC", () => {
    expect(waktuWib("2026-12-05T15:10:00+07:00")).toEqual({ tanggal: "2026-12-05", jam: "15:10" });
    expect(waktuWib("2026-12-05T20:00:00Z")).toEqual({ tanggal: "2026-12-06", jam: "03:00" });
  });

  it("menyusun alamat ekspor", () => {
    expect(urlEkspor({ dari: "2026-12-01", isi: ["pesanan", "masak"] }))
      .toBe("/api/web/ekspor.xlsx?dari=2026-12-01&isi=pesanan%2Cmasak");
  });

  it("mengambil Excel dengan nama berkas dari header", async () => {
    const fetch = vi.fn().mockResolvedValue(new Response("isi xlsx", {
      headers: {
        "Content-Type": TipeMediaEkspor,
        "Content-Disposition": 'attachment; filename="catheten-2026-12-05.xlsx"',
      },
    }));
    vi.stubGlobal("fetch", fetch);
    const hasil = await unduhEkspor({ dari: "2026-12-05", isi: ["masak"] });
    expect(hasil.nama).toBe("catheten-2026-12-05.xlsx");
    expect(hasil.berkas.type).toBe(TipeMediaEkspor);
    expect(fetch).toHaveBeenCalledWith("/api/web/ekspor.xlsx?dari=2026-12-05&isi=masak", expect.objectContaining({
      method: "GET", credentials: "same-origin", headers: { Accept: TipeMediaEkspor },
    }));
  });

  it("menampilkan galat ekspor dan menolak respons sukses yang bukan Excel", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(Response.json({ pesan: "Pilih isi unduhan." }, { status: 400 }))
      .mockResolvedValueOnce(Response.json({ pesan: "Balasan JSON." })));
    await expect(unduhEkspor({ isi: ["masak"] })).rejects.toMatchObject({ status: 400, message: "Pilih isi unduhan." });
    await expect(unduhEkspor({ isi: ["masak"] })).rejects.toThrow("Berkas Excel tidak bisa dibaca.");
  });

  it("mengirim pembayaran dan koreksi ke endpoint masing-masing", async () => {
    const ringkas = contoh.baris[1];
    const fetch = vi.fn().mockImplementation(() => Response.json(ringkas));
    vi.stubGlobal("fetch", fetch);
    const bayar = { jumlah: 50_000, cara: "transfer", tanggal: "2026-12-05", catatan: null } as const;
    const ubah = { jamKirim: "14:30", alasan: "  Pelanggan minta mundur  " };
    await expect(catatPembayaran(ringkas.id, bayar)).resolves.toEqual(ringkas);
    await expect(ubahPesanan(ringkas.id, ubah)).resolves.toEqual(ringkas);
    expect(fetch).toHaveBeenNthCalledWith(1, `/api/web/pesanan/${ringkas.id}/pembayaran`, expect.objectContaining({
      method: "POST", body: JSON.stringify(bayar),
    }));
    expect(fetch).toHaveBeenNthCalledWith(2, `/api/web/pesanan/${ringkas.id}`, expect.objectContaining({
      method: "PATCH", body: JSON.stringify({ ...ubah, alasan: "Pelanggan minta mundur" }),
    }));
  });

  it("menolak nominal nol dan alasan kosong sebelum mengirim", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(catatPembayaran(detail.id, { jumlah: 0, tanggal: "2026-12-05" })).rejects.toThrow("Periksa nominal");
    await expect(ubahPesanan(detail.id, { namaPelanggan: "Pelanggan", alasan: "  " })).rejects.toThrow("Alasan perubahan wajib");
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("data penjualan", () => {
  it("hanya memberi data contoh untuk bulan berjalan", async () => {
    const data = PenjualanSchema.parse(await muatPenjualan(bulanBerjalan().bulan));
    expect(belumDibayarLainnya(data)).toBe(0);
    expect(await muatPenjualan("2026-11")).toBeNull();
  });

  it("menggeser bulan melewati tahun", () => {
    expect(geserBulan("2027-01", -1)).toBe("2026-12");
    expect(geserBulan("2026-12", 1)).toBe("2027-01");
  });
});
