import { createHmac } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "./route";

const { cariAkun, buatPesan, kueriAkun, tandaiDibaca } = vi.hoisted(() => ({
  cariAkun: vi.fn(),
  buatPesan: vi.fn(),
  kueriAkun: vi.fn(),
  tandaiDibaca: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ cariAkunDenganNomor: cariAkun, kueriAkun }));
vi.mock("@/lib/wa/meta", async (asli) => ({
  ...await asli<typeof import("@/lib/wa/meta")>(),
  buatKlienMeta: () => ({ tandaiDibaca }),
  konfigurasiMetaDariLingkungan: () => ({}),
}));

const rahasiaUji = "rahasia-app-uji";
const tokenVerifikasi = "token-verifikasi-uji";
const nomorUji = "628000000000";
const nomorAsing = "628999999999";
const isiUji = "isi-privat-contoh";

const nilai = (isi: object) => ({ messaging_product: "whatsapp", metadata: { phone_number_id: "pn" }, ...isi });
const pesan = (id: string, isi: object, from = nomorUji) => ({ from, id, timestamp: "1796439600", ...isi });
const payload = (...values: object[]) => JSON.stringify({
  object: "whatsapp_business_account",
  entry: [{ id: "waba", changes: values.map((value) => ({ field: "messages", value })) }],
});
const teks = payload(nilai({ messages: [pesan("wamid.teks", { type: "text", text: { body: isiUji } })] }));

function kirimPost(mentah = teks, sah = true) {
  const tanda = createHmac("sha256", sah ? rahasiaUji : "salah").update(mentah).digest("hex");
  return new Request("http://localhost/api/webhooks/meta", {
    method: "POST",
    headers: { "X-Hub-Signature-256": `sha256=${tanda}`, "Content-Type": "application/json" },
    body: mentah,
  });
}

const verifikasi = (kueri: Record<string, string>) =>
  GET(new Request(`http://localhost/api/webhooks/meta?${new URLSearchParams(kueri)}`));

