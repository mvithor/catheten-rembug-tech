// Bacaan AI yang disiapkan lebih dulu (paralel) dan unduhan lampiran yang dipakai bersama.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "@/lib/periksa/contoh";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { buatDrafDariWhatsApp, siapkanBacaan, unduhLampiran } from "./buat-draf";

const { kueri, ekstrak, transaksi, transaction, kirimKartu, kirimTeks, unduhMedia } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    menu: { findAll: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn(), findOne: vi.fn() },
    pembayaran: { findAll: vi.fn() },
    draf: { create: vi.fn(), update: vi.fn(), findOne: vi.fn(), findAll: vi.fn() },
    pesanMasuk: { update: vi.fn(), findAll: vi.fn(), findOne: vi.fn() },
    panggilanAi: { create: vi.fn() },
  },
  ekstrak: vi.fn(), transaksi: vi.fn(), transaction: { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } },
  kirimKartu: vi.fn(), kirimTeks: vi.fn(), unduhMedia: vi.fn(),
}));
vi.mock("@/lib/layanan/tanya", () => ({ cariJawaban: vi.fn() }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk: vi.fn() }));
vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun: () => kueri }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(), buatKlienWa: () => ({ kirimKartu, kirimTeks, unduhMedia }),
}));

const model = <T extends object>(data: T) => ({ get: () => data, getDataValue: (kolom: keyof T) => data[kolom] });
const pesan = (id: string, lain: Partial<PesanDiklaim> = {}): PesanDiklaim => ({
  id, eventId: `e-${id}`, waMessageId: `w-${id}`, tipe: "teks", isi: `Bu ${id} pesan 25 Snack Box, kirim 8 Des.`,
  mediaUrl: null, diterimaPada: SEKARANG, percobaan: 1, ...lain,
});
const sub = (...daftar: PesanDiklaim[]): KelompokPesan => ({ accountId: "akun-a", nomorWa: "628000000000", drafAktif: null, pesan: daftar });
const hasilUntuk = (nama: string) => ({
  model: "model-uji", latensiMs: 12, tokenMasuk: 10, tokenKeluar: 20, percobaan: 1, berhasil: true, galat: null,
  data: ekstraksi({
    pelanggan: { nama, bukti: nama }, item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 Snack Box" })],
    kirim: kirim({ tanggal: "2026-12-08", bukti: "8 Des" }),
  }),
});

beforeEach(() => {
  vi.resetAllMocks();
  transaksi.mockImplementation((lakukan) => lakukan(transaction));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  for (const tabel of [kueri.pelanggan, kueri.pesanan, kueri.pembayaran, kueri.draf, kueri.pesanMasuk]) tabel.findAll.mockResolvedValue([]);
  kueri.draf.create.mockImplementation(async () => model({ id: `draf-${kueri.draf.create.mock.calls.length}`, updatedAt: SEKARANG }));
  kirimKartu.mockResolvedValue({ ok: true, wamid: "wamid.kartu" });
  kirimTeks.mockResolvedValue({ ok: true });
});

