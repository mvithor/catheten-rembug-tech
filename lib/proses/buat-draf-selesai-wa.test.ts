// Kartu "selesai" lewat jalur WhatsApp lengkap: AI tiruan, program memilih sasaran dan membalas.
import { Op } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ekstraksi, MENU, pesanan } from "@/lib/periksa/contoh";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { buatDrafDariWhatsApp } from "./buat-draf";

const { kueri, ekstrak, transaksi, transaction, kirimKartu, kirimTeks } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    menu: { findAll: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn(), findOne: vi.fn() },
    pembayaran: { findAll: vi.fn() },
    draf: { create: vi.fn(), update: vi.fn(), findOne: vi.fn(), findAll: vi.fn() },
    pesanMasuk: { update: vi.fn(), findAll: vi.fn() },
    panggilanAi: { create: vi.fn() },
  },
  ekstrak: vi.fn(), transaksi: vi.fn(), transaction: { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } },
  kirimKartu: vi.fn(), kirimTeks: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun: () => kueri }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimKartu, kirimTeks, unduhMedia: vi.fn() }),
}));

// Minggu, 6 Des 2026, 18.00 WIB.
const SEKARANG = new Date("2026-12-06T18:00:00+07:00");
const kelompok = (isi: string): KelompokPesan => ({
  accountId: "akun-a", nomorWa: "628000000000", drafAktif: null,
  pesan: [{ id: "p0", eventId: "e0", waMessageId: "wamid0", tipe: "teks", isi, mediaUrl: null, diterimaPada: SEKARANG, percobaan: 1 }],
});
const catatan = { model: "model-uji", latensiMs: 1, tokenMasuk: 1, tokenKeluar: 1, percobaan: 1, galat: null };
const model = <T extends object>(data: T) => ({ get: () => data, getDataValue: (kolom: keyof T) => data[kolom] });
const baris = (id: string, nama: string, tanggal: string, status = "aktif") =>
  model({ ...pesanan(id, nama, tanggal), status, cara: "diantar", alamat: null, pelanggan: null });

function dibaca(nama: string | null, ubahan: Parameters<typeof ekstraksi>[0] = {}) {
  ekstrak.mockResolvedValue({ ...catatan, berhasil: true,
    data: ekstraksi({ intent: "selesai", pelanggan: { nama, bukti: nama }, ...ubahan }) });
}
const balasan = () => kirimTeks.mock.calls.map(([, teks]) => teks);

beforeEach(() => {
  vi.resetAllMocks();
  transaksi.mockImplementation((lakukan) => lakukan(transaction));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  kueri.pesanan.findAll.mockResolvedValue([]);
  kueri.pembayaran.findAll.mockResolvedValue([]);
  kueri.draf.findAll.mockResolvedValue([]);
  kueri.draf.create.mockResolvedValue(model({ id: "draf-1", updatedAt: SEKARANG }));
  kirimKartu.mockResolvedValue({ ok: true, wamid: "wamid.kartu" });
  kirimTeks.mockResolvedValue({ ok: true });
});

describe("kartu selesai dari WhatsApp", () => {
  it("nama ada: satu draf selesai dan kartu tanpa tombol Ubah, berisi menu dan sisa tagihan", async () => {
    kueri.pesanan.findAll.mockResolvedValue([baris("rina", "Bu Rina", "2026-12-06"), baris("budi", "Pak Budi", "2026-12-06")]);
    kueri.pembayaran.findAll.mockResolvedValue([{ orderId: "rina", dibayar: "100000" }]);
    dibaca("bu rina");
    await buatDrafDariWhatsApp(kelompok("pesanan bu rina sudah diantar"), SEKARANG);
    expect(kueri.draf.create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ jenis: "selesai", orderId: "rina", status: "menunggu" }), expect.anything());
    const [nomor, teks, draftId, kunci, opsi] = kirimKartu.mock.calls[0];
    expect([nomor, draftId, kunci, opsi]).toEqual(["628000000000", "draf-1", "kartu:p0", { bolehUbah: false }]);
    expect(teks.split("\n")).toMatchInlineSnapshot(`
      [
        "*PERLU DICEK · Tandai selesai*",
        "",
        "*Bu Rina* · *Minggu, 6 Des*",
        "Snack Box × *20 box*",
        "Diantar, jam *11.00*",
        "",
        "Sisa tagihan *Rp140.000*",
        "",
        "Setelah selesai, pesanan tidak bisa diubah. Pembayaran tetap bisa dicatat.",
        "",
        "_Periksa, lalu ketuk tombol._",
      ]
    `);
    // Sasaran selesai dicari di pesanan aktif dan selesai, 14 hari ke belakang.
    expect(kueri.pesanan.findAll).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: { [Op.in]: ["aktif", "selesai"] }, tanggalKirim: { [Op.gte]: "2026-11-22" } },
    }));
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it("nama tidak ada atau ganda: dijawab tanpa kartu", async () => {
    kueri.pesanan.findAll.mockResolvedValue([baris("r5", "Bu Rina", "2026-12-05"), baris("r6", "Bu Rina", "2026-12-06")]);
    dibaca("Pak Zulkifli");
    await buatDrafDariWhatsApp(kelompok("Pak Zulkifli sudah ambil"), SEKARANG);
    dibaca("bu rina");
    await buatDrafDariWhatsApp(kelompok("bu rina sudah ambil"), SEKARANG);
    expect(balasan()[0]).toMatchInlineSnapshot(`
      "*TIDAK DIPROSES · Pesanan tidak ditemukan*
      Tidak ada pesanan aktif atas nama *Pak Zulkifli* sampai hari ini."
    `);
    expect(balasan()[1].split("\n")[0]).toMatchInlineSnapshot(`"*PERLU JAWABAN · Pesanan yang mana*"`);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimKartu).not.toHaveBeenCalled();
  });

  it("'yang minggu sudah dikirim semua': daftar, tidak ada kartu sekaligus", async () => {
    kueri.pesanan.findAll.mockResolvedValue([baris("r6", "Bu Rina", "2026-12-06"), baris("b6", "Pak Budi", "2026-12-06")]);
    dibaca(null, { kirim: { ...ekstraksi().kirim, frasa_tanggal: "minggu" } });
    await buatDrafDariWhatsApp(kelompok("yang minggu sudah dikirim semua"), SEKARANG);
    expect(balasan()[0].split("\n")).toMatchInlineSnapshot(`
      [
        "*PERLU JAWABAN · Pesanan yang mana*",
        "Ada 2 pesanan aktif untuk Minggu, 6 Des:",
        "",
        "• Bu Rina (Minggu, 6 Des, jam 11.00, Snack Box 20)",
        "• Pak Budi (Minggu, 6 Des, jam 11.00, Snack Box 20)",
        "",
        "_Tandai satu per satu dengan nama pelanggan, misalnya “pesanan Bu Rina sudah diantar”._",
      ]
    `);
    expect(kueri.draf.create).not.toHaveBeenCalled();
  });
});

