import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";
import { ekstraksi, item, kirim, MENU } from "@/lib/periksa/contoh";
import { POST } from "./route";

const { kueri, kueriAkun, ekstrak, transaksi, klienWa } = vi.hoisted(() => ({
  kueri: {
    menu: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn() },
    draf: { create: vi.fn(), findOne: vi.fn() },
    pesanMasuk: { create: vi.fn(), update: vi.fn() },
    panggilanAi: { create: vi.fn() },
  },
  kueriAkun: vi.fn(), ekstrak: vi.fn(), transaksi: vi.fn(), klienWa: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({ ...await asli<typeof import("@/lib/wa")>(), buatKlienKirimdev: klienWa }));

const akun = "akun-sesi";
const draftId = "b7d3036d-5a0a-4642-b50c-8c3bfa4e894b";
const teks = "Untuk Rani, 25 Snack Box besok.";
const data = ekstraksi({
  pelanggan: { nama: "Rani", bukti: "Rani" },
  item: [item({ menu: "kotak snack", jumlah: 25, bukti: "25 Snack Box" })],
  kirim: kirim({ frasa_tanggal: "besok", bukti: "besok" }),
});
const catatan = { model: "uji", latensiMs: 1, tokenMasuk: 5, tokenKeluar: 10, percobaan: 1 };
const transaction = {};

function permintaan(body: string, masuk = true) {
  return new NextRequest("http://localhost/api/web/tambah", {
    method: "POST",
    body,
    headers: masuk ? { cookie: `${NAMA_COOKIE_SESI}=${buatTokenSesi(akun)}` } : {},
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("SESSION_SECRET", "rahasia-uji");
  kueriAkun.mockReturnValue(kueri);
  transaksi.mockImplementation((kerjakan) => kerjakan(transaction));
  kueri.pesanMasuk.create.mockImplementation(async (baris) => ({
    get: () => ({ ...baris, id: "pesan-1" }),
  }));
  kueri.menu.findAll.mockResolvedValue(MENU.map((menu) => ({ get: () => menu })));
  kueri.pesanan.findAll.mockResolvedValue([]);
  kueri.draf.create.mockResolvedValue({ getDataValue: () => draftId });
  ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data, galat: null });
});

describe("POST /api/web/tambah", () => {
  it("menolak permintaan tanpa sesi", async () => {
    const respons = await POST(permintaan(JSON.stringify({ teks }), false));
    expect(respons.status).toBe(401);
    expect(kueriAkun).not.toHaveBeenCalled();
  });

  it.each(["{", '{"teks":"  "}', '{"teks":9}', '{"teks":"Pesan","accountId":"akun-lain"}'])(
    "menolak isian %s sebelum menyimpan pesan",
    async (body) => {
      const respons = await POST(permintaan(body));
      expect(respons.status).toBe(400);
      expect(await respons.json()).toMatchObject({ galat: "isian_salah", pesan: expect.any(String) });
      expect(kueriAkun).not.toHaveBeenCalled();
    },
  );

  it("menyimpan bukti web dan membuat draf melalui ekstraksi dan pemeriksaan tanpa WhatsApp", async () => {
    const respons = await POST(permintaan(JSON.stringify({ teks })));
    expect(respons.status).toBe(200);
    expect(await respons.json()).toEqual({ draftId });
    expect(kueriAkun).toHaveBeenCalledExactlyOnceWith(akun);
    expect(kueri.pesanMasuk.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      sumber: "web", tipe: "teks", isi: teks, status: "diproses", waMessageId: null,
      eventId: expect.stringMatching(/^web:[\da-f-]{36}$/),
    }));
    expect(ekstrak).toHaveBeenCalledExactlyOnceWith({ teks }, expect.objectContaining({ menu: MENU }));
    expect(kueri.draf.findOne).not.toHaveBeenCalled();
    expect(kueri.draf.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      jenis: "pesanan_baru", status: "menunggu", kartuWaId: null,
      data: expect.objectContaining({ item: [expect.objectContaining({ menu: "Snack Box", jumlah: 25 })] }),
    }), { transaction });
    expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith({ draftId, status: "selesai" },
      expect.objectContaining({ where: expect.any(Object), transaction }));
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ draftId }), { transaction });
    expect(klienWa).not.toHaveBeenCalled();
  });

  it.each([
    { status: 400, galat: "bukan_pesanan", selesai: "selesai", hasil: { berhasil: true, data: ekstraksi({ intent: "bukan_pesanan" }), galat: null } },
    { status: 500, galat: "gagal_baca", selesai: "gagal", hasil: { berhasil: false, data: null, galat: "api_gagal" } },
  ])("mengembalikan $galat tanpa draf atau WhatsApp", async ({ status, galat, selesai, hasil }) => {
    ekstrak.mockResolvedValue({ ...catatan, ...hasil });
    const respons = await POST(permintaan(JSON.stringify({ teks })));
    expect(respons.status).toBe(status);
    expect(await respons.json()).toMatchObject({ galat, pesan: expect.any(String) });
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ draftId: null }));
    expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ status: selesai }),
      { where: { id: "pesan-1" } });
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(klienWa).not.toHaveBeenCalled();
  });
});