describe("bacaan AI yang disiapkan lebih dulu", () => {
  it("AI dipanggil sekali per sub-kelompok; tiap kartu memakai bacaan pesannya sendiri walau selesai tidak berurutan", async () => {
    const a = sub(pesan("Ani"));
    const b = sub(pesan("Budi"));
    // Bacaan pertama lebih lambat dari yang kedua.
    ekstrak.mockImplementation(async ({ teks }: { teks: string }) => {
      const nama = teks.includes("Ani") ? "Bu Ani" : "Bu Budi";
      await new Promise((lanjut) => setTimeout(lanjut, nama === "Bu Ani" ? 20 : 2));
      return hasilUntuk(nama);
    });
    await Promise.all([siapkanBacaan(a, undefined, SEKARANG), siapkanBacaan(b, undefined, SEKARANG)]);
    expect(ekstrak).toHaveBeenCalledTimes(2);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimKartu).not.toHaveBeenCalled();

    await buatDrafDariWhatsApp(a, SEKARANG);
    await buatDrafDariWhatsApp(b, SEKARANG);

    expect(ekstrak).toHaveBeenCalledTimes(2);
    expect(kueri.panggilanAi.create).toHaveBeenCalledTimes(2);
    expect(kueri.draf.create.mock.calls.map(([draf]) => draf.data.pelanggan.nama)).toEqual(["Bu Ani", "Bu Budi"]);
    expect(kirimKartu.mock.calls.map(([, teks, draf, kunci]) => [/Ani/.test(teks) ? "Ani" : "Budi", draf, kunci]))
      .toEqual([["Ani", "draf-1", "kartu:Ani"], ["Budi", "draf-2", "kartu:Budi"]]);
    // Pesan ditautkan ke draf sub-kelompoknya sendiri.
    expect(kueri.pesanMasuk.update.mock.calls.map(([nilai, { where }]) => [nilai.draftId, where.id[Object.getOwnPropertySymbols(where.id)[0]]]))
      .toEqual([["draf-1", ["Ani"]], ["draf-2", ["Budi"]]]);
  });

  it("bacaan dipakai sekali saja: pemrosesan ulang kelompok yang sama memanggil AI lagi", async () => {
    const a = sub(pesan("Ani"));
    ekstrak.mockResolvedValue(hasilUntuk("Bu Ani"));
    await siapkanBacaan(a, undefined, SEKARANG);
    await buatDrafDariWhatsApp(a, SEKARANG);
    expect(ekstrak).toHaveBeenCalledTimes(1);
    await buatDrafDariWhatsApp(a, SEKARANG);
    expect(ekstrak).toHaveBeenCalledTimes(2);
  });

  it("bacaan dari tanggal lain (melewati tengah malam) tidak dipakai", async () => {
    const a = sub(pesan("Ani"));
    ekstrak.mockResolvedValue(hasilUntuk("Bu Ani"));
    await siapkanBacaan(a, undefined, new Date("2026-12-05T16:59:58Z"));
    await buatDrafDariWhatsApp(a, new Date("2026-12-05T17:00:03Z"));
    expect(ekstrak).toHaveBeenCalledTimes(2);
    expect(ekstrak.mock.calls[1][1].sekarang).toEqual(new Date("2026-12-05T17:00:03Z"));
  });

  it("gagal menyiapkan tidak melempar; galatnya muncul saat sub-kelompok itu diproses", async () => {
    const suara = sub(pesan("Ani", { tipe: "suara", isi: null, mediaUrl: "meta-media:m1" }));
    unduhMedia.mockResolvedValue({ ok: false });
    await expect(siapkanBacaan(suara)).resolves.toBeUndefined();
    expect(ekstrak).not.toHaveBeenCalled();
    await expect(buatDrafDariWhatsApp(suara, SEKARANG)).rejects.toThrow("Lampiran tidak dapat diunduh.");
  });

  it("jalur tanpa AI tidak disiapkan: percobaan ulang tertaut, tombol, dan suara tunggal atas kartu aktif", async () => {
    await siapkanBacaan(sub(pesan("Ani", { draftId: "draf-lama" })));
    await siapkanBacaan(sub(pesan("Ani", { tipe: "tombol", isi: "setujui:draf-lama" })));
    await siapkanBacaan(sub(pesan("Ani", { tipe: "suara", isi: null })), "draf-aktif");
    expect(ekstrak).not.toHaveBeenCalled();
    expect(unduhMedia).not.toHaveBeenCalled();
  });
});

describe("unduhan lampiran", () => {
  it("permintaan bersamaan untuk pesan yang sama tetap satu unduhan; pesan berbeda diunduh bersamaan", async () => {
    const foto = pesan("f1", { tipe: "foto", isi: null, mediaUrl: "meta-media:f1" });
    const suara = pesan("s1", { tipe: "suara", isi: null, mediaUrl: "meta-media:s1" });
    let aktif = 0;
    let puncak = 0;
    unduhMedia.mockImplementation(async ({ wamid }: { wamid: string }) => {
      aktif += 1;
      puncak = Math.max(puncak, aktif);
      await new Promise((lanjut) => setTimeout(lanjut, 5));
      aktif -= 1;
      return { ok: true, data: new Uint8Array([wamid.length]), mimeType: wamid === "w-f1" ? "image/png" : "audio/ogg" };
    });
    const [satu, dua, tiga] = await Promise.all([unduhLampiran([foto]), unduhLampiran([foto, suara]), unduhLampiran([suara])]);
    expect(unduhMedia).toHaveBeenCalledTimes(2);
    expect(puncak).toBe(2);
    expect(dua[0]).toBe(satu[0]);
    expect(dua[1]).toBe(tiga[0]);
    expect(dua.map(({ mimeType }) => mimeType)).toEqual(["image/png", "audio/ogg"]);
  });

  it("unduhan yang gagal tidak disimpan: percobaan berikutnya mengunduh lagi", async () => {
    const foto = pesan("f2", { tipe: "foto", isi: null, mediaUrl: "meta-media:f2" });
    unduhMedia.mockResolvedValueOnce({ ok: false }).mockResolvedValueOnce({ ok: true, data: new Uint8Array([1]), mimeType: "image/jpeg" });
    await expect(unduhLampiran([foto])).rejects.toThrow("Lampiran tidak dapat diunduh.");
    expect(await unduhLampiran([foto])).toHaveLength(1);
    expect(unduhMedia).toHaveBeenCalledTimes(2);
  });
});
