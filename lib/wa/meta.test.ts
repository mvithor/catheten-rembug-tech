import { TEKS_CADANGAN_KARTU } from "./klien";
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { buatIngatanKiriman, buatKlienMeta, konfigurasiMetaDariLingkungan, rujukanMediaMeta, VERSI_GRAPH } from "./meta";
import { uraiSemuaPesan } from "./payload";
import { buatKlienWa, penyediaWa, whatsappTerpasang } from "./penyedia";
import { samaWaktuKonstan, verifikasiTandaTanganMeta } from "./tanda-tangan";

const balas = (status: number, isi: unknown = {}) => new Response(JSON.stringify(isi), { status });
const klien = (ambil: typeof fetch) =>
  buatKlienMeta({ token: "token-uji", phoneNumberId: "pn", fetch: ambil, ingatan: buatIngatanKiriman() });
const panggilan = (ambil: ReturnType<typeof vi.fn<typeof fetch>>) =>
  ambil.mock.calls.map(([url, opsi]) => ({
    url,
    kepala: opsi!.headers as Record<string, string>,
    isi: opsi?.body ? JSON.parse(opsi.body as string) : undefined,
  }));
const URL_PESAN = `https://graph.facebook.com/${VERSI_GRAPH}/pn/messages`;

describe("tanda tangan Meta", () => {
  const body = '{"entry":[]}';
  const tanda = (isi = body, rahasia = "rahasia") => `sha256=${createHmac("sha256", rahasia).update(isi).digest("hex")}`;
  const cek = (header: string | null, bodyMentah = body) =>
    verifikasiTandaTanganMeta({ bodyMentah, header, secret: "rahasia" });

  it("lolos untuk HMAC body mentah, termasuk huruf non-ASCII", () => {
    expect(cek(tanda())).toBe(true);
    expect(cek(tanda("Bu Ratna 😊 é"), "Bu Ratna 😊 é")).toBe(true);
  });

  it("menolak tanda salah, body berubah, format rusak, atau rahasia kosong", () => {
    expect(cek(tanda(body, "lain"))).toBe(false);
    expect(cek(tanda(), '{"entry": []}')).toBe(false);
    expect(cek(tanda().replace("sha256=", "sha1="))).toBe(false);
    expect(cek("sha256=zz")).toBe(false);
    expect(cek(null)).toBe(false);
    expect(verifikasiTandaTanganMeta({ bodyMentah: body, header: tanda(), secret: "" })).toBe(false);
  });

  it("membandingkan token verifikasi", () => {
    expect(samaWaktuKonstan("abc", "abc")).toBe(true);
    expect(samaWaktuKonstan("abc", "abd")).toBe(false);
    expect(samaWaktuKonstan(null, "abc")).toBe(false);
    expect(samaWaktuKonstan("", "")).toBe(false);
  });
});

describe("uraiSemuaPesan format Meta", () => {
  const nilai = (isi: object) => ({ messaging_product: "whatsapp", metadata: { phone_number_id: "pn" }, ...isi });
  const payload = (...changes: object[]) => ({
    object: "whatsapp_business_account",
    entry: [{ id: "waba", changes: changes.map((value) => ({ field: "messages", value })) }],
  });
  const dasar = { from: "628000000000", timestamp: "1796439600" };

  it("membaca teks, suara, dan balasan tombol dari satu POST", () => {
    const hasil = uraiSemuaPesan(JSON.stringify(payload(
      nilai({ contacts: [{ wa_id: dasar.from }], messages: [
        { ...dasar, id: "wamid.1", type: "text", text: { body: "halo" } },
        { ...dasar, id: "wamid.2", type: "audio", audio: { id: "media-1", mime_type: "audio/ogg; codecs=opus", voice: true } },
      ] }),
      nilai({ messages: [{
        ...dasar, id: "wamid.3", type: "interactive",
        interactive: { type: "button_reply", button_reply: { id: "setujui:d1", title: "Setujui" } },
      }] }),
    )));
    expect(hasil).toMatchObject([
      { wamid: "wamid.1", tipe: "teks", isi: "halo", phoneNumberId: "pn", timestamp: 1796439600 },
      { wamid: "wamid.2", tipe: "suara", mediaId: "media-1", mediaUrl: null, mimeType: "audio/ogg; codecs=opus" },
      { wamid: "wamid.3", tipe: "tombol", isi: "setujui:d1" },
    ]);
  });

  it("melewati statuses, jenis lain, dan payload rusak", () => {
    const statuses = payload(nilai({ statuses: [{ id: "wamid.x", status: "read", recipient_id: dasar.from }] }));
    expect(uraiSemuaPesan(statuses)).toEqual([]);
    expect(uraiSemuaPesan(payload(nilai({ messages: [{ ...dasar, id: "w", type: "sticker" }] })))).toEqual([]);
    expect(uraiSemuaPesan("{rusak")).toEqual([]);
    expect(uraiSemuaPesan({})).toEqual([]);
  });
});

