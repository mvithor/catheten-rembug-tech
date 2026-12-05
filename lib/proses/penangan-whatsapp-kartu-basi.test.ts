import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { TEKS_KARTU_DIPERBARUI } from "@/lib/wa/teks";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, kirimTeks, kirimUlangKartu, putuskanDraf } = vi.hoisted(() => ({
  kueri: { draf: { findOne: vi.fn() } },
  kirimTeks: vi.fn(), kirimUlangKartu: vi.fn(), putuskanDraf: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri }));
vi.mock("./buat-draf", () => ({ buatDrafDariWhatsApp: vi.fn(), kirimUlangKartu }));
vi.mock("./setujui", () => ({ putuskanDraf }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk: vi.fn() }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimTeks }),
}));

const DRAF = "20000000-0000-4000-8000-000000000000";
const tombol = (mediaUrl: string | null): KelompokPesan => ({
  accountId: "akun-a",
  nomorWa: "628000000000",
  drafAktif: null,
  pesan: [{
    id: "p1", eventId: "e1", waMessageId: "w1", tipe: "tombol", isi: `setujui:${DRAF}`,
    mediaUrl, diterimaPada: new Date(), percobaan: 1,
  }],
});
beforeEach(() => {
  vi.resetAllMocks();
  kirimTeks.mockResolvedValue({ ok: true });
  putuskanDraf.mockResolvedValue({ status: "ditolak", balas: true });
});

describe("tombol pada kartu yang sudah diperbarui", () => {
  it("kartu 25 box yang basi: tidak memutuskan, mengirim ulang kartu terbaru", async () => {
    putuskanDraf.mockResolvedValue({ status: "kartu_basi" });
    await penanganWhatsApp.aksi_draf!(tombol("konteks-wa:wamid.kartu-25"), { jenis: "aksi_draf", aksi: "setujui", draftId: DRAF });
    expect(putuskanDraf).toHaveBeenCalledOnce();
    expect(putuskanDraf).toHaveBeenCalledWith(expect.objectContaining({ konteksKartu: "wamid.kartu-25" }));
    expect(kueri.draf.findOne).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", TEKS_KARTU_DIPERBARUI, "setujui:p1");
    expect(kirimUlangKartu).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nomorWa: "628000000000" }), DRAF);
  });

  it("tombol pada kartu terbaru memutuskan seperti biasa", async () => {
    await penanganWhatsApp.aksi_draf!(tombol("konteks-wa:wamid.kartu-50"), { jenis: "aksi_draf", aksi: "tolak", draftId: DRAF });
    expect(putuskanDraf).toHaveBeenCalledOnce();
    expect(kirimUlangKartu).not.toHaveBeenCalled();
  });

  it("tanpa konteks di payload: perilaku lama, tanpa membaca kartu", async () => {
    await penanganWhatsApp.aksi_draf!(tombol(null), { jenis: "aksi_draf", aksi: "setujui", draftId: DRAF });
    // Kartu hanya dibaca setelah putusan (untuk nama pada balasan), tidak sebelumnya.
    expect(putuskanDraf).toHaveBeenCalledOnce();
    expect(putuskanDraf.mock.invocationCallOrder[0]).toBeLessThan(kueri.draf.findOne.mock.invocationCallOrder[0]);
  });

  it("draf sudah diputus: diteruskan ke putusan agar dibalas teks kartu lama", async () => {
    kueri.draf.findOne.mockResolvedValue(null);
    await penanganWhatsApp.aksi_draf!(tombol("konteks-wa:wamid.kartu-25"), { jenis: "aksi_draf", aksi: "setujui", draftId: DRAF });
    expect(putuskanDraf).toHaveBeenCalledOnce();
    expect(kirimUlangKartu).not.toHaveBeenCalled();
  });
});