describe("sasaran kartu lain", () => {
  it.each([
    ["info_bayar", { [Op.in]: ["aktif", "selesai"] }],
    ["ubah", "aktif"],
    ["batal", "aktif"],
  ] as const)("%s mencari pesanan berstatus %o", async (intent, status) => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data: ekstraksi({ intent,
      pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" },
      ...(intent === "info_bayar" ? { bayar: { status: "dp", nominal: 100000, bukti: "100rb" } } : {}),
    }) });
    await buatDrafDariWhatsApp(kelompok(`Bu Rina ${intent} 100rb`), SEKARANG);
    const where = kueri.pesanan.findAll.mock.calls.map(([opsi]) => opsi.where.status);
    // Pencarian sasaran memakai status ini; kueri tambahan "sudah selesai" hanya dipakai bila sasaran tidak ada.
    expect(where).toContainEqual(status);
  });
});

describe("butir 3: info bayar WhatsApp untuk pesanan selesai yang sudah lewat", () => {
  /** Meniru WHERE status dan tanggal pada kueri pesanan. */
  function dataPesanan(daftar: ReturnType<typeof baris>[]) {
    kueri.pesanan.findAll.mockImplementation(({ where }) => daftar.filter((satu) => {
      const { status, tanggalKirim } = satu.get();
      const syarat = where.status;
      const statusCocok = typeof syarat === "string" ? syarat === status : syarat[Op.in].includes(status);
      return statusCocok && tanggalKirim >= where.tanggalKirim[Op.gte];
    }));
  }

  it("info bayar menemukan pesanan selesai 5 hari lalu, termasuk bila tanggalnya disebut; ubah tidak", async () => {
    dataPesanan([baris("rina", "Bu Rina", "2026-12-01", "selesai"), baris("lama", "Bu Rina", "2026-11-15", "selesai")]);
    for (const [isi, tanggal] of [["Bu Rina transfer 100rb", null], ["Bu Rina yang tanggal 1 transfer 100rb", "2026-12-01"]] as const) {
      ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: ekstraksi({ intent: "info_bayar",
        pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" }, bayar: { status: "dp", nominal: 100000, bukti: "100rb" },
        kirim: { ...ekstraksi().kirim, tanggal, frasa_tanggal: tanggal ? "tanggal 1" : null, bukti: tanggal ? "tanggal 1" : null },
      }) });
      await buatDrafDariWhatsApp({ ...kelompok(isi), pesan: [{ ...kelompok(isi).pesan[0], id: isi }] }, SEKARANG);
    }
    expect(kueri.draf.create.mock.calls.map(([isi]) => [isi.jenis, isi.orderId])).toEqual([["info_bayar", "rina"], ["info_bayar", "rina"]]);
    expect(kueri.draf.create.mock.calls[1][0].pemeriksaan).not.toContainEqual(expect.objectContaining({ pesan: "Tanggal sudah lewat." }));
    expect(kirimKartu.mock.calls[0][1]).toContain("Pembayaran");

    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: ekstraksi({ intent: "ubah",
      pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" }, kirim: { ...ekstraksi().kirim, jam: "11:00", bukti: "jam 11" } }) });
    await buatDrafDariWhatsApp(kelompok("Bu Rina jam 11"), SEKARANG);
    expect(balasan()).toMatchInlineSnapshot(`
      [
        "*TIDAK DIPROSES · Pesanan sudah selesai*
      Pesanan *Bu Rina* (*Selasa, 1 Des*) sudah selesai, jadi tidak bisa diubah.

      _Pembayaran masih bisa dicatat._",
      ]
    `);
    expect(kueri.draf.create).toHaveBeenCalledTimes(2);
  });
});
