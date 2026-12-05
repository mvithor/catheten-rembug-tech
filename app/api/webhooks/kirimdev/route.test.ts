import { createHmac } from "node:crypto";
import { UniqueConstraintError } from "sequelize";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const { cariAkun, buatPesan, kueriAkun, tandaiDibaca } = vi.hoisted(() => ({
  cariAkun: vi.fn(),
  buatPesan: vi.fn(),
  kueriAkun: vi.fn(),
  tandaiDibaca: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ cariAkunDenganNomor: cariAkun, kueriAkun }));
vi.mock("@/lib/wa/klien", () => ({
  buatKlienKirimdev: () => ({ tandaiDibaca }),
  konfigurasiDariLingkungan: () => ({}),
}));

const rahasiaUji = "rahasia-khusus-uji";
const nomorUji = "628000000000";
const isiUji = "isi-privat-contoh";
const body = JSON.stringify({
  entry: [{ changes: [{ value: { messages: [{
    from: nomorUji,
    id: "wamid.uji",
    timestamp: "1796439600",
    type: "text",
    text: { body: isiUji },
  }] } }] }],
}, null, 2);

function permintaan({ event = "message.received", mentah = body, sah = true } = {}) {
  const waktu = Math.floor(Date.now() / 1000);
  const tanda = sah ? createHmac("sha256", rahasiaUji).update(`${waktu}.${mentah}`).digest("hex") : "0".repeat(64);
  return new Request("http://localhost/api/webhooks/kirimdev", {
    method: "POST",
    headers: {
      "X-Kirim-Event": event,
      "X-Kirim-Event-Id": "event-uji",
      "X-Kirim-Signature": `t=${waktu},v1=${tanda}`,
    },
    body: mentah,
  });
}

describe("POST webhook Kirimdev", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubEnv("KIRIMDEV_WEBHOOK_SECRET", rahasiaUji);
    cariAkun.mockResolvedValue({ getDataValue: () => "akun-uji" });
    kueriAkun.mockReturnValue({ pesanMasuk: { create: buatPesan } });
    buatPesan.mockResolvedValue({});
    tandaiDibaca.mockResolvedValue({ ok: true });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("menolak tanda tangan salah sebelum mengurai atau mencari akun", async () => {
    const hasil = await POST(permintaan({ mentah: "{rusak", sah: false, event: "message.sent" }));
    expect(hasil.status).toBe(401);
    expect(cariAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
  });

  it("melewati event lain dan isi yang tidak dapat diurai", async () => {
    expect((await POST(permintaan({ event: "message.sent" }))).status).toBe(200);
    expect((await POST(permintaan({ mentah: "{rusak" }))).status).toBe(200);
    expect(cariAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
  });

  it("memverifikasi BOM sebagai bagian body mentah sebelum mengurai JSON", async () => {
    expect((await POST(permintaan({ mentah: `\uFEFF${body}` }))).status).toBe(200);
    expect(buatPesan).toHaveBeenCalledTimes(1);
  });

  it("membuang pengirim tak terdaftar tanpa menyimpan, mencatat, atau membalas", async () => {
    cariAkun.mockResolvedValue(null);
    const log = (["log", "info", "warn", "error", "debug", "trace"] as const).map(
      (tingkat) => vi.spyOn(console, tingkat).mockImplementation(() => {}),
    );

    expect((await POST(permintaan())).status).toBe(200);
    expect(cariAkun).toHaveBeenCalledExactlyOnceWith(nomorUji);
    expect(kueriAkun).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
    for (const catat of log) expect(catat).not.toHaveBeenCalled();
  });

  it("menerima dua pengiriman serentak dengan satu simpan dan satu tanda dibaca", async () => {
    const tersimpan = new Set<string>();
    buatPesan.mockImplementation(async ({ eventId }: { eventId: string }) => {
      if (tersimpan.has(eventId)) throw new UniqueConstraintError({ fields: { event_id: eventId } });
      tersimpan.add(eventId);
    });
    tandaiDibaca.mockImplementation(() => new Promise(() => {}));

    const hasil = await Promise.all([POST(permintaan()), POST(permintaan())]);
    expect(hasil.map(({ status }) => status)).toEqual([200, 200]);
    expect(tersimpan.size).toBe(1);
    expect(kueriAkun).toHaveBeenCalledWith("akun-uji");
    expect(buatPesan).toHaveBeenCalledWith(expect.objectContaining({
      eventId: "event-uji",
      waMessageId: "wamid.uji",
      isi: isiUji,
      status: "baru",
      sumber: "whatsapp",
      diterimaPada: new Date(1796439600000),
    }));
    expect(tandaiDibaca).toHaveBeenCalledExactlyOnceWith("wamid.uji");
  });

  it("meminta pengiriman ulang ketika penyimpanan gagal tanpa membocorkan galat", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    buatPesan.mockRejectedValue(new Error(isiUji));
    expect((await POST(permintaan())).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
  });

  it("meminta pengiriman ulang tanpa log bila status pengirim belum dapat diperiksa", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    cariAkun.mockRejectedValue(new Error(nomorUji));
    expect((await POST(permintaan())).status).toBe(503);
    expect(log).not.toHaveBeenCalled();
    expect(buatPesan).not.toHaveBeenCalled();
    expect(tandaiDibaca).not.toHaveBeenCalled();
  });
});
