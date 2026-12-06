import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buatTokenSesi, NAMA_COOKIE_SESI } from "@/lib/layanan/sesi";
import { ekstraksi, item, kirim, MENU } from "@/lib/periksa/contoh";
import { POST } from "./route";

const { kueri, kueriAkun, ekstrak, transaksi, klienWa } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    menu: { findAll: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn() },
    draf: { create: vi.fn(), findOne: vi.fn(), findAll: vi.fn() },
    pesanMasuk: { create: vi.fn(), update: vi.fn() },
    panggilanAi: { create: vi.fn(), count: vi.fn() },
  },
  kueriAkun: vi.fn(), ekstrak: vi.fn(), transaksi: vi.fn(), klienWa: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({ ...await asli<typeof import("@/lib/wa")>(), buatKlienWa: klienWa }));

const akun = "akun-sesi";
const draftId = "b7d3036d-5a0a-4642-b50c-8c3bfa4e894b";
const teks = "Untuk Rani, 25 Snack Box besok.";
const data = ekstraksi({
  pelanggan: { nama: "Rani", bukti: "Rani" },
  item: [item({ menu: "kotak snack", jumlah: 25, bukti: "25 Snack Box" })],
  kirim: kirim({ frasa_tanggal: "besok", bukti: "besok" }),
});
const catatan = { model: "uji", latensiMs: 1, tokenMasuk: 5, tokenKeluar: 10, percobaan: 1 };
const transaction = { LOCK: { NO_KEY_UPDATE: "NO KEY UPDATE" } };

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
  kueri.pelanggan.findAll.mockResolvedValue([]);
  transaksi.mockImplementation((kerjakan) => kerjakan(transaction));
  kueri.pesanMasuk.create.mockImplementation(async (baris) => ({
    get: () => ({ ...baris, id: "pesan-1" }),
  }));
  kueri.menu.findAll.mockResolvedValue(MENU.map((menu) => ({ get: () => menu })));
  kueri.pesanan.findAll.mockResolvedValue([]);
  kueri.draf.findAll.mockResolvedValue([]);
  kueri.draf.create.mockResolvedValue({ getDataValue: () => draftId });
  kueri.panggilanAi.count.mockResolvedValue(0);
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

  it.each([[2000, 200], [2001, 400]])("teks %i karakter: status %i", async (panjang, status) => {
    const respons = await POST(permintaan(JSON.stringify({ teks: "a".repeat(panjang) })));
    expect(respons.status).toBe(status);
    if (status === 400) {
      expect(await respons.json()).toEqual({ galat: "isian_salah", pesan: "Teks terlalu panjang. Maksimal 2000 karakter." });
      expect(kueriAkun).not.toHaveBeenCalled();
    }
  });

  it.each([[59, 200], [60, 429]])("%i panggilan AI sejam terakhir: status %i", async (banyak, status) => {
    kueri.panggilanAi.count.mockResolvedValue(banyak);
    const respons = await POST(permintaan(JSON.stringify({ teks })));
    expect(respons.status).toBe(status);
    expect(kueri.panggilanAi.count).toHaveBeenCalledOnce();
    if (status === 429) {
      expect(await respons.json()).toEqual({
        galat: "batas_pemakaian", pesan: "Batas pemakaian per jam tercapai. Coba lagi nanti.",
      });
      expect(ekstrak).not.toHaveBeenCalled();
      expect(kueri.pesanMasuk.create).not.toHaveBeenCalled();
    } else {
      expect(ekstrak).toHaveBeenCalledOnce();
    }
  });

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

  it.each(["ubah", "batal"] as const)("B11 %s tanpa pesanan sasaran tidak membuat draf", async (intent) => {
    const isi = "Batalkan pesanan Pak Zulkifli";
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null,
      data: ekstraksi({ intent, pelanggan: { nama: "Pak Zulkifli", bukti: "Pak Zulkifli" } }) });
    const respons = await POST(permintaan(JSON.stringify({ teks: isi })));
    expect(respons.status).toBe(400);
    expect(await respons.json()).toEqual({ galat: "pesanan_tidak_ada", pesan: "Tidak ada pesanan aktif atas nama Pak Zulkifli." });
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith({ status: "selesai" }, { where: { id: "pesan-1" } });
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

