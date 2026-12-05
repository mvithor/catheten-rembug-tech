import { TEKS_FORMAT_PESAN } from "@/lib/wa/teks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PesanWa } from "@/lib/wa/payload";
import { penanganWhatsApp } from "./penangan-whatsapp";
import { pilahPesan } from "./pemilah";
import { terimaWebhookMeta } from "./webhook-meta";

const { cariAkun, simpan, kirimTeks } = vi.hoisted(() => ({ cariAkun: vi.fn(), simpan: vi.fn(), kirimTeks: vi.fn() }));
vi.mock("@/lib/db", () => ({ cariAkunDenganNomor: cariAkun }));
vi.mock("@/lib/layanan/pesan-masuk", () => ({ simpanPesanWhatsApp: simpan }));
vi.mock("@/lib/wa/tanda-tangan", () => ({ verifikasiTandaTanganMeta: () => true, samaWaktuKonstan: () => true }));
vi.mock("@/lib/wa/meta", () => ({
  buatKlienMeta: () => ({ tandaiDibaca: async () => ({ ok: true }) }),
  konfigurasiMetaDariLingkungan: () => ({ token: "t", phoneNumberId: "pn-kita" }),
  rujukanMediaMeta: (id: string) => `meta-media:${id}`,
}));
vi.mock("@/lib/wa", async (asli) => ({ ...await asli<typeof import("@/lib/wa")>(), buatKlienWa: () => ({ kirimTeks }) }));

const body = (phoneNumberId: string, type = "text") => JSON.stringify({
  entry: [{ changes: [{ value: {
    metadata: { phone_number_id: phoneNumberId },
    messages: [{ from: "628000000001", id: `wamid.${type}.${phoneNumberId}`, timestamp: "1796439600", type, text: { body: "ya" },
      [type === "text" ? "ty" : type]: { id: "berkas-contoh", caption: "Isi yang tidak disimpan" } }],
  } }] }],
});

describe("webhook Meta", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("META_WA_PHONE_NUMBER_ID", "pn-kita");
    cariAkun.mockResolvedValue({ getDataValue: () => "akun-a" });
    simpan.mockResolvedValue(true);
  });
  afterEach(() => vi.unstubAllEnvs());

  it("menyimpan pesan untuk nomor bisnis kita", async () => {
    expect(await terimaWebhookMeta(body("pn-kita"), new Headers())).toBe(200);
    expect(simpan).toHaveBeenCalledOnce();
  });

  it("mengabaikan pesan nomor bisnis lain tanpa mencari akun atau menyimpan", async () => {
    expect(await terimaWebhookMeta(body("pn-lain"), new Headers())).toBe(200);
    expect(cariAkun).not.toHaveBeenCalled();
    expect(simpan).not.toHaveBeenCalled();
  });

  it("mengabaikan semua pesan bila nomor bisnis belum diatur", async () => {
    vi.stubEnv("META_WA_PHONE_NUMBER_ID", "");
    expect(await terimaWebhookMeta(body("pn-kita"), new Headers())).toBe(200);
    expect(cariAkun).not.toHaveBeenCalled();
  });

  it("U11 hanya membalas pengirim terdaftar untuk setiap jenis pesan yang tidak didukung", async () => {
    kirimTeks.mockResolvedValue({ ok: true });
    const jenis = ["sticker", "location", "document", "video", "contacts", "unknown", "interactive"];
    for (const tipe of jenis) {
      expect(await terimaWebhookMeta(body("pn-kita", tipe), new Headers())).toBe(200);
      const [accountId, eventId, pesan, diterimaPada] = simpan.mock.calls.at(-1)! as [string, string, PesanWa, Date];
      expect(pesan).toMatchObject({ isi: null, mediaId: null, mediaUrl: null });
      const rute = pilahPesan(pesan, null, diterimaPada);
      expect(rute.jenis).toBe("jenis_tidak_didukung");
      if (rute.jenis !== "jenis_tidak_didukung") throw new Error("Pesan tidak masuk penyapu format.");
      await penanganWhatsApp.jenis_tidak_didukung!({ accountId, nomorWa: pesan.from, drafAktif: null,
        pesan: [{ ...pesan, id: eventId, eventId, waMessageId: pesan.wamid, diterimaPada, percobaan: 1 }],
      }, rute);
    }
    expect(kirimTeks.mock.calls).toEqual(jenis.map((tipe) => ["628000000001", TEKS_FORMAT_PESAN,
      `format-pesan:wamid.${tipe}.pn-kita`]));
    cariAkun.mockResolvedValue(null);
    await terimaWebhookMeta(body("pn-kita", "sticker"), new Headers());
    expect(simpan).toHaveBeenCalledTimes(jenis.length);
    expect(kirimTeks).toHaveBeenCalledTimes(jenis.length);
  });
});
