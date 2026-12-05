import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { TEKS_BATAS_PEMAKAIAN } from "@/lib/wa/teks";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, buatDraf, kirimTeks, ambilHariIni, buatTautanMasuk, putuskanDraf } = vi.hoisted(() => ({
  kueri: {
    panggilanAi: { count: vi.fn() },
    pesanMasuk: { update: vi.fn() },
    draf: { findOne: vi.fn() },
    pesanan: { findOne: vi.fn() },
  },
  buatDraf: vi.fn(), kirimTeks: vi.fn(), ambilHariIni: vi.fn(), buatTautanMasuk: vi.fn(), putuskanDraf: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri }));
vi.mock("./buat-draf", () => ({ buatDrafDariWhatsApp: buatDraf }));
vi.mock("./setujui", () => ({ putuskanDraf }));
vi.mock("@/lib/layanan/hari-ini", () => ({ ambilHariIni }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimTeks }),
}));

const kelompok = (draftId?: string, nomorWa = "628000000000"): KelompokPesan => ({
  accountId: "akun-a",
  nomorWa,
  drafAktif: null,
  pesan: ["p1", "p2"].map((id) => ({
    id, eventId: `e-${id}`, waMessageId: `w-${id}`, tipe: "teks", isi: "pesan",
    mediaUrl: null, diterimaPada: new Date(), percobaan: 1, ...(draftId ? { draftId } : {}),
  })),
});

beforeEach(() => {
  vi.resetAllMocks();
  kirimTeks.mockResolvedValue({ ok: true });
  kueri.pesanMasuk.update.mockResolvedValue([2]);
});

describe("batas pemakaian AI di WhatsApp", () => {
  it("59 panggilan: draf dibuat seperti biasa", async () => {
    kueri.panggilanAi.count.mockResolvedValue(59);
    await penanganWhatsApp.draf_baru!(kelompok(), { jenis: "draf_baru" });
    expect(buatDraf).toHaveBeenCalledOnce();
    expect(kueri.pesanMasuk.update).not.toHaveBeenCalled();
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it.each(["draf_baru", "jawaban_draf"] as const)(
    "60 panggilan pada %s: tanpa AI, pesan gagal tanpa ulang, pemilik dibalas sekali",
    async (jenis) => {
      kueri.panggilanAi.count.mockResolvedValue(60);
      if (jenis === "draf_baru") await penanganWhatsApp.draf_baru!(kelompok(), { jenis });
      else await penanganWhatsApp.jawaban_draf!(kelompok(), { jenis, draftId: "d1" });
      expect(buatDraf).not.toHaveBeenCalled();
      expect(kueri.panggilanAi.count).toHaveBeenCalledOnce();
      expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith(
        { status: "gagal", percobaan: 3, galat: "Batas pemakaian AI tercapai." },
        { where: { id: ["p1", "p2"], status: "diproses" } },
      );
      expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", TEKS_BATAS_PEMAKAIAN, "batas-ai:p1");
    },
  );

  it("pesan yang sudah tertaut draf hanya mengirim ulang kartu, tanpa cek batas", async () => {
    await penanganWhatsApp.draf_baru!(kelompok("d1"), { jenis: "draf_baru" });
    expect(kueri.panggilanAi.count).not.toHaveBeenCalled();
    expect(buatDraf).toHaveBeenCalledOnce();
  });

  it("perintah HARI INI dan WEB tidak kena batas", async () => {
    kueri.panggilanAi.count.mockResolvedValue(100);
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-05", jadwal: [] });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk");
    await penanganWhatsApp.hari_ini!(kelompok(), { jenis: "hari_ini" });
    await penanganWhatsApp.tautan_masuk!(kelompok(), { jenis: "tautan_masuk" });
    expect(kueri.panggilanAi.count).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledTimes(2);
  });
});

describe("balasan ke nomor pengirim", () => {
  const nomorTim = "628000000002";
  const drafA = "20000000-0000-4000-8000-000000000000";

  it.each([
    ["hari_ini", () => penanganWhatsApp.hari_ini!(kelompok(undefined, nomorTim), { jenis: "hari_ini" })],
    ["tautan_masuk", () => penanganWhatsApp.tautan_masuk!(kelompok(undefined, nomorTim), { jenis: "tautan_masuk" })],
    ["batas", () => penanganWhatsApp.draf_baru!(kelompok(undefined, nomorTim), { jenis: "draf_baru" })],
  ])("%s dibalas ke nomor tim yang mengirim, bukan nomor utama", async (_jenis, jalankan) => {
    kueri.panggilanAi.count.mockResolvedValue(60);
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-05", jadwal: [] });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk");
    await jalankan();
    expect(kirimTeks).toHaveBeenCalledOnce();
    expect(kirimTeks.mock.calls[0][0]).toBe(nomorTim);
  });

  it.each([
    ["tolak", { status: "ditolak", balas: true }],
    ["setujui", { status: "belum_lengkap", pesan: "Tanggal kirim belum ada." }],
  ] as const)("tombol %s dari nomor lain di akun yang sama memutus draf akun dan membalas pengirim", async (aksi, hasil) => {
    putuskanDraf.mockResolvedValue(hasil);
    const tombol = { ...kelompok(undefined, nomorTim), pesan: [kelompok().pesan[0]] };
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi, draftId: drafA });
    expect(putuskanDraf).toHaveBeenCalledExactlyOnceWith({ accountId: "akun-a", draftId: drafA, aksi, pesanId: "p1", dariTeks: true });
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(nomorTim, expect.any(String), `${aksi}:p1`);
  });
});

describe("tautan balasan menuju halaman terkait", () => {
  const draftId = "20000000-0000-4000-8000-000000000000";
  const orderId = "30000000-0000-4000-8000-000000000000";
  const tombol = (aksi: string) => ({ ...kelompok(), pesan: [{ ...kelompok().pesan[0], tipe: "tombol" as const, isi: `${aksi}:${draftId}` }] });

  beforeEach(() => buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk?t=abc"));

  it("Tersimpan setelah Setujui menaut ke /pesanan/<id>", async () => {
    putuskanDraf.mockResolvedValue({ status: "disetujui", orderId, balas: true });
    kueri.pesanan.findOne.mockResolvedValue({ getDataValue: () => "2026-12-08" });
    kueri.draf.findOne.mockResolvedValue({ getDataValue: () => "ubah_pesanan" });
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-08", jadwal: [] });
    await penanganWhatsApp.aksi_draf!(tombol("setujui"), { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: `/pesanan/${orderId}` });
    expect(kirimTeks.mock.calls[0][1]).toContain("Lihat pesanan: https://contoh.invalid/masuk?t=abc");
  });

  it("Ubah pada draf yang perlu dicek menaut ke /cek/<id>", async () => {
    kueri.draf.findOne.mockResolvedValue({ get: () => ({ status: "menunggu", orderId: null }) });
    await penanganWhatsApp.aksi_draf!(tombol("ubah"), { jenis: "aksi_draf", aksi: "ubah", draftId });
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: `/cek/${draftId}` });
    expect(kirimTeks.mock.calls[0][1]).toBe("Buka tautan ini untuk membetulkan: https://contoh.invalid/masuk?t=abc");
  });
});
