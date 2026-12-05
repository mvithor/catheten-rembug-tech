// Balasan WhatsApp setelah Setujui kartu selesai, termasuk ketukan kedua pada kartu lama.
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, kirimTeks, buatTautanMasuk, putuskanDraf, ringkasSatu, ambilHariIni } = vi.hoisted(() => ({
  kueri: { draf: { findOne: vi.fn() }, pesanan: { findOne: vi.fn() } },
  kirimTeks: vi.fn(), buatTautanMasuk: vi.fn(), putuskanDraf: vi.fn(), ringkasSatu: vi.fn(), ambilHariIni: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri, getDb: () => ({}) }));
vi.mock("./buat-draf", () => ({ buatDrafDariWhatsApp: vi.fn(), kirimUlangKartu: vi.fn() }));
vi.mock("./setujui", () => ({ putuskanDraf }));
vi.mock("@/lib/layanan/hari-ini", () => ({ ambilHariIni }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));
vi.mock("@/lib/layanan/pembayaran", () => ({ ringkasSatu }));
vi.mock("@/lib/wa", async (asli) => ({ ...await asli<typeof import("@/lib/wa")>(), buatKlienWa: () => ({ kirimTeks }) }));

const draftId = "40000000-0000-4000-8000-000000000001";
const model = <T extends object>(data: T) => ({ get: () => data, getDataValue: (kolom: keyof T) => data[kolom] });
const tombol = (id: string): KelompokPesan => ({
  accountId: "akun-a", nomorWa: "628000000000", drafAktif: null,
  pesan: [{ id, eventId: `e-${id}`, waMessageId: `w-${id}`, tipe: "tombol", isi: `setujui:${draftId}`,
    mediaUrl: null, diterimaPada: new Date(), percobaan: 1 }],
});

beforeEach(() => {
  vi.resetAllMocks();
  kirimTeks.mockResolvedValue({ ok: true });
  buatTautanMasuk.mockResolvedValue("https://contoh.example/masuk?t=x");
  kueri.pesanan.findOne.mockResolvedValue(model({ id: "pesanan-1", tanggalKirim: "2026-12-06", namaTampil: "Bu Rina" }));
  kueri.draf.findOne.mockResolvedValue(model({
    jenis: "selesai", status: "disetujui", orderId: "pesanan-1", disetujuiPada: new Date("2026-12-06T11:05:00Z"),
    ditolakPada: null, updatedAt: new Date("2026-12-06T11:05:00Z"),
  }));
  ringkasSatu.mockResolvedValue({ namaTampil: "Bu Rina", sisa: 200000 });
});

describe("balasan Setujui kartu selesai", () => {
  it("menyebut selesai dan sisa tagihan dari layanan, bukan rekap jadwal", async () => {
    putuskanDraf.mockResolvedValue({ status: "disetujui", orderId: "pesanan-1", balas: true });
    await penanganWhatsApp.aksi_draf!(tombol("p1"), { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", [
      "*SELESAI · Pesanan Bu Rina*", "Sisa tagihan *Rp200.000*. Pembayaran tetap bisa dicatat.", "",
      "Lihat pesanan: https://contoh.example/masuk?t=x",
    ].join("\n"), "setujui:p1");
    expect(ringkasSatu).toHaveBeenCalledWith("akun-a", "pesanan-1", expect.anything());
    expect(ambilHariIni).not.toHaveBeenCalled();
  });

  it("ketukan kedua pada kartu yang sudah disetujui dijawab sudah ditandai", async () => {
    putuskanDraf.mockResolvedValue({ status: "disetujui", orderId: "pesanan-1", balas: false });
    await penanganWhatsApp.aksi_draf!(tombol("p2"), { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000",
      "*SUDAH SELESAI · Pesanan Bu Rina*\nDitandai selesai pukul 18.05.\n\nLihat pesanan: https://contoh.example/masuk?t=x", "setujui:p2");
  });
});