describe("POST /api/web/tambah multipart", () => {
  const asal = "http://localhost";

  function kirimBerkas(berkas: Blob | null, opsi: { masuk?: boolean; origin?: string | null; headers?: Record<string, string> } = {}) {
    const isian = new FormData();
    if (berkas) isian.set("berkas", berkas, "berkas");
    const headers = new Headers(opsi.headers);
    if (opsi.masuk !== false) headers.set("cookie", `${NAMA_COOKIE_SESI}=${buatTokenSesi(akun)}`);
    const origin = opsi.origin === undefined ? asal : opsi.origin;
    if (origin) headers.set("origin", origin);
    return new NextRequest("http://localhost/api/web/tambah", { method: "POST", body: isian, headers });
  }
  const wav = new Blob([new Uint8Array([82, 73, 70, 70, 1, 2, 3])], { type: "audio/wav" });

  it("membuat draf dari rekaman WAV dan meneruskan berkas ke ekstraksi", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data: { ...data, transkrip: "pesan dua puluh lima snack box" }, galat: null });
    const respons = await POST(kirimBerkas(wav));
    expect(respons.status).toBe(200);
    expect(await respons.json()).toEqual({ draftId });
    expect(kueri.pesanMasuk.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      sumber: "web", tipe: "suara", isi: null, mediaUrl: null, status: "diproses",
    }));
    expect(ekstrak).toHaveBeenCalledExactlyOnceWith(
      { teks: "", berkas: [{ data: new Uint8Array([82, 73, 70, 70, 1, 2, 3]), mimeType: "audio/wav" }] },
      expect.objectContaining({ menu: MENU }),
    );
    expect(kueri.pesanMasuk.update).toHaveBeenCalledWith({ transkrip: "pesan dua puluh lima snack box" },
      { where: { id: "pesan-1" }, transaction });
    expect(klienWa).not.toHaveBeenCalled();
  });

  it("membuat draf dari foto JPEG bertipe foto", async () => {
    const foto = new Blob([new Uint8Array([255, 216, 255])], { type: "image/jpeg" });
    const respons = await POST(kirimBerkas(foto));
    expect(respons.status).toBe(200);
    expect(await respons.json()).toEqual({ draftId });
    expect(kueri.pesanMasuk.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sumber: "web", tipe: "foto", isi: null }));
    expect(ekstrak).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ berkas: [expect.objectContaining({ mimeType: "image/jpeg" })] }), expect.anything(),
    );
  });

  it("menerima origin dari X-Forwarded-Host di belakang nginx", async () => {
    const respons = await POST(kirimBerkas(wav, {
      origin: "https://catheten.contoh", headers: { "x-forwarded-host": "catheten.contoh", "x-forwarded-proto": "https" },
    }));
    expect(respons.status).toBe(200);
  });

  it.each([
    { kasus: "jenis lain", berkas: new Blob(["teks"], { type: "text/plain" }), status: 415, galat: "jenis_berkas_tidak_didukung" },
    { kasus: "audio ogg", berkas: new Blob(["x"], { type: "audio/ogg" }), status: 415, galat: "jenis_berkas_tidak_didukung" },
    { kasus: "berkas > 5 MB", berkas: new Blob([new Uint8Array(5 * 1024 * 1024 + 1)], { type: "image/png" }), status: 413, galat: "berkas_terlalu_besar" },
    { kasus: "tanpa field berkas", berkas: null, status: 400, galat: "isian_salah" },
    { kasus: "berkas kosong", berkas: new Blob([], { type: "audio/wav" }), status: 400, galat: "isian_salah" },
  ])("menolak $kasus dengan $status sebelum menyimpan pesan", async ({ berkas, status, galat }) => {
    const respons = await POST(kirimBerkas(berkas));
    expect(respons.status).toBe(status);
    expect(await respons.json()).toMatchObject({ galat, pesan: expect.any(String) });
    expect(kueriAkun).not.toHaveBeenCalled();
    expect(ekstrak).not.toHaveBeenCalled();
  });

  it("menolak Content-Length besar sebelum membaca isian", async () => {
    const minta = kirimBerkas(wav, { headers: { "content-length": String(6 * 1024 * 1024) } });
    const formData = vi.spyOn(minta, "formData");
    const respons = await POST(minta);
    expect(respons.status).toBe(413);
    expect(formData).not.toHaveBeenCalled();
  });

  it.each([{ origin: "https://situs-lain.contoh" }, { origin: null }])("menolak origin $origin dengan 403", async ({ origin }) => {
    const respons = await POST(kirimBerkas(wav, { origin }));
    expect(respons.status).toBe(403);
    expect(await respons.json()).toMatchObject({ galat: "asal_ditolak" });
    expect(kueriAkun).not.toHaveBeenCalled();
  });

  it("menolak multipart tanpa sesi dengan 401", async () => {
    const respons = await POST(kirimBerkas(wav, { masuk: false }));
    expect(respons.status).toBe(401);
    expect(kueriAkun).not.toHaveBeenCalled();
  });
});
