import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ekstraksi, item, kirim, pesanan, SEKARANG } from "@/lib/periksa/contoh";
import { buatKlienKirimdev, konfigurasiDariLingkungan } from "./klien";
import { uraiPayload } from "./payload";
import { verifikasiTandaTangan } from "./tanda-tangan";
import { teksHariIni, teksKartu, teksTersimpan, type PesananHariIni } from "./teks";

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
    ).toMatchObject({ tipe: "tombol", isi: "setujui:d1" });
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
    expect(kedua.isi.text.body).toBe("Pesanan baru\nBalas: ya atau tolak");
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

describe("teks bot", () => {
  it("menulis kartu persis contoh Spek 04", () => {
    const data = ekstraksi({
      pelanggan: { nama: "Mbak Ayu", bukti: null },
      item: [item({ menu: "Snack Box", jumlah: 25 })],
      kirim: kirim({ tanggal: "2026-12-08", bagian_hari: "sore", cara: "diantar" }),
    });
    const pemeriksaan = ["kirim.jam", "kirim.alamat", "bayar.status"].map((kolom) => ({ kolom, lulus: false, pesan: "" }));
    expect(teksKartu({ jenis: "pesanan_baru", data, pemeriksaan })).toBe(
      [
        "Pesanan baru",
        "Atas nama: Mbak Ayu",
        "Snack Box x 25",
        "Kirim: Selasa, 8 Des, jam ? (sore)",
        "Bayar: belum disebut",
        "Belum jelas: jam kirim, alamat.",
        "Balas dengan jawabannya, atau ketuk tombol.",
      ].join("\n"),
    );
  });

  it("menyebut pilihan cara kirim ketika belum diketahui", () => {
    const kartu = teksKartu({
      jenis: "pesanan_baru",
      data: ekstraksi(),
      pemeriksaan: [{ kolom: "kirim.cara", lulus: false, pesan: "Cara belum disebut." }],
    });
    expect(kartu).toContain("\nBelum jelas: diantar atau diambil.\n");
  });

  it("menulis lama lalu baru untuk ubah, dan memotong di 1024 karakter", () => {
    const data = ekstraksi({ intent: "ubah", item: [item({ menu: "Snack Box", selisih: 3 })] });
    const kartu = teksKartu({ jenis: "ubah", data, pemeriksaan: [], sasaran: pesanan("p", "Galih", "2026-12-07") });
    expect(kartu).toContain("Lama:\nSnack Box x 20\nKirim: Senin, 7 Des, jam 11.00\nBaru:\nSnack Box x 23");

    const panjang = ekstraksi({ item: Array.from({ length: 80 }, () => item({ menu: "Snack Box", jumlah: 1 })) });
    const potongan = teksKartu({ jenis: "pesanan_baru", data: panjang, pemeriksaan: [] });
    expect(potongan.length).toBeLessThanOrEqual(1024);
    expect(potongan.endsWith("...\nPeriksa, lalu ketuk tombol.")).toBe(true);
  });

  it("menulis batal dan pembayaran", () => {
    const sasaran = pesanan("p", "Putri", "2026-12-08", 10);
    expect(teksKartu({ jenis: "batal", data: ekstraksi({ intent: "batal" }), pemeriksaan: [], sasaran })).toContain(
      "Batalkan pesanan\nAtas nama: Putri\nSnack Box x 10",
    );
    const bayar = ekstraksi({ intent: "info_bayar", bayar: { status: "lunas", nominal: 120000, bukti: null } });
    expect(teksKartu({ jenis: "info_bayar", data: bayar, pemeriksaan: [], sasaran })).toContain(
      "Bayar: Lunas, Rp120.000",
    );
  });

  it("menulis balasan tersimpan persis contoh", () => {
    expect(
      teksTersimpan({
        tanggalKirim: "2026-12-08",
        jumlahPesanan: 1,
        totalBox: 25,
        tautan: "<tautan>",
        pelanggan: { nama: "Mbak Ayu", item: [{ namaMenu: "Snack Box", jumlah: 25 }] },
      }),
    ).toBe(
      'Tersimpan.\nSelasa, 8 Des: 1 pesanan, 25 box.\nTeks untuk pelanggan: "Baik Mbak Ayu, pesanan Snack Box 25 box untuk Selasa 8 Des sudah kami catat."\nLihat jadwal: <tautan>',
    );
  });

  it("menulis jadwal hari ini terurut dan keadaan kosong", () => {
    const baris = (
      namaTampil: string, jamKirim: string, namaMenu: string, jumlah: number,
      statusBayar: PesananHariIni["statusBayar"], sisa: number,
    ): PesananHariIni => ({ namaTampil, jamKirim, item: [{ namaMenu, jumlah, hargaSatuan: 0 }], statusBayar, sisa });
    expect(
      teksHariIni("2026-12-06", [
        baris("Mbak Dewi", "15:00", "Snack Box", 15, "belum_bayar", 180000),
        baris("Bu Rina", "10:00:00", "Paket A", 20, "dp", 200000),
        baris("Pak Darto", "11:30", "Nasi Ayam Bakar", 30, "lunas", 0),
      ]),
    ).toBe(
      [
        "Minggu, 6 Des: 3 pesanan, 65 box",
        "10.00 Bu Rina, Paket A 20, sisa Rp200.000",
        "11.30 Pak Darto, Nasi Ayam Bakar 30, lunas",
        "15.00 Mbak Dewi, Snack Box 15, belum bayar Rp180.000",
      ].join("\n"),
    );
    expect(teksHariIni("2026-12-06", [])).toBe("Hari ini belum ada kiriman.");
  });
});
