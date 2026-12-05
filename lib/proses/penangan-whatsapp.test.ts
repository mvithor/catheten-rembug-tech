import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { TEKS_BATAS_PEMAKAIAN } from "@/lib/wa/teks";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, buatDraf, kirimTeks, ambilHariIni, buatTautanMasuk } = vi.hoisted(() => ({
  kueri: {
    panggilanAi: { count: vi.fn() },
    pesanMasuk: { update: vi.fn() },
  },
  buatDraf: vi.fn(), kirimTeks: vi.fn(), ambilHariIni: vi.fn(), buatTautanMasuk: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri }));
vi.mock("./buat-draf", () => ({ buatDrafDariWhatsApp: buatDraf }));
vi.mock("./setujui", () => ({ putuskanDraf: vi.fn() }));
vi.mock("@/lib/layanan/hari-ini", () => ({ ambilHariIni }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienKirimdev: () => ({ kirimTeks }),
  konfigurasiDariLingkungan: () => ({}),
}));

const kelompok = (draftId?: string): KelompokPesan => ({
  accountId: "akun-a",
  nomorWa: "628000000000",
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