describe("webhook Meta", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("META_APP_SECRET", rahasiaUji);
    vi.stubEnv("META_VERIFY_TOKEN", tokenVerifikasi);
    vi.stubEnv("META_WA_PHONE_NUMBER_ID", "pn");
    cariAkun.mockImplementation(async (nomor: string) => (nomor === nomorUji ? { getDataValue: () => "akun-uji" } : null));
    kueriAkun.mockReturnValue({ pesanMasuk: { create: buatPesan } });
    buatPesan.mockResolvedValue({});
    tandaiDibaca.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("GET membalas hub.challenge bila token cocok, selain itu 403", async () => {
    const sah = await verifikasi({ "hub.mode": "subscribe", "hub.verify_token": tokenVerifikasi, "hub.challenge": "12345" });
    expect(sah.status).toBe(200);
    expect(await sah.text()).toBe("12345");
    expect(sah.headers.get("content-type")).toContain("text/plain");

    expect((await verifikasi({ "hub.mode": "subscribe", "hub.verify_token": "salah", "hub.challenge": "1" })).status).toBe(403);
    expect((await verifikasi({ "hub.mode": "unsubscribe", "hub.verify_token": tokenVerifikasi, "hub.challenge": "1" })).status).toBe(403);
    expect((await verifikasi({})).status).toBe(403);
    vi.stubEnv("META_VERIFY_TOKEN", "");
    expect((await verifikasi({ "hub.mode": "subscribe", "hub.verify_token": "", "hub.challenge": "1" })).status).toBe(403);
  });

  it("menolak tanda tangan salah sebelum mengurai atau mencari akun", async () => {
    expect((await POST(kirimPost(teks, false))).status).toBe(401);
    const tanpaTanda = new Request("http://localhost/api/webhooks/meta", { method: "POST", body: teks });
    expect((await POST(tanpaTanda)).status).toBe(401);
    expect(cariAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
  });

  it("menyimpan pesan teks dengan wamid sebagai event id lalu menandai dibaca", async () => {
    expect((await POST(kirimPost())).status).toBe(200);
    expect(kueriAkun).toHaveBeenCalledWith("akun-uji");
    expect(buatPesan).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      eventId: "wamid.teks",
      waMessageId: "wamid.teks",
      tipe: "teks",
      isi: isiUji,
      sumber: "whatsapp",
      status: "baru",
      diterimaPada: new Date(1796439600000),
    }));
    expect(tandaiDibaca).toHaveBeenCalledExactlyOnceWith("wamid.teks");
  });

  it("memproses semua pesan dalam satu POST: suara, tombol, dan pengirim asing", async () => {
    const mentah = payload(
      nilai({ messages: [
        pesan("wamid.suara", { type: "audio", audio: { id: "media-1", mime_type: "audio/ogg; codecs=opus", voice: true } }),
        pesan("wamid.asing", { type: "text", text: { body: isiUji } }, nomorAsing),
      ] }),
      nilai({ messages: [pesan("wamid.tombol", {
        type: "interactive", context: { from: "628000000009", id: "wamid.kartu" },
        interactive: { type: "button_reply", button_reply: { id: "setujui:d1", title: "Setujui" } },
      })] }),
      // Nomor bisnis lain: diabaikan sebelum mencari akun.
      { ...nilai({ messages: [pesan("wamid.lain", { type: "text", text: { body: isiUji } })] }),
        metadata: { phone_number_id: "pn-lain" } },
    );
    expect((await POST(kirimPost(mentah))).status).toBe(200);
    expect(cariAkun).toHaveBeenCalledTimes(2);
    expect(buatPesan.mock.calls.map(([isi]) => isi)).toEqual([
      expect.objectContaining({ eventId: "wamid.suara", tipe: "suara", mediaUrl: "meta-media:media-1" }),
      expect.objectContaining({ eventId: "wamid.tombol", tipe: "tombol", isi: "setujui:d1", mediaUrl: "konteks-wa:wamid.kartu" }),
    ]);
    expect(JSON.stringify(buatPesan.mock.calls)).not.toContain(nomorAsing);
    expect(tandaiDibaca.mock.calls).toEqual([["wamid.suara"], ["wamid.tombol"]]);
  });

  it("mengabaikan statuses kirim dan terbaca dengan 200", async () => {
    const mentah = payload(nilai({ statuses: [{ id: "wamid.x", status: "read", timestamp: "1796439600", recipient_id: nomorUji }] }));
    expect((await POST(kirimPost(mentah))).status).toBe(200);
    expect(cariAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
  });

  it("membuang pengirim tak terdaftar tanpa menyimpan, mencatat, atau membalas", async () => {
    const log = (["log", "info", "warn", "error", "debug", "trace"] as const).map(
      (tingkat) => vi.spyOn(console, tingkat).mockImplementation(() => {}),
    );
    const mentah = payload(nilai({ messages: [pesan("wamid.a", { type: "text", text: { body: isiUji } }, nomorAsing)] }));
    expect((await POST(kirimPost(mentah))).status).toBe(200);
    expect(cariAkun).toHaveBeenCalledExactlyOnceWith(nomorAsing);
    expect(kueriAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
    for (const catat of log) expect(catat).not.toHaveBeenCalled();
  });

  it("menerima kiriman ulang Meta dengan satu simpan dan satu tanda dibaca", async () => {
    const tersimpan = new Set<string>();
    buatPesan.mockImplementation(async ({ eventId }: { eventId: string }) => {
      if (tersimpan.has(eventId)) throw new UniqueConstraintError({ fields: { event_id: eventId } });
      tersimpan.add(eventId);
    });
    const hasil = await Promise.all([POST(kirimPost()), POST(kirimPost())]);
    expect(hasil.map(({ status }) => status)).toEqual([200, 200]);
    expect(tersimpan.size).toBe(1);
    expect(tandaiDibaca).toHaveBeenCalledTimes(1);
  });

  it("meminta pengiriman ulang ketika penyimpanan gagal tanpa membocorkan galat", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    buatPesan.mockRejectedValue(new Error(isiUji));
    expect((await POST(kirimPost())).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
  });
});