describe("klien Meta", () => {
  it("mengirim teks ke Graph API dengan Bearer dan nomor tanpa plus", async () => {
    const ambil = vi.fn<typeof fetch>().mockResolvedValue(balas(200, { messages: [{ id: "wamid.k" }] }));
    expect(await klien(ambil).kirimTeks("+62 800-0000-000", "halo", "k1")).toEqual({ ok: true, wamid: "wamid.k" });
    const [satu] = panggilan(ambil);
    expect(satu.url).toBe(URL_PESAN);
    expect(satu.kepala).toMatchObject({ Authorization: "Bearer token-uji", "Content-Type": "application/json" });
    expect(satu.isi).toEqual({
      messaging_product: "whatsapp", recipient_type: "individual", to: "628000000000", type: "text", text: { body: "halo" },
    });
  });

  it("tidak mengirim ulang kunci idempoten yang sudah berhasil", async () => {
    const ambil = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(balas(500))
      .mockResolvedValue(balas(200, { messages: [{ id: "wamid.k" }] }));
    const k = klien(ambil);
    expect(await k.kirimTeks("628000000000", "halo", "k1")).toMatchObject({ ok: false, status: 500 });
    expect(await k.kirimTeks("628000000000", "halo", "k1")).toEqual({ ok: true, wamid: "wamid.k" });
    expect(await k.kirimTeks("628000000000", "halo", "k1")).toEqual({ ok: true, wamid: "wamid.k" });
    expect(ambil).toHaveBeenCalledTimes(2);
  });

  it("mengirim kartu bertombol balasan, lalu teks cadangan bila ditolak", async () => {
    const ambil = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(balas(400))
      .mockResolvedValueOnce(balas(200, { messages: [{ id: "wamid.2" }] }));
    const hasil = await klien(ambil).kirimKartu("628000000000", "x".repeat(1100), "d1", "kartu-1");
    expect(hasil).toEqual({ ok: true, wamid: "wamid.2", cadangan: true });
    const [kartu, cadangan] = panggilan(ambil);
    expect(kartu.isi.interactive).toEqual({
      type: "button",
      body: { text: "x".repeat(1024) },
      action: { buttons: [
        { type: "reply", reply: { id: "setujui:d1", title: "Setujui" } },
        { type: "reply", reply: { id: "ubah:d1", title: "Ubah" } },
        { type: "reply", reply: { id: "tolak:d1", title: "Tolak" } },
      ] },
    });
    expect(cadangan.isi.text.body.endsWith(`\n${TEKS_CADANGAN_KARTU}`)).toBe(true);
    expect(TEKS_CADANGAN_KARTU).toMatchInlineSnapshot(`"_Tombol tidak tampil? Balas ya untuk Setujui, atau tolak._"`);
  });

  it("menandai dibaca dengan indikator mengetik", async () => {
    const ambil = vi.fn<typeof fetch>().mockResolvedValue(balas(200, { success: true }));
    await klien(ambil).tandaiDibaca("wamid.1");
    expect(panggilan(ambil)[0].isi).toEqual({
      messaging_product: "whatsapp", status: "read", message_id: "wamid.1", typing_indicator: { type: "text" },
    });
  });

  it("mengunduh media lewat id lalu URL dengan Bearer", async () => {
    const ambil = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(balas(200, { url: "https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1", mime_type: "audio/ogg" }))
      .mockResolvedValueOnce(new Response("abc", { headers: { "content-type": "audio/ogg" } }));
    const hasil = await klien(ambil).unduhMedia({ mediaUrl: rujukanMediaMeta("media-1"), wamid: "wamid.1" });
    expect(hasil).toMatchObject({ ok: true, mimeType: "audio/ogg" });
    const [info, berkas] = panggilan(ambil);
    expect(info.url).toBe(`https://graph.facebook.com/${VERSI_GRAPH}/media-1`);
    expect(info.kepala).toEqual({ Authorization: "Bearer token-uji" });
    expect(berkas.url).toBe("https://lookaside.fbsbx.com/whatsapp_business/attachments/?mid=1");
    expect(berkas.kepala).toEqual({ Authorization: "Bearer token-uji" });
  });

  it("tidak memberi token ke host di luar Meta atau tanpa id media", async () => {
    const ambil = vi.fn<typeof fetch>().mockResolvedValueOnce(balas(200, { url: "https://jahat.test/a" }));
    expect(await klien(ambil).unduhMedia({ mediaUrl: rujukanMediaMeta("m"), wamid: "w" })).toMatchObject({ ok: false });
    expect(ambil).toHaveBeenCalledTimes(1);
    expect(await klien(ambil).unduhMedia({ mediaUrl: "https://x.test/a", wamid: "w" })).toMatchObject({ ok: false });
    expect(ambil).toHaveBeenCalledTimes(1);
  });

  it("mengikuti pengalihan media secara manual hanya ke host Meta, maks dua lompatan", async () => {
    const info = () => balas(200, { url: "https://lookaside.fbsbx.com/a" });
    const alih = (ke: string) => new Response(null, { status: 302, headers: { location: ke } });
    const ambil = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(info())
      .mockResolvedValueOnce(alih("https://scontent.whatsapp.net/b"))
      .mockResolvedValueOnce(alih("/c"))
      .mockResolvedValueOnce(new Response("abc", { headers: { "content-type": "image/jpeg" } }));
    expect(await klien(ambil).unduhMedia({ mediaId: "m", wamid: "w" })).toMatchObject({ ok: true, mimeType: "image/jpeg" });
    expect(ambil.mock.calls.slice(1).map(([url, opsi]) => [url, opsi?.redirect])).toEqual([
      ["https://lookaside.fbsbx.com/a", "manual"],
      ["https://scontent.whatsapp.net/b", "manual"],
      ["https://scontent.whatsapp.net/c", "manual"],
    ]);

    const keLuar = vi.fn<typeof fetch>().mockResolvedValueOnce(info()).mockResolvedValueOnce(alih("https://jahat.test/x"));
    expect(await klien(keLuar).unduhMedia({ mediaId: "m", wamid: "w" })).toMatchObject({ ok: false });
    expect(keLuar).toHaveBeenCalledTimes(2);

    const tigaKali = vi.fn<typeof fetch>().mockResolvedValueOnce(info())
      .mockResolvedValue(alih("https://lookaside.fbsbx.com/lagi"));
    expect(await klien(tigaKali).unduhMedia({ mediaId: "m", wamid: "w" })).toMatchObject({ ok: false });
    expect(tigaKali).toHaveBeenCalledTimes(4);

    const tanpaLokasi = vi.fn<typeof fetch>().mockResolvedValueOnce(info())
      .mockResolvedValueOnce(new Response(null, { status: 302 }));
    expect(await klien(tanpaLokasi).unduhMedia({ mediaId: "m", wamid: "w" })).toMatchObject({ ok: false });
  });

  it("mengambil konfigurasi hanya dari lingkungan yang lengkap", () => {
    expect(konfigurasiMetaDariLingkungan({ META_WA_TOKEN: "a", META_WA_PHONE_NUMBER_ID: "b" })).toEqual({
      token: "a", phoneNumberId: "b",
    });
    expect(() => konfigurasiMetaDariLingkungan({ META_WA_TOKEN: "a" })).toThrow("META_WA_PHONE_NUMBER_ID");
  });
});

