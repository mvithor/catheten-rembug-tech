import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { SEKARANG } from "@/lib/periksa/contoh";
import { buatKlienKirimdev, konfigurasiDariLingkungan, TEKS_CADANGAN_KARTU } from "./klien";
import { uraiPayload } from "./payload";
import { verifikasiTandaTangan } from "./tanda-tangan";

describe("tanda tangan", () => {
  const body = '{"a": 1}';
  const t = Math.floor(SEKARANG.getTime() / 1000);
  const tanda = (waktu = t) => createHmac("sha256", "rahasia").update(`${waktu}.${body}`).digest("hex");
  const cek = (header: string | null, bodyMentah = body) =>
    verifikasiTandaTangan({ bodyMentah, header, secret: "rahasia", sekarang: SEKARANG });

  it("lolos bila salah satu v1 cocok", () => {
    expect(cek(`t=${t},v1=${tanda()}`)).toBe(true);
    expect(cek(`t=${t},v1=${"0".repeat(64)},v1=${tanda()}`)).toBe(true);
    expect(cek(`t=${t - 300},v1=${tanda(t - 300)}`)).toBe(true);
  });

  it("menolak yang salah, kedaluwarsa, atau rusak", () => {
    expect(cek(`t=${t},v1=${tanda()}`, '{"a":1}')).toBe(false);
    expect(cek(`t=${t - 301},v1=${tanda(t - 301)}`)).toBe(false);
    expect(cek(`t=${t + 301},v1=${tanda(t + 301)}`)).toBe(false);
    expect(cek(`t=${t},v1=zz`)).toBe(false);
    expect(cek(`v1=${tanda()}`)).toBe(false);
    expect(cek(null)).toBe(false);
  });
});

const payload = (pesan: object) => ({
  entry: [{ changes: [{ value: { metadata: { phone_number_id: "pn" }, messages: [pesan] } }] }],
});
const dasar = { from: "628000000000", id: "wamid.1", timestamp: "1796439600" };

describe("uraiPayload", () => {
  it("membaca teks terusan, tombol, dan suara", () => {
    expect(
      uraiPayload(JSON.stringify(payload({ ...dasar, type: "text", text: { body: "halo" }, context: { forwarded: true } }))),
    ).toMatchObject({ tipe: "teks", isi: "halo", diteruskan: true, timestamp: 1796439600, phoneNumberId: "pn" });
    expect(
      uraiPayload(payload({ ...dasar, type: "interactive", interactive: { button_reply: { id: "setujui:d1" } } })),
    ).toMatchObject({ tipe: "tombol", isi: "setujui:d1", konteksWamid: null });
    expect(uraiPayload(payload({
      ...dasar, type: "interactive", context: { from: "628000000001", id: "wamid.kartu" },
      interactive: { type: "button_reply", button_reply: { id: "setujui:d1", title: "Setujui" } },
    }))).toMatchObject({ tipe: "tombol", isi: "setujui:d1", konteksWamid: "wamid.kartu" });
    expect(
      uraiPayload(payload({ ...dasar, type: "audio", audio: { id: "med", mime_type: "audio/ogg" }, kirim: { media_url: "https://x.test/a" } })),
    ).toMatchObject({ tipe: "suara", mediaId: "med", mediaUrl: "https://x.test/a", diteruskan: false });
  });

  it.each([null, "{rusak", {}, { entry: [] }, payload({ ...dasar, type: "sticker" }), payload({ type: "text" })])(
    "mengembalikan null untuk %j",
    (masukan) => expect(uraiPayload(masukan)).toBeNull(),
  );
});

describe("klien Kirimdev", () => {
  const balas = (status: number, isi: unknown = {}) => new Response(JSON.stringify(isi), { status });
  const klien = (ambil: typeof fetch, batasWaktuMs?: number) =>
    buatKlienKirimdev({ apiKey: "kunci-uji", phoneNumberId: "pn", fetch: ambil, batasWaktuMs });

  it("mengirim kartu, lalu jatuh ke teks bila tombol gagal", async () => {
    const ambil = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(balas(400))
      .mockResolvedValueOnce(balas(200, { messages: [{ id: "wamid.2" }] }));
    const hasil = await klien(ambil).kirimKartu("628000000000", "Pesanan baru", "d1", "kunci-1");
    expect(hasil).toEqual({ ok: true, wamid: "wamid.2", cadangan: true });

    const [pertama, kedua] = ambil.mock.calls.map(([url, opsi]) => ({
      url,
      kepala: opsi!.headers as Record<string, string>,
      isi: JSON.parse(opsi!.body as string),
    }));
    expect(pertama.url).toBe("https://api.kirimdev.com/v1/pn/messages");
    expect(pertama.kepala).toMatchObject({ Authorization: "Bearer kunci-uji", "Idempotency-Key": "kunci-1" });
    expect(pertama.isi.to).toBe("+628000000000");
    expect(pertama.isi.interactive.action.buttons.map((b: { reply: { id: string } }) => b.reply.id)).toEqual([
      "setujui:d1", "ubah:d1", "tolak:d1",
    ]);
    expect(kedua.kepala["Idempotency-Key"]).toBe("kunci-1:teks");
    expect(kedua.isi.text.body).toBe(`Pesanan baru\n${TEKS_CADANGAN_KARTU}`);
  });

  it("menandai dibaca dengan indikator mengetik", async () => {
    const ambil = vi.fn<typeof fetch>().mockResolvedValue(balas(200));
    await klien(ambil).tandaiDibaca("wamid.1");
    expect(JSON.parse(ambil.mock.calls[0][1]!.body as string)).toEqual({
      messaging_product: "whatsapp", status: "read", message_id: "wamid.1", typing_indicator: { type: "text" },
    });
  });

  it("berhenti pada batas waktu tanpa melempar", async () => {
    const macet: typeof fetch = (_url, opsi) =>
      new Promise((_ok, tolak) => opsi!.signal!.addEventListener("abort", () => tolak(opsi!.signal!.reason)));
    expect(await klien(macet, 5).kirimTeks("628000000000", "x", "k")).toEqual({
      ok: false, status: null, galat: "Batas waktu habis.",
    });
  });

  it("mengunduh media dengan cadangan endpoint, tanpa memberi kunci ke host lain", async () => {
    const ambil = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(balas(404))
      .mockResolvedValueOnce(new Response("abc", { headers: { "content-type": "audio/ogg" } }));
    const hasil = await klien(ambil).unduhMedia({ mediaUrl: "https://x.test/a", wamid: "wamid.1" });
    expect(hasil).toMatchObject({ ok: true, mimeType: "audio/ogg" });
    expect(ambil.mock.calls[0][1]!.headers).toEqual({});
    expect(ambil.mock.calls[1][0]).toBe("https://api.kirimdev.com/v1/pn/messages/wamid.1/media");
  });

  it("mengambil konfigurasi hanya dari lingkungan yang lengkap", () => {
    expect(konfigurasiDariLingkungan({ KIRIMDEV_API_KEY: "a", KIRIMDEV_PHONE_NUMBER_ID: "b" })).toEqual({
      apiKey: "a", phoneNumberId: "b",
    });
    expect(() => konfigurasiDariLingkungan({})).toThrow("KIRIMDEV_API_KEY");
  });
});

