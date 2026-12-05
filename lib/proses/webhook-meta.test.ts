import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { terimaWebhookMeta } from "./webhook-meta";

const { cariAkun, simpan } = vi.hoisted(() => ({ cariAkun: vi.fn(), simpan: vi.fn() }));
vi.mock("@/lib/db", () => ({ cariAkunDenganNomor: cariAkun }));
vi.mock("@/lib/layanan/pesan-masuk", () => ({ simpanPesanWhatsApp: simpan }));
vi.mock("@/lib/wa/tanda-tangan", () => ({ verifikasiTandaTanganMeta: () => true, samaWaktuKonstan: () => true }));
vi.mock("@/lib/wa/meta", () => ({
  buatKlienMeta: () => ({ tandaiDibaca: async () => ({ ok: true }) }),
  konfigurasiMetaDariLingkungan: () => ({ token: "t", phoneNumberId: "pn-kita" }),
  rujukanMediaMeta: (id: string) => `meta-media:${id}`,
}));

const body = (phoneNumberId: string) => JSON.stringify({
  entry: [{ changes: [{ value: {
    metadata: { phone_number_id: phoneNumberId },
    messages: [{ from: "628000000001", id: `wamid.${phoneNumberId}`, timestamp: "1796439600", type: "text", text: { body: "ya" } }],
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
});
