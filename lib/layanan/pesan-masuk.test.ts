import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  aksiSudahAmbigu, klaimPesanMasuk, denganKunciPenyapu, konteksTombol, simpanHasilSapuan, simpanPesanWhatsApp, tandaiAksiAmbigu,
} from "./pesan-masuk";

const { kueri, transaksi, buatPesan } = vi.hoisted(() => ({ kueri: vi.fn(), transaksi: vi.fn(), buatPesan: vi.fn() }));
const { ubahPesan } = vi.hoisted(() => ({ ubahPesan: vi.fn() }));
vi.mock("@/lib/db", () => ({
  getDb: () => ({ sequelize: { query: kueri, transaction: transaksi } }),
  kueriAkun: () => ({ pesanMasuk: { create: buatPesan, update: ubahPesan } }),
}));

describe("akses antrean penyapu", () => {
  const waktu = new Date("2026-12-05T04:00:00Z");
  beforeEach(() => vi.resetAllMocks());

  it("mengambil kunci lintas proses sebelum mengizinkan pengambilan ulang pesan", async () => {
    const transaction = {};
    transaksi.mockImplementation((jalan) => jalan(transaction));
    kueri.mockResolvedValueOnce([{ didapat: false }]).mockResolvedValueOnce([{ didapat: true }]);
    const jalankan = vi.fn();

    await denganKunciPenyapu(jalankan);
    expect(jalankan).not.toHaveBeenCalled();
    await denganKunciPenyapu(jalankan);
    expect(kueri).toHaveBeenCalledWith(expect.stringContaining("pg_try_advisory_xact_lock"),
      expect.objectContaining({ transaction }));
    expect(jalankan).toHaveBeenCalledTimes(1);
  });

  it("mengklaim banyak pesan beserta konteks akun dan draf dalam satu kueri", async () => {
    const isi = { tipe: "teks", isi: "pesanan", mediaUrl: null, waMessageId: null, diterimaPada: waktu };
    kueri.mockResolvedValue([
      { ...isi, id: "p1", eventId: "e1", accountId: "a", nomorWa: "628000000000", percobaan: 1,
        draftId: "draf-a", drafDibuatPada: waktu, pertanyaan: ["Jam berapa?"] },
      { ...isi, id: "p2", eventId: "e2", accountId: "a", nomorWa: "628000000000", percobaan: 3,
        draftId: "draf-a", drafDibuatPada: waktu, pertanyaan: ["Jam berapa?"] },
      { ...isi, id: "p3", eventId: "e3", accountId: "b", nomorWa: "628000000001", percobaan: 2,
        draftId: null, drafDibuatPada: null, pertanyaan: null },
    ]);

    expect(await klaimPesanMasuk()).toMatchObject([
      { accountId: "a", drafAktif: { id: "draf-a", pertanyaan: ["Jam berapa?"], dibuatPada: waktu },
        pesan: [{ id: "p1", percobaan: 1 }, { id: "p2", percobaan: 3 }] },
      { accountId: "b", drafAktif: null, pesan: [{ id: "p3", percobaan: 2 }] },
    ]);
    expect(kueri).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining("status IN ('baru', 'diproses')"),
      expect.objectContaining({ bind: { maks: 3, tenang: 8, maksTunggu: 20 } }),
    );
  });

  it("menyimpan nomor pengirim setiap pesan WhatsApp", async () => {
    buatPesan.mockResolvedValue({});
    await simpanPesanWhatsApp("a", "e1", {
      from: "628000000002", wamid: "w1", timestamp: 1, tipe: "teks", isi: "pesanan", mediaId: null,
      mediaUrl: null, mimeType: null, diteruskan: false, phoneNumberId: null,
    }, waktu);
    expect(buatPesan).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ nomorPengirim: "628000000002" }));
  });

  it("menyimpan wamid kartu yang dibalas tombol, dan membacanya kembali", async () => {
    buatPesan.mockResolvedValue({});
    const dasar = {
      from: "628000000002", wamid: "w1", timestamp: 1, mediaId: null, mediaUrl: null, mimeType: null,
      diteruskan: false, phoneNumberId: null,
    };
    await simpanPesanWhatsApp("a", "e1", { ...dasar, tipe: "tombol", isi: "setujui:d1", konteksWamid: "wamid.kartu" }, waktu);
    await simpanPesanWhatsApp("a", "e2", { ...dasar, tipe: "tombol", isi: "setujui:d1" }, waktu);
    const [[satu], [dua]] = buatPesan.mock.calls as [{ tipe: "tombol"; mediaUrl: string | null }][];
    expect(satu.mediaUrl).toBe("konteks-wa:wamid.kartu");
    expect(dua.mediaUrl).toBeNull();
    expect(konteksTombol(satu)).toBe("wamid.kartu");
    expect(konteksTombol(dua)).toBeNull();
    expect(konteksTombol({ tipe: "foto", mediaUrl: "konteks-wa:x" })).toBeNull();
  });

  it("menyimpan penanda diteruskan di media_url tanpa menghilangkan rujukan media", async () => {
    buatPesan.mockResolvedValue({});
    const dasar = {
      from: "628000000002", wamid: "w1", timestamp: 1, mimeType: null, phoneNumberId: null, mediaId: null,
    };
    await simpanPesanWhatsApp("a", "e1", { ...dasar, tipe: "teks", isi: "Ya", mediaUrl: null, diteruskan: true }, waktu);
    await simpanPesanWhatsApp("a", "e2", { ...dasar, tipe: "suara", isi: null, mediaUrl: "meta-media:m1", diteruskan: true }, waktu);
    await simpanPesanWhatsApp("a", "e3", { ...dasar, tipe: "teks", isi: "Ya", mediaUrl: null, diteruskan: false }, waktu);
    expect(buatPesan.mock.calls.map(([isi]) => isi.mediaUrl)).toEqual(["~diteruskan~", "~diteruskan~meta-media:m1", null]);
  });

  it("menandai teks ambigu bersama jumlah kartu dan membacanya kembali", async () => {
    ubahPesan.mockResolvedValue([1]);
    await tandaiAksiAmbigu("a", ["p1"], 3);
    expect(ubahPesan).toHaveBeenCalledExactlyOnceWith({ mediaUrl: "putusan-ambigu:3" }, expect.anything());
    expect(aksiSudahAmbigu({ tipe: "teks", mediaUrl: "putusan-ambigu:3" })).toBe(3);
    expect(aksiSudahAmbigu({ tipe: "teks", mediaUrl: "putusan-ambigu:1" })).toBeNull();
    expect(aksiSudahAmbigu({ tipe: "teks", mediaUrl: "putusan-ditunda" })).toBeNull();
    expect(aksiSudahAmbigu({ tipe: "suara", mediaUrl: "putusan-ambigu:3" })).toBeNull();
  });

  it("menghitung semua kartu menunggu nomor pengirim, bukan hanya yang terbaru", async () => {
    const isi = { tipe: "teks", isi: "ya", mediaUrl: null, waMessageId: null, diterimaPada: waktu };
    kueri.mockResolvedValue([
      { ...isi, id: "p1", eventId: "e1", accountId: "a", nomorWa: "628000000001", percobaan: 1,
        draftId: "draf-b", drafDibuatPada: waktu, pertanyaan: [], jumlahMenunggu: 2 },
    ]);
    expect(await klaimPesanMasuk()).toMatchObject([{ drafAktif: { id: "draf-b", jumlahMenunggu: 2 } }]);
    const [sql] = kueri.mock.calls[0] as [string];
    expect(sql).toContain("COUNT(*) OVER () AS jumlah");
    expect(sql).toContain("status = 'menunggu'");
  });

  it("mengelompokkan per akun dan nomor pengirim, dengan draf aktif milik nomor itu saja", async () => {
    const isi = { tipe: "teks", isi: "pesanan", mediaUrl: null, waMessageId: null, diterimaPada: waktu };
    kueri.mockResolvedValue([
      { ...isi, id: "p1", eventId: "e1", accountId: "a", nomorWa: "628000000001", percobaan: 1,
        draftId: "draf-a", drafDibuatPada: waktu, pertanyaan: ["Jam berapa?"] },
      { ...isi, id: "p2", eventId: "e2", accountId: "a", nomorWa: "628000000002", percobaan: 1,
        draftId: null, drafDibuatPada: null, pertanyaan: null },
      { ...isi, id: "p3", eventId: "e3", accountId: "a", nomorWa: "628000000002", percobaan: 1,
        draftId: null, drafDibuatPada: null, pertanyaan: null },
    ]);

    expect(await klaimPesanMasuk()).toMatchObject([
      { accountId: "a", nomorWa: "628000000001", drafAktif: { id: "draf-a" }, pesan: [{ id: "p1" }] },
      { accountId: "a", nomorWa: "628000000002", drafAktif: null, pesan: [{ id: "p2" }, { id: "p3" }] },
    ]);
    const [sql] = kueri.mock.calls[0] as [string];
    // Balasan ke pengirim; pesan lama tanpa nomor dianggap dari nomor utama.
    expect(sql).toContain("COALESCE(pesan.nomor_pengirim, akun.nomor_wa) AS nomor_balas");
    expect(sql).toContain("akun.nomor_balas AS \"nomorWa\"");
    // Draf aktif hanya draf yang kartunya dikirim ke nomor pengirim; draf web (nomor_wa null) tidak.
    expect(sql).toContain("AND nomor_wa = pengirim.nomor_balas\n");
    expect(sql).not.toContain("nomor_wa IS NULL");
    expect(sql).toContain("akun.nomor_balas = pesan.nomor_balas");
  });

  it("menyimpan hasil banyak akun dalam satu kueri dengan kunci akun dan percobaan", async () => {
    const hasil = [
      { accountId: "a", id: "p1", percobaan: 3, hasil: "galat" },
      { accountId: "b", id: "p2", percobaan: 1, hasil: "selesai" },
    ] as const;
    await simpanHasilSapuan([...hasil]);
    expect(kueri).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('pesan.account_id = catatan."accountId"'),
      { bind: { hasil: JSON.stringify(hasil), maks: 3 } },
    );
  });
});