describe("pemilih penyedia", () => {
  const meta = { META_WA_TOKEN: "t", META_WA_PHONE_NUMBER_ID: "p", META_APP_SECRET: "s", META_VERIFY_TOKEN: "v" };
  const kirimdev = { KIRIMDEV_API_KEY: "k", KIRIMDEV_PHONE_NUMBER_ID: "p", KIRIMDEV_WEBHOOK_SECRET: "s" };

  it("memakai Kirimdev kecuali WA_PENYEDIA=meta", () => {
    expect(penyediaWa({})).toBe("kirimdev");
    expect(penyediaWa({ WA_PENYEDIA: "lain" })).toBe("kirimdev");
    expect(penyediaWa({ WA_PENYEDIA: " Meta " })).toBe("meta");
    expect(() => buatKlienWa({ WA_PENYEDIA: "meta" })).toThrow("META_WA_TOKEN");
    expect(() => buatKlienWa({})).toThrow("KIRIMDEV_API_KEY");
    expect(Object.keys(buatKlienWa({ WA_PENYEDIA: "meta", ...meta }))).toEqual([
      "kirimTeks", "kirimKartu", "tandaiDibaca", "unduhMedia",
    ]);
  });

  it("menilai status tersambung menurut penyedia aktif", () => {
    const nomor = { CATHETEN_WA_NUMBER: "62800" };
    expect(whatsappTerpasang({ ...kirimdev, ...nomor })).toBe(true);
    expect(whatsappTerpasang({ WA_PENYEDIA: "meta", ...kirimdev, ...nomor })).toBe(false);
    expect(whatsappTerpasang({ WA_PENYEDIA: "meta", ...meta, ...nomor })).toBe(true);
    expect(whatsappTerpasang({ WA_PENYEDIA: "meta", ...meta, META_VERIFY_TOKEN: " ", ...nomor })).toBe(false);
    expect(whatsappTerpasang({ WA_PENYEDIA: "meta", ...meta })).toBe(false);
  });
});
