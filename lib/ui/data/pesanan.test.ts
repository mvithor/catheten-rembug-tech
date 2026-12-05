import { afterEach, describe, expect, it, vi } from "vitest";
import { TipeMediaEkspor } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import detail from "@/mock/pesanan-detail.json";
import {
  batalkanPesanan,
  catatPembayaran,
  muatDaftarPesanan,
  muatDetailPesanan,
  rentangCepat,
  tanggalAcuanPesanan,
  tambahPesanan,
  tambahPesananBerkas,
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
  it("membatalkan dengan alasan atau badan kosong, dan menolak alasan terlalu panjang tanpa POST", async () => {
    const pesanan = { ...contoh.baris[1], status: "batal" };
    const fetch = vi.fn().mockImplementation(async () =>
      Response.json({ pesanan, perluDikembalikan: pesanan.dibayar, sudahBatal: false }));
    vi.stubGlobal("fetch", fetch);
    const hasil = await batalkanPesanan(pesanan.id, "Acara diundur");
    expect(hasil.perluDikembalikan).toBe(pesanan.dibayar);
    expect(fetch).toHaveBeenLastCalledWith(`/api/web/pesanan/${pesanan.id}/batal`, expect.objectContaining({
      method: "POST", body: JSON.stringify({ alasan: "Acara diundur" }),
    }));
    await batalkanPesanan(pesanan.id, "   ");
    expect(fetch).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({ body: "{}" }));
    await expect(batalkanPesanan(pesanan.id, "x".repeat(201))).rejects.toThrow("200 karakter");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("meneruskan pesan galat server saat batal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(
      { galat: "pesanan_selesai", pesan: "Pesanan yang sudah selesai tidak bisa dibatalkan." }, { status: 409 },
    )));
    await expect(batalkanPesanan(contoh.baris[1].id, "")).rejects.toThrow("sudah selesai");
  });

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

  it("mempertahankan ID menu dari detail, termasuk ID kosong", async () => {
    const menuItemId = crypto.randomUUID();
    const item = [
      { ...detail.item[0], menuItemId },
      { ...detail.item[0], menuItemId: null },
    ];
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({ ...detail, item })));
    const hasil = await muatDetailPesanan(detail.id);
    expect(hasil?.item).toEqual(item);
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

  it("mengirim berkas sebagai FormData field berkas tanpa Content-Type buatan sendiri", async () => {
    const draftId = crypto.randomUUID();
    const fetch = vi.fn().mockResolvedValue(Response.json({ draftId }));
    vi.stubGlobal("fetch", fetch);
    const signal = new AbortController().signal;
    const wav = new Blob(["RIFF"], { type: "audio/wav" });
    await expect(tambahPesananBerkas(wav, signal)).resolves.toEqual({ draftId });
    const [jalur, opsi] = fetch.mock.calls[0];
    expect(jalur).toBe("/api/web/tambah");
    expect(opsi).toMatchObject({ method: "POST", signal, headers: { Accept: "application/json" } });
    expect(opsi.body).toBeInstanceOf(FormData);
    const isi = (opsi.body as FormData).get("berkas");
    expect(isi).toBeInstanceOf(File);
    expect((isi as File).name).toBe("rekaman.wav");
    expect((isi as File).type).toBe("audio/wav");
  });

  it("memeriksa batas 5 MB dan jenis di klien tanpa mengirim", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const besar = new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/jpeg" });
    await expect(tambahPesananBerkas(besar)).rejects.toThrow("Berkas terlalu besar. Maksimum 5 MB.");
    await expect(tambahPesananBerkas(new Blob(["x"], { type: "image/gif" }))).rejects.toThrow("Jenis berkas belum didukung.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("memetakan 413 dan 415 dari server ke pesan Indonesia", async () => {
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("<html>413 Request Entity Too Large</html>", { status: 413 }))
      .mockResolvedValueOnce(Response.json({ galat: "jenis_berkas_tidak_didukung", pesan: "Unsupported" }, { status: 415 }))
      .mockResolvedValueOnce(Response.json({ galat: "gagal_baca", pesan: "Foto belum bisa dibaca." }, { status: 500 })));
    const foto = new Blob(["x"], { type: "image/jpeg" });
    await expect(tambahPesananBerkas(foto)).rejects.toMatchObject({
      status: 413, galat: "berkas_terlalu_besar", message: "Berkas terlalu besar. Maksimum 5 MB.",
    });
    await expect(tambahPesananBerkas(foto)).rejects.toMatchObject({
      status: 415, galat: "jenis_berkas_tidak_didukung", message: "Jenis berkas belum didukung.",
    });
    await expect(tambahPesananBerkas(foto)).rejects.toMatchObject({ status: 500, galat: "gagal_baca" });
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
    const ubah = { jamKirim: "14:30", item: [{ menuItemId: crypto.randomUUID(), jumlah: 20 }], alasan: "  Pelanggan minta mundur  " };
    await expect(catatPembayaran(ringkas.id, bayar)).resolves.toEqual(ringkas);
    await expect(ubahPesanan(ringkas.id, ubah)).resolves.toEqual(ringkas);
    expect(fetch).toHaveBeenNthCalledWith(1, `/api/web/pesanan/${ringkas.id}/pembayaran`, expect.objectContaining({
      method: "POST", body: JSON.stringify(bayar),
    }));
    expect(fetch).toHaveBeenNthCalledWith(2, `/api/web/pesanan/${ringkas.id}`, expect.objectContaining({ method: "PATCH" }));
    expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({ ...ubah, alasan: "Pelanggan minta mundur" });
  });

  it("menolak nominal nol dan alasan kosong sebelum mengirim", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await expect(catatPembayaran(detail.id, { jumlah: 0, tanggal: "2026-12-05" })).rejects.toThrow("Periksa nominal");
    await expect(ubahPesanan(detail.id, { namaPelanggan: "Pelanggan", alasan: "  " })).rejects.toThrow("Alasan perubahan wajib");
    expect(fetch).not.toHaveBeenCalled();
  });
});
