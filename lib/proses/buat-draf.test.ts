import { TEKS_JUDUL_TANYA } from "@/lib/wa/teks";
import { Op } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "@/lib/periksa/contoh";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { TEKS_BUKAN_PESANAN, TEKS_KARTU_TANPA_PERUBAHAN } from "@/lib/wa/teks";
import { pesanAngkaBelumDipakai } from "@/lib/periksa/batas";
import { TEKS_TANYA_KOSONG } from "@/lib/wa/teks-jawab";
import { buatDrafDariWeb, buatDrafDariWhatsApp } from "./buat-draf";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, ekstrak, transaksi, transaction, kirimKartu, kirimTeks, unduhMedia } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    menu: { findAll: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn(), findOne: vi.fn() },
    pembayaran: { findAll: vi.fn() },
    draf: { create: vi.fn(), update: vi.fn(), findOne: vi.fn(), findAll: vi.fn() },
    pesanMasuk: { update: vi.fn(), findAll: vi.fn(), findOne: vi.fn() },
    panggilanAi: { create: vi.fn() },
  },
  ekstrak: vi.fn(), transaksi: vi.fn(), transaction: { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } },
  kirimKartu: vi.fn(), kirimTeks: vi.fn(), unduhMedia: vi.fn(),
}));
const { cariJawaban, buatTautanMasuk } = vi.hoisted(() => ({ cariJawaban: vi.fn(), buatTautanMasuk: vi.fn() }));
vi.mock("@/lib/layanan/tanya", () => ({ cariJawaban }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));

vi.mock("@/lib/db", () => ({ getDb: () => ({ sequelize: { transaction: transaksi } }), kueriAkun: () => kueri }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimKartu, kirimTeks, unduhMedia }),
}));

const milikUji: KelompokPesan = {
  accountId: "akun-a",
  nomorWa: "628000000000",
  drafAktif: null,
  pesan: ["Untuk Bu Uji, 25 Snack Box.", "Kirim 8 Des, DP Rp50.000."].map((isi, i) => ({
    id: `p${i}`, eventId: `event${i}`, waMessageId: `wamid${i}`, tipe: "teks", isi,
    mediaUrl: null, diterimaPada: SEKARANG, percobaan: 1,
  })),
};
const catatan = { model: "model-uji", latensiMs: 12, tokenMasuk: 10, tokenKeluar: 20, percobaan: 1 };
const data = ekstraksi({
  pelanggan: { nama: "Bu Uji", bukti: "Bu Uji" },
  item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 Snack Box" })],
  kirim: kirim({ tanggal: "2026-12-08", bukti: "8 Des" }),
  bayar: { status: "dp", nominal: 50000, bukti: "DP Rp50.000" },
});
const model = <T extends object>(data: T) => ({ get: () => data, getDataValue: (kolom: keyof T) => data[kolom] });

beforeEach(() => {
  vi.resetAllMocks();
  transaksi.mockImplementation((lakukan) => lakukan(transaction));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  kueri.pelanggan.findAll.mockResolvedValue([]);
  kueri.pesanan.findAll.mockResolvedValue([]);
  kueri.pembayaran.findAll.mockResolvedValue([]);
  kueri.draf.findAll.mockResolvedValue([]);
  kueri.pesanMasuk.findAll.mockResolvedValue([]);
  ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data, galat: null });
  kueri.draf.create.mockResolvedValue(model({ id: "draf-1", updatedAt: SEKARANG }));
  kirimKartu.mockResolvedValue({ ok: true, wamid: "wamid.kartu" });
  kirimTeks.mockResolvedValue({ ok: true });
});

describe("buat draf WhatsApp", () => {
  it("K1 menerapkan U1 walau ada draf menunggu dan memuat pembayaran sekali untuk semua sasaran", async () => {
    const aktif = ekstraksi({ pelanggan: { nama: "Bu Uji", bukti: "Bu Uji" } });
    kueri.draf.findOne.mockResolvedValue(model({ id: "draf-selain-rina", status: "menunggu", jenis: "pesanan_baru", data: aktif, pertanyaan: [] }));
    const lama = { ...pesanan("sasaran", "Bu Rina", "2026-12-06"), jamKirim: "10:00",
      item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }], total: 700000 };
    kueri.pesanan.findAll.mockResolvedValue([model(lama), model({ ...lama, id: "lain", namaTampil: "Desi" })]);
    kueri.pembayaran.findAll.mockResolvedValue([{ orderId: "sasaran", dibayar: "500000" }]);
    const data = ekstraksi({ pelanggan: { nama: "Rina", bukti: "Rina" },
      item: [item({ menu: "Paket A", jumlah: 25, bukti: "Paket A 25" })],
      kirim: kirim({ tanggal: "2026-12-06", frasa_tanggal: "Minggu", jam: "10:00", bukti: "Minggu jam 10" }),
      bayar: { status: "dp", nominal: 500000, bukti: "DP 500rb" },
    });
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0],
      isi: "Rina pesan Paket A 25 box Minggu jam 10, DP 500rb" }] }, SEKARANG, "draf-selain-rina");
    expect(kueri.pembayaran.findAll).toHaveBeenCalledTimes(1);
    expect(kueri.draf.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ jenis: "ubah", orderId: "sasaran",
      data: expect.objectContaining({ bayar: expect.objectContaining({ nominal: 500000, kumulatif: true }) }) }), { transaction });
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, expect.stringContaining("Paket A: ~20~ → *25 box*"), "draf-1", "kartu:p0");
    expect(kirimKartu.mock.calls[0][1]).toContain("DP sudah tercatat.");
  });

  it("U3 dan U5 membalas perubahan kosong dan sasaran fiktif tanpa menulis draf", async () => {
    kueri.pesanan.findAll.mockResolvedValue([model(pesanan("sasaran", "Bu Rina", "2026-12-06"))]);
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: ekstraksi({ intent: "ubah",
      pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" }, item: [item({ menu: "Snack Box", jumlah: 20, bukti: "Snack Box 20" })],
    }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], isi: "Ubah Bu Rina jadi Snack Box 20" }] }, SEKARANG);
    for (const intent of ["batal", "ubah", "info_bayar"] as const) {
      ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: ekstraksi({ intent,
        pelanggan: { nama: "Pak Zulkifli", bukti: "Pak Zulkifli" },
      }) });
      await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], id: intent, isi: `${intent} Pak Zulkifli` }] }, SEKARANG);
    }
    expect(kirimTeks.mock.calls.map(([, pesan]) => pesan)).toEqual([
      "*TIDAK ADA YANG BERUBAH*\nTidak ada yang berubah pada pesanan.",
      ...Array(3).fill("*TIDAK DIPROSES · Pesanan tidak ditemukan*\nTidak ada pesanan aktif atas nama *Pak Zulkifli*."),
    ]);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimKartu).not.toHaveBeenCalled();
  });

  it("U10 mengoreksi kartu tanpa pertanyaan, lalu membuka kartu baru untuk nama lain atau pesanan lengkap", async () => {
    const lama = { ...data, item: [{ ...data.item[0], jumlah: 20, bukti: "20 Snack Box" }],
      kirim: kirim({ tanggal: "2026-12-08", jam: "10:00", cara: "diambil", bukti: "8 Des jam 10 ambil sendiri" }) };
    const aktif = { id: "lama", jenis: "pesanan_baru", status: "menunggu", data: lama, pertanyaan: [], orderId: null };
    kueri.draf.findOne.mockImplementation(() => model(aktif));
    kueri.draf.update.mockImplementation((patch) => Object.assign(aktif, patch));
    kueri.pesanMasuk.findAll.mockResolvedValue(milikUji.pesan.map((p, i) => model({ ...p, isi: i === 0
      ? "Bu Uji 20 Snack Box" : "8 Des jam 10 ambil sendiri, DP Rp50.000" })));

    async function kirimJawaban(isi: string, data: ReturnType<typeof ekstraksi>) {
      ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data });
      await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], id: isi, isi }] }, SEKARANG, aktif.id);
    }
    await kirimJawaban("bukan 20, 25", ekstraksi({ intent: "ubah", item: [item({ jumlah: 25, bukti: "bukan 20, 25" })] }));
    expect(aktif.data.item[0].jumlah).toBe(25);
    await kirimJawaban("jamnya ganti 11", ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "11:00", bukti: "jamnya ganti 11" }) }));
    expect(aktif.data.kirim.jam).toBe("11:00");
    await kirimJawaban("revisi jadi 35 porsi", ekstraksi({ intent: "ubah",
      item: [item({ teks: "35 porsi", jumlah: 35, bukti: "35 porsi" })] }));
    expect(aktif.data.item).toMatchObject([{ menu: "Snack Box", jumlah: 35 }]);
    expect(kirimKartu.mock.calls.map(([, , id]) => id)).toEqual(["lama", "lama", "lama"]);
    expect(ekstrak.mock.calls[0][1].drafAktif.pertanyaan).toEqual([]);
    expect(kueri.draf.findOne.mock.calls[0][0].where.nomorWa).toBe(milikUji.nomorWa);

    await kirimJawaban("Atas nama Desi", ekstraksi({ menjawab_draf: true, pelanggan: { nama: "Desi", bukti: "Desi" } }));
    await kirimJawaban("Bu Uji pesan 30 Snack Box 9 Des", ekstraksi({ ...lama, menjawab_draf: true,
      item: [item({ menu: "Snack Box", jumlah: 30, bukti: "30 Snack Box" })],
      kirim: kirim({ tanggal: "2026-12-09", bukti: "9 Des" }),
    }));
    expect(kueri.draf.create.mock.calls.map(([draf]) => [draf.jenis, draf.data.pelanggan.nama])).toEqual([
      ["pesanan_baru", "Desi"], ["pesanan_baru", "Bu Uji"],
    ]);
    expect(aktif.data.item[0].jumlah).toBe(35);
  });

  it("S2 koreksi yang kalah balapan dengan Setujui dibalas sebagai kartu yang sudah tersimpan", async () => {
    const aktif = { id: "draf-rina", status: "menunggu", jenis: "pesanan_baru", data, pertanyaan: [], orderId: null };
    kueri.draf.findOne.mockResolvedValueOnce(model(aktif)).mockResolvedValueOnce(model({
      ...aktif, status: "disetujui", orderId: "pesanan-rina", disetujuiPada: SEKARANG, updatedAt: SEKARANG,
    }));
    kueri.pesanan.findOne.mockResolvedValue(model({ namaTampil: "Bu Uji" }));
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk?t=uji");
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true,
      data: ekstraksi({ intent: "ubah", item: [item({ jumlah: 30, bukti: "jadi 30" })] }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], isi: "jadi 30" }] }, SEKARANG, aktif.id);
    expect(kueri.draf.findOne).toHaveBeenLastCalledWith(expect.objectContaining({ lock: transaction.LOCK.UPDATE }));
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kirimKartu).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa,
      expect.stringContaining("*SUDAH TERSIMPAN · Pesanan Bu Uji*"), "koreksi-kartu-lama:p0");
  });

  it("memeriksa bukti dari semua pesan, menautkan pesan, dan menyimpan ID kartu", async () => {
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(ekstrak).toHaveBeenCalledExactlyOnceWith(
      { teks: milikUji.pesan.map(({ isi }) => isi).join("\n") },
      expect.objectContaining({ menu: MENU, sekarang: SEKARANG }),
    );
    expect(kueri.draf.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      orderId: null,
      jenis: "pesanan_baru",
      pemeriksaan: expect.not.arrayContaining([expect.objectContaining({ pesan: "Isian ini tidak ditemukan di pesan." })]),
    }), { transaction });
    expect(kueri.pesanMasuk.update).toHaveBeenCalledTimes(1);
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      draftId: "draf-1", berhasil: true, tokenMasuk: 10,
    }), { transaction });
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa,
      expect.stringContaining("Snack Box × *25 box*"), "draf-1", expect.any(String));
    // Postgres menyimpan mikrodetik; syarat versi harus rentang satu milidetik, bukan kesamaan persis.
    expect(kueri.draf.update).toHaveBeenCalledExactlyOnceWith({ kartuWaId: "wamid.kartu" }, {
      where: {
        id: "draf-1", status: "menunggu",
        updatedAt: { [Op.gte]: SEKARANG, [Op.lt]: new Date(SEKARANG.getTime() + 1) },
      },
    });
  });

  it("membawa angka tertinggal antarbalasan WA dan menghapusnya setelah koreksi angka", async () => {
    const isiAwal = "Bu Uji pesan 25 box Snack Box. Ada 150 box. Jumat 11 Des, DP Rp50.000.";
    const aktif = {
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, pertanyaan: [], pemeriksaan: [],
      data: { ...data, item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 box Snack Box" })],
        kirim: kirim({ tanggal: "2026-12-11", bukti: "Jumat 11 Des" }) },
    };
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: aktif.data });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], isi: isiAwal }] }, SEKARANG);
    Object.assign(aktif, kueri.draf.create.mock.calls[0][0]);
    const gagal = "Belum dipakai dari pesan: 150 box. Periksa sebelum setuju.";
    expect(pesanAngkaBelumDipakai(aktif.pemeriksaan)).toBe(gagal);
    expect(kirimKartu.mock.lastCall?.[1]).toContain(gagal);

    kueri.draf.findOne.mockImplementation(() => model(aktif));
    kueri.draf.update.mockImplementation((ubah) => Object.assign(aktif, ubah));
    const pesanRangkaian = [{ ...milikUji.pesan[0], isi: isiAwal }];
    kueri.pesanMasuk.findAll.mockImplementation(() => pesanRangkaian.map(model));
    async function balas(isi: string, jawaban: ReturnType<typeof ekstraksi>) {
      ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: jawaban });
      const pesan = { ...milikUji.pesan[0], id: `balasan-${pesanRangkaian.length}`, isi };
      await buatDrafDariWhatsApp({ ...milikUji, pesan: [pesan] }, SEKARANG, aktif.id);
      pesanRangkaian.push(pesan);
    }

    await balas("Jamnya 11", ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "11:00", bukti: "Jamnya 11" }) }));
    expect(pesanAngkaBelumDipakai(aktif.pemeriksaan)).toBe(gagal);
    await balas("Bukan 150 box, jadinya 30 box", ekstraksi({ menjawab_draf: true,
      item: [item({ jumlah: 30, bukti: "jadinya 30 box" })] }));
    expect(pesanAngkaBelumDipakai(aktif.pemeriksaan)).toBeUndefined();
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Snack Box × *30 box*");
    await balas("Revisi jadi 35 box", ekstraksi({ menjawab_draf: true, item: [item({ jumlah: 35, bukti: "35 box" })] }));
    expect(pesanAngkaBelumDipakai(aktif.pemeriksaan)).toBeUndefined();
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Snack Box × *35 box*");
    expect(kueri.draf.create).toHaveBeenCalledOnce();
  });

  it("mengisi pesanan sasaran tunggal dari nama lain pelanggan", async () => {
    kueri.pesanan.findAll.mockResolvedValue([
      model({ ...pesanan("sasaran", "Nama Pelanggan", "2026-12-08"), pelanggan: { nama: "Nama Pelanggan", namaLain: ["Bu Uji"] } }),
    ]);
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: { ...data, intent: "batal" } });
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kueri.draf.create).toHaveBeenCalledWith(expect.objectContaining({ orderId: "sasaran" }), { transaction });
    expect(kueri.pesanan.findAll).toHaveBeenCalledTimes(1);
  });

  it("membalas bukan pesanan tanpa membuat draf", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ intent: "bukan_pesanan" }) });
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledWith(milikUji.nomorWa, TEKS_BUKAN_PESANAN, expect.any(String));
  });

  it("menyerahkan kegagalan ekstraksi ke penyapu termasuk pada percobaan terakhir", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: false, galat: "api_gagal", data: null });
    await expect(buatDrafDariWhatsApp(milikUji, SEKARANG)).rejects.toThrow();
    expect(kirimTeks).not.toHaveBeenCalled();
    await expect(buatDrafDariWhatsApp({
      ...milikUji, pesan: milikUji.pesan.map((pesan) => ({ ...pesan, percobaan: 3 })),
    }, SEKARANG)).rejects.toThrow();
    expect(kirimTeks).not.toHaveBeenCalled();
    expect(kueri.draf.create).not.toHaveBeenCalled();
  });

  it("mengulang pengiriman kartu dari draf tertaut tanpa ekstraksi atau draf baru", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", data, jenis: "pesanan_baru", status: "menunggu", pemeriksaan: [], kartuWaId: null,
    }));
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: milikUji.pesan.map((pesan) => ({ ...pesan, draftId: "draf-1" })),
    }, SEKARANG);
    expect(ekstrak).not.toHaveBeenCalled();
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimKartu).toHaveBeenCalledTimes(1);
  });

  it("pemulihan kartu juga mengirim teks tanya sekali dengan kunci yang sama", async () => {
    const dataTanya = { ...data, kirim: { ...data.kirim, cara: "diantar" as const } };
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", data: dataTanya, jenis: "pesanan_baru", status: "menunggu", pemeriksaan: [], kartuWaId: null,
    }));
    kueri.pesanMasuk.findAll.mockResolvedValue(milikUji.pesan.map(model));
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: milikUji.pesan.map((pesan) => ({ ...pesan, draftId: "draf-1" })),
    }, SEKARANG);
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, expect.any(String), "draf-1", "kartu:p0");
    expect(kirimTeks.mock.calls.map((panggil) => panggil[2])).toEqual(["tanya-judul:p0", "tanya:p0"]);
  });

  it("pemulihan kartu untuk jawaban yang digabung tidak mengirim teks tanya", async () => {
    const dataTanya = { ...data, kirim: { ...data.kirim, cara: "diantar" as const } };
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", data: dataTanya, jenis: "pesanan_baru", status: "menunggu", pemeriksaan: [], kartuWaId: null,
    }));
    kueri.pesanMasuk.findAll.mockResolvedValue(milikUji.pesan.map(model));
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: [{ ...milikUji.pesan[0], id: "jawaban", draftId: "draf-1" }],
    }, SEKARANG);
    expect(kirimKartu).toHaveBeenCalledTimes(1);
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it("menggabungkan jawaban jam memakai bukti dari pesan lama dan mengganti kartu", async () => {
    const pertanyaan = ["Jam berapa?"];
    const aktif = { id: "draf-1", jenis: "pesanan_baru", status: "menunggu", data, pertanyaan };
    kueri.draf.findOne.mockResolvedValue(model(aktif));
    kueri.pesanMasuk.findAll.mockResolvedValue(milikUji.pesan.map(model));
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({
      menjawab_draf: true, kirim: kirim({ jam: "15:30", bukti: "jam 15.30" }),
    }) });
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: [{ ...milikUji.pesan[0], id: "jawaban", isi: "jam 15.30" }],
    }, SEKARANG, aktif.id);
    expect(ekstrak).toHaveBeenCalledWith({ teks: "jam 15.30" }, expect.objectContaining({
      drafAktif: { data, pertanyaan },
    }));
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ kirim: expect.objectContaining({ jam: "15:30", tanggal: "2026-12-08" }) }),
      kartuWaId: null,
    }), expect.objectContaining({ transaction }));
    expect(kirimKartu).toHaveBeenCalledWith(milikUji.nomorWa, expect.stringContaining("jam *15.30*"), aktif.id, "kartu:jawaban");
  });

  it.each([
    { cara: "diambil", pertanyaanBaru: [], kolomGagal: [] },
    { cara: "diantar", pertanyaanBaru: ["Diantar ke alamat mana?"], kolomGagal: ["kirim.alamat"] },
  ] as const)("memeriksa ulang draf setelah pemilik menjawab $cara", async ({ cara, pertanyaanBaru, kolomGagal }) => {
    const dataLama = { ...data, kirim: { ...data.kirim, jam: "15:30", bukti: "8 Des jam 15.30" } };
    const pertanyaan = ["Diantar atau diambil?"];
    const aktif = { id: "draf-1", jenis: "pesanan_baru", status: "menunggu", data: dataLama, pertanyaan };
    kueri.draf.findOne.mockResolvedValue(model(aktif));
    kueri.pesanMasuk.findAll.mockResolvedValue([
      model(milikUji.pesan[0]),
      model({ ...milikUji.pesan[1], isi: "8 Des jam 15.30, DP Rp50.000." }),
    ]);
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data: ekstraksi({
      menjawab_draf: true, kirim: kirim({ cara, bukti: cara }),
    }) });

    await buatDrafDariWhatsApp({
      ...milikUji, pesan: [{ ...milikUji.pesan[0], id: "jawaban", isi: cara }],
    }, SEKARANG, aktif.id);

    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.draf.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        kirim: expect.objectContaining({ cara, alamat: null, tanggal: "2026-12-08", jam: "15:30" }),
        pertanyaan: pertanyaanBaru,
      }),
      pertanyaan: pertanyaanBaru,
    }), expect.objectContaining({ transaction }));
    const [perubahan] = kueri.draf.update.mock.calls[0];
    const pemeriksaan: { kolom: string; lulus: boolean }[] = perubahan.pemeriksaan;
    expect(pemeriksaan.filter(({ lulus }) => !lulus).map(({ kolom }) => kolom)).toEqual(kolomGagal);
  });

  it("mengirim audio ke ekstraktor dan menyimpan transkrip dengan tautan draf", async () => {
    const dataAudio = new Uint8Array([1, 2, 3]);
    const transkrip = milikUji.pesan.map(({ isi }) => isi).join("\n");
    unduhMedia.mockResolvedValue({ ok: true, data: dataAudio, mimeType: "audio/ogg; codecs=opus" });
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, data: { ...data, transkrip }, galat: null });
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: [{ ...milikUji.pesan[0], tipe: "suara", isi: null }],
    }, SEKARANG);
    expect(unduhMedia).toHaveBeenCalledWith({ wamid: "wamid0", mediaUrl: null });
    expect(ekstrak).toHaveBeenCalledWith({
      teks: "", berkas: [{ data: dataAudio, mimeType: "audio/ogg; codecs=opus" }],
    }, expect.any(Object));
    expect(kueri.pesanMasuk.update).toHaveBeenCalledWith({ transkrip }, { where: { id: "p0" }, transaction });
    expect(kirimKartu).toHaveBeenCalledWith(milikUji.nomorWa, expect.stringContaining("Snack Box × *25 box*"), "draf-1", "kartu:p0");
  });

  it("mengirim judul lalu teks tanya ke nomor pemilik setelah kartu draf baru", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: { ...data, kirim: { ...data.kirim, cara: "diantar" } } });
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kirimKartu.mock.invocationCallOrder[0]).toBeLessThan(kirimTeks.mock.invocationCallOrder[0]);
    expect(kirimTeks.mock.calls).toEqual([
      [milikUji.nomorWa, TEKS_JUDUL_TANYA, "tanya-judul:p0"],
      [milikUji.nomorWa, "Bu Uji, terima kasih pesanannya: Snack Box 25 box untuk Selasa, 8 Des.\n"
        + "Boleh minta alamat lengkap pengirimannya dan jam berapa paling pas diantar?", "tanya:p0"],
    ]);
  });

  it("gagal kirim teks tanya tidak melempar dan tidak membatalkan kartu", async () => {
    const galat = vi.spyOn(console, "error").mockImplementation(() => {});
    kirimTeks.mockResolvedValue({ ok: false });
    await expect(buatDrafDariWhatsApp(milikUji, SEKARANG)).resolves.toBeUndefined();
    expect(kirimTeks).toHaveBeenCalledTimes(1);
    expect(kueri.draf.update).toHaveBeenCalledWith({ kartuWaId: "wamid.kartu" }, expect.any(Object));
    expect(String(galat.mock.calls[0])).not.toContain(milikUji.nomorWa);
    galat.mockRestore();
  });

  it("memberi peringatan ganda dari draf menunggu lain dengan satu kueri draf", async () => {
    kueri.draf.findAll.mockResolvedValue([model({ id: "draf-lain", data })]);
    await buatDrafDariWhatsApp(milikUji, SEKARANG);
    expect(kueri.draf.findAll).toHaveBeenCalledTimes(1);
    expect(kirimKartu).toHaveBeenCalledWith(milikUji.nomorWa,
      expect.stringContaining("*Cek dulu*\n• *Mungkin ganda*. Mirip pesanan Bu Uji, Selasa, 8 Des, Snack Box 25 (menunggu dicek)."),
      "draf-1", "kartu:p0");
  });

  it("menggabungkan alamat dari jawaban pelanggan yang diteruskan ke draf yang sama, tanpa teks tanya", async () => {
    const dataLama = { ...data, kirim: { ...data.kirim, jam: "10:00", cara: "diantar" as const } };
    const pertanyaan = ["Diantar ke alamat mana?"];
    const aktif = { id: "draf-1", jenis: "pesanan_baru", status: "menunggu", data: dataLama, pertanyaan };
    kueri.draf.findOne.mockResolvedValue(model(aktif));
    kueri.draf.findAll.mockResolvedValue([model({ id: "draf-1", data: dataLama })]);
    kueri.pesanMasuk.findAll.mockResolvedValue(milikUji.pesan.map(model));
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({
      menjawab_draf: true, kirim: kirim({ alamat: "Jl. Contoh 12", bukti: "Jl. Contoh 12" }),
    }) });
    await buatDrafDariWhatsApp({
      ...milikUji, pesan: [{ ...milikUji.pesan[0], id: "jawaban", isi: "Alamatnya Jl. Contoh 12 ya" }],
    }, SEKARANG, aktif.id);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    const [perubahan, opsi] = kueri.draf.update.mock.calls[0];
    expect(opsi).toMatchObject({ where: { id: "draf-1" } });
    expect(perubahan.data.kirim).toMatchObject({ alamat: "Jl. Contoh 12", cara: "diantar", tanggal: "2026-12-08" });
    expect(perubahan.pemeriksaan).not.toContainEqual(expect.objectContaining({ kolom: "ganda" }));
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it.each([
    ["yang Senin", "2026-12-07", "Senin, 7 Des"],
    ["6 Des", "2026-12-06", "Minggu, 6 Des"],
    ["Minggu", "2026-12-06", "Minggu, 6 Des"],
  ])("balasan %s menyelesaikan konflik pada kartu pesanan yang sama tanpa panggilan AI kedua", async (isi, tanggal, label) => {
    const isiAwal = "Bu Uji pesan Snack Box 25 box. Kirim hari Minggu 7 Desember.";
    const awal = { ...milikUji.pesan[0], isi: isiAwal };
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: { ...data,
      kirim: kirim({ tanggal: "2026-12-07", bukti: "7 Desember" }), bayar: { ...data.bayar, bukti: null },
    } });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [awal] }, SEKARANG);
    const aktif = { id: "draf-1", ...kueri.draf.create.mock.calls[0][0] };
    const tanya = "Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?";
    expect(aktif.data.kirim.tanggal).toBeNull();
    expect(kirimKartu.mock.lastCall?.[1]).toContain(tanya);
    expect(kirimTeks.mock.lastCall?.[1]).toContain(tanya);

    kueri.draf.findOne.mockImplementation(() => model(aktif));
    kueri.draf.update.mockImplementation((ubah) => Object.assign(aktif, ubah));
    kueri.pesanMasuk.findAll.mockResolvedValue([model(awal)]);
    kirimTeks.mockClear();
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...awal, id: "jawaban", isi }] }, SEKARANG, aktif.id);
    expect(aktif.data.kirim.tanggal).toBe(tanggal);
    expect(aktif.pemeriksaan).toContainEqual({ kolom: "kirim.tanggal", lulus: true, pesan: "Tanggal sesuai." });
    expect(kirimKartu.mock.lastCall?.[1]).toContain(label);
    expect(kirimKartu.mock.lastCall?.[1]).not.toContain(tanya);
    expect(ekstrak).toHaveBeenCalledOnce();
    expect(kueri.draf.create).toHaveBeenCalledOnce();
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it("balasan tanggal pada perubahan mengisi tanggal baru tanpa mengganti pesanan sasaran", async () => {
    const lama = pesanan("sasaran", "Bu Uji", "2026-12-12");
    kueri.pesanan.findAll.mockResolvedValue([model(lama)]);
    const awal = { ...milikUji.pesan[0], isi: "Bu Uji yang tanggal 12 Des pindah ke lusa tgl 6." };
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, data: ekstraksi({
      intent: "ubah", pelanggan: data.pelanggan, kirim: kirim({ tanggal: "2026-12-06", bukti: "tgl 6" }),
    }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [awal] }, SEKARANG);
    const aktif = { id: "draf-1", ...kueri.draf.create.mock.calls[0][0] };
    expect(aktif.orderId).toBe(lama.id);
    expect(aktif.data.kirim.tanggal).toBeNull();
    kueri.draf.findOne.mockImplementation(() => model(aktif));
    kueri.draf.update.mockImplementation((ubah) => Object.assign(aktif, ubah));
    kueri.pesanMasuk.findAll.mockResolvedValue([model(awal)]);
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...awal, id: "jawaban", isi: "Minggu" }] }, SEKARANG, aktif.id);
    expect(aktif.orderId).toBe(lama.id);
    expect(aktif.data.kirim.tanggal).toBe("2026-12-06");
    expect(kirimKartu.mock.lastCall?.[1]).toContain("~Sabtu, 12 Des~ → *Minggu, 6 Des*");
    expect(ekstrak).toHaveBeenCalledOnce();
  });

  it("draf dari nomor tim menyimpan nomor itu dan mengirim kartu serta teks tanya ke nomor itu", async () => {
    const nomorTim = "628000000002";
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: { ...data, kirim: { ...data.kirim, cara: "diantar" } } });
    await buatDrafDariWhatsApp({ ...milikUji, nomorWa: nomorTim }, SEKARANG);
    expect(kueri.draf.create).toHaveBeenCalledWith(expect.objectContaining({ nomorWa: nomorTim }), { transaction });
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(nomorTim, expect.any(String), "draf-1", "kartu:p0");
    expect(kirimTeks.mock.calls.map(([nomor]) => nomor)).toEqual([nomorTim, nomorTim]);
  });

  it.each([
    ["bukan pesanan", () => ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ intent: "bukan_pesanan" }) })],
    ["gagal baca", () => ekstrak.mockResolvedValue({ ...catatan, berhasil: false, data: null, galat: "rusak" })],
  ])("balasan %s dikirim ke nomor tim pengirim", async (_jenis, siapkan) => {
    siapkan();
    const nomorTim = "628000000003";
    const pesan = milikUji.pesan.map((satu) => ({ ...satu, percobaan: 3 }));
    const kelompok = { ...milikUji, nomorWa: nomorTim, pesan };
    await buatDrafDariWhatsApp(kelompok, SEKARANG).catch((galat) => penanganWhatsApp.gagal_terakhir!(kelompok, galat));
    expect(kirimTeks).toHaveBeenCalledOnce();
    expect(kirimTeks.mock.calls[0][0]).toBe(nomorTim);
  });
});

describe("tanya ke bot", () => {
  const formulir = {
    jenis: "pesanan" as const, nama: "Bu Rina", tanggal_dari: "2026-12-04", tanggal_sampai: "2026-12-04",
    status_bayar: null, topik: "isi" as const, menu: null,
  };
  const pertanyaan: KelompokPesan = {
    ...milikUji,
    pesan: [{ ...milikUji.pesan[0], isi: "Bu Rina kemarin pesan apa? sudah DP belum?" }],
  };
  const saring = { nama: "Bu Rina", dari: "2026-12-04", sampai: "2026-12-04", statusBayar: null, topik: "isi" };
  const kosong = { jenis: "pesanan", saring, pesanan: [], total: 0, totalSisa: null, tujuan: "/pesanan" };

  beforeEach(() => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ intent: "tanya_pesanan", tanya: formulir }) });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk?t=uji");
    cariJawaban.mockResolvedValue(kosong);
  });

  it("menjawab dengan templat dari hasil pencarian akun pengirim, tanpa draf", async () => {
    await buatDrafDariWhatsApp(pertanyaan, SEKARANG);
    expect(cariJawaban).toHaveBeenCalledExactlyOnceWith("akun-a", formulir, SEKARANG);
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.pesanMasuk.update).not.toHaveBeenCalled();
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      draftId: null, berhasil: true, tujuan: "ekstraksi",
    }));
    expect(kirimKartu).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(
      milikUji.nomorWa,
      `*PESANAN*\n_Dicari: Bu Rina; Jumat, 4 Des._\n${TEKS_TANYA_KOSONG}\n\nLihat daftar pesanan: https://contoh.invalid/masuk?t=uji`,
      "tanya-pesanan:p0",
    );
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: "/pesanan" });
  });

  it("tautan mengikuti tujuan jawaban", async () => {
    const tujuan = "/pesanan/30000000-0000-4000-8000-000000000000";
    cariJawaban.mockResolvedValueOnce({ ...kosong, tujuan });
    await buatDrafDariWhatsApp(pertanyaan, SEKARANG);
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan });
  });

  it("tagihan dikirim sebagai dua pesan dengan kunci berbeda", async () => {
    const teks = "Halo Bu Rina, sisa pembayaran 20 box Paket A untuk Minggu 6 Des sebesar Rp200.000. Terima kasih.";
    cariJawaban.mockResolvedValueOnce({
      jenis: "tagihan", nama: "Bu Rina", dari: null, sampai: null, total: 1, totalSisa: 200000, teks: [teks], tujuan: "/pesanan",
      pesanan: [{ tanggalKirim: "2026-12-06", item: [{ namaMenu: "Paket A", jumlah: 20 }], total: 700000, sisa: 200000, statusBayar: "dp" }],
    });
    await buatDrafDariWhatsApp(pertanyaan, SEKARANG);
    expect(kirimTeks.mock.calls.map(([, , kunci]) => kunci)).toEqual(["tanya-pesanan:p0", "tanya-tagihan:p0"]);
    expect(kirimTeks.mock.calls[1][1]).toBe(teks);
    expect(kirimKartu).not.toHaveBeenCalled();
  });

  it("pertanyaan saat ada draf aktif tidak mengubah draf itu", async () => {
    kueri.draf.findOne.mockResolvedValue(model({ id: "draf-aktif", jenis: "pesanan_baru", data, pertanyaan: ["Jam berapa?"] }));
    await buatDrafDariWhatsApp(pertanyaan, SEKARANG, "draf-aktif");
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledOnce();
  });

  it("gagal kirim jawaban dilempar agar penyapu mencoba ulang", async () => {
    kirimTeks.mockResolvedValue({ ok: false });
    await expect(buatDrafDariWhatsApp(pertanyaan, SEKARANG)).rejects.toThrow();
  });

  it("layanan jawaban gagal sebelum batas percobaan: diulang tanpa balasan", async () => {
    cariJawaban.mockRejectedValue(new Error("database putus"));
    await expect(buatDrafDariWhatsApp(pertanyaan, SEKARANG)).rejects.toThrow("database putus");
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  const percobaanTerakhir = { ...pertanyaan, pesan: [{ ...pertanyaan.pesan[0], percobaan: 3 }] };

  it("pada batas percobaan membalas sekali dengan tautan dasbor", async () => {
    cariJawaban.mockRejectedValue(new Error("database putus"));
    await buatDrafDariWhatsApp(percobaanTerakhir, SEKARANG).catch(async (galat) => {
      expect(galat).toMatchObject({ message: "database putus" });
      expect(kirimTeks).not.toHaveBeenCalled();
      await penanganWhatsApp.gagal_terakhir!(percobaanTerakhir, galat);
    });
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a");
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(
      milikUji.nomorWa,
      "*TIDAK DIPROSES · Belum bisa dijawab*\nMaaf, belum bisa dijawab sekarang.\n\nBuka dasbor: https://contoh.invalid/masuk?t=uji",
      "tanya-gagal:p0",
    );
  });

  it("tautan masuk ikut gagal: memakai alamat dasbor biasa", async () => {
    vi.stubEnv("APP_URL", "https://contoh.invalid");
    buatTautanMasuk.mockRejectedValue(new Error("database putus"));
    await buatDrafDariWhatsApp(percobaanTerakhir, SEKARANG).catch((galat) => penanganWhatsApp.gagal_terakhir!(percobaanTerakhir, galat));
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(
      milikUji.nomorWa, "*TIDAK DIPROSES · Belum bisa dijawab*\nMaaf, belum bisa dijawab sekarang.\n\nBuka dasbor: https://contoh.invalid", "tanya-gagal:p0",
    );
    vi.unstubAllEnvs();
  });

  it("jawaban berhasil pada percobaan terakhir tidak diikuti permintaan maaf", async () => {
    await buatDrafDariWhatsApp(percobaanTerakhir, SEKARANG);
    expect(kirimTeks).toHaveBeenCalledOnce();
    expect(kirimTeks.mock.calls[0][2]).toBe("tanya-pesanan:p0");
  });

  it("pertanyaan umum tetap ditolak sebagai bukan pesanan, tanpa pencarian", async () => {
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ intent: "bukan_pesanan" }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], isi: "siapa presiden" }] }, SEKARANG);
    expect(cariJawaban).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, TEKS_BUKAN_PESANAN, expect.any(String));
  });

  it("jalur web: tidak mencari dan tidak membuat draf", async () => {
    const hasil = await buatDrafDariWeb(kueri as never, { ...milikUji.pesan[0], sumber: "web" } as never);
    expect(hasil).toEqual({ status: "tanya_pesanan" });
    expect(cariJawaban).not.toHaveBeenCalled();
    expect(kueri.draf.create).not.toHaveBeenCalled();
    expect(kueri.panggilanAi.create).toHaveBeenCalledOnce();
  });
});

describe("balasan satu kata dan jawaban tanpa perubahan", () => {
  const dataLengkap = { ...data, kirim: kirim({ tanggal: "2026-12-08", jam: "17:00", cara: "diambil", bukti: "8 Des jam 5 sore" }) };
  const aktif = (lain: object = {}) => ({ id: "draf-1", jenis: "pesanan_baru", status: "menunggu", data: dataLengkap,
    pertanyaan: [], orderId: null, pemeriksaan: [], kartuWaId: "wamid.lama", createdAt: SEKARANG, updatedAt: SEKARANG, ...lain });
  const suara = { ...milikUji, pesan: [{ ...milikUji.pesan[0], tipe: "suara" as const, isi: null }] };
  const transkrip = (teks: string) =>
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null, data: ekstraksi({ menjawab_draf: true, transkrip: teks }) });

  beforeEach(() => unduhMedia.mockResolvedValue({ ok: true, data: new Uint8Array([1]), mimeType: "audio/ogg" }));

  it.each([["Satujui", "setujui"], ["Tolak.", "tolak"]])("suara %j atas kartu aktif menjadi aksi %s tanpa mengubah draf", async (teks, aksi) => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    transkrip(teks);
    await expect(buatDrafDariWhatsApp(suara, SEKARANG, "draf-1")).resolves.toEqual({ status: "aksi", aksi, draftId: "draf-1", ditunda: false });
    expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith({ transkrip: teks }, { where: { id: "p0" }, transaction });
    expect(kueri.panggilanAi.create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ draftId: "draf-1" }), { transaction });
    expect(kueri.draf.update).not.toHaveBeenCalled();
    expect(kirimKartu).not.toHaveBeenCalled();
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it("suara kalimat panjang tetap jawaban, dan suara satu kata tanpa draf aktif bukan aksi", async () => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    transkrip("setujui tapi jamnya 6");
    await expect(buatDrafDariWhatsApp(suara, SEKARANG, "draf-1")).resolves.toBeUndefined();
    transkrip("Satujui");
    await expect(buatDrafDariWhatsApp(suara, SEKARANG)).resolves.toBeUndefined();
  });

  it("percobaan ulang suara yang sudah memutus draf mengulang aksi tanpa AI", async () => {
    kueri.pesanMasuk.findOne.mockResolvedValue(model({ transkrip: "Satujui" }));
    const ulang = { ...suara, pesan: [{ ...suara.pesan[0], draftId: "draf-1" }] };
    await expect(buatDrafDariWhatsApp(ulang, SEKARANG)).resolves.toEqual({ status: "aksi", aksi: "setujui", draftId: "draf-1", ditunda: false });
    expect(ekstrak).not.toHaveBeenCalled();
  });

  it("percobaan ulang suara yang aksinya gagal sebelum memutus memakai transkrip tersimpan: tanpa unduh, AI, atau catatan ganda", async () => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    transkrip("Satujui");
    // Objek pesan baru: lampiran diingat per objek pesan dalam satu sapuan.
    const baru = { ...suara, pesan: [{ ...suara.pesan[0] }] };
    await buatDrafDariWhatsApp(baru, SEKARANG, "draf-1");
    expect(ekstrak).toHaveBeenCalledOnce();
    expect(kueri.panggilanAi.create).toHaveBeenCalledOnce();
    // Pemutusan gagal, lalu penyapu mengulang pesan yang sama: transkrip sudah tersimpan.
    kueri.pesanMasuk.findOne.mockResolvedValue(model({ transkrip: "Satujui" }));
    await expect(buatDrafDariWhatsApp(baru, SEKARANG, "draf-1")).resolves.toEqual({ status: "aksi", aksi: "setujui", draftId: "draf-1", ditunda: false });
    expect(ekstrak).toHaveBeenCalledOnce();
    expect(unduhMedia).toHaveBeenCalledOnce();
    expect(kueri.panggilanAi.create).toHaveBeenCalledOnce();
  });

  it("suara aksi disimpan transkrip dan catatan AI-nya dalam satu transaksi, jadi tidak ada catatan tanpa transkrip", async () => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    transkrip("Tolak");
    kueri.pesanMasuk.update.mockRejectedValue(new Error("database putus"));
    await expect(buatDrafDariWhatsApp(suara, SEKARANG, "draf-1")).rejects.toThrow("database putus");
    expect(transaksi).toHaveBeenCalledOnce();
    expect(kueri.panggilanAi.create).toHaveBeenCalledWith(expect.anything(), { transaction });
  });

  it("suara terusan atau yang ditunda: terusan bukan aksi, ditunda membawa tanda tanpa memutus", async () => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    transkrip("Satujui");
    const bawa = (mediaUrl: string) => ({ ...suara, pesan: [{ ...suara.pesan[0], mediaUrl }] });
    await expect(buatDrafDariWhatsApp(bawa("~diteruskan~meta-media:m1"), SEKARANG, "draf-1")).resolves.toBeUndefined();
    expect(unduhMedia).toHaveBeenLastCalledWith({ wamid: "wamid0", mediaUrl: "meta-media:m1" });
    transkrip("Satujui");
    await expect(buatDrafDariWhatsApp(bawa("~ditunda~meta-media:m1"), SEKARANG, "draf-1"))
      .resolves.toEqual({ status: "aksi", aksi: "setujui", draftId: "draf-1", ditunda: true });
    expect(unduhMedia).toHaveBeenLastCalledWith({ wamid: "wamid0", mediaUrl: "meta-media:m1" });
  });

  it("percobaan ulang pesan tertaut yang drafnya sudah diputus di web dibalas penjelasan, bukan diam", async () => {
    kueri.draf.findOne.mockImplementation(async ({ where }) => where.status === "menunggu" ? null
      : model({ jenis: "pesanan_baru", status: "ditolak", orderId: null, ditolakPada: SEKARANG, updatedAt: SEKARANG }));
    const tertaut = { ...milikUji, pesan: [{ ...milikUji.pesan[0], draftId: "draf-web" }] };
    await expect(buatDrafDariWhatsApp(tertaut, SEKARANG)).resolves.toBeUndefined();
    expect(kirimKartu).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, expect.stringContaining("sudah ditolak"), "kartu-lama:p0");
  });

  it("suara \"Oke\" atas kartu teks tidak menambah peringatan media dan tidak mengirim ulang kartu", async () => {
    const draf = aktif({ data: { ...dataLengkap, kirim: { ...dataLengkap.kirim, jam: null } } });
    kueri.draf.findOne.mockImplementation(() => model(draf));
    kueri.draf.update.mockImplementation((patch) => Object.assign(draf, patch));
    kueri.pesanMasuk.findAll.mockResolvedValue(["Bu Uji 25 Snack Box, ambil 8 Des, DP Rp50.000", "jam 5 sore"]
      .map((isi, i) => model({ ...milikUji.pesan[0], id: `lama-${i}`, isi })));
    ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, galat: null,
      data: ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "17:00", bukti: "jam 5 sore" }) }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], id: "p-jam", isi: "jam 5 sore" }] }, SEKARANG, "draf-1");
    expect(kirimKartu).toHaveBeenCalledOnce();
    expect(draf.pemeriksaan.some(({ kolom }: { kolom: string }) => kolom === "media")).toBe(false);
    const versi = kueri.draf.update.mock.calls.length;
    transkrip("Oke");
    await buatDrafDariWhatsApp({ ...suara, pesan: [{ ...suara.pesan[0], id: "p-oke" }] }, SEKARANG, "draf-1");
    expect(kirimKartu).toHaveBeenCalledOnce();
    expect(kueri.draf.update).toHaveBeenCalledTimes(versi);
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, TEKS_KARTU_TANPA_PERUBAHAN, "kartu-tetap:p-oke");
  });

  it("jawaban yang tidak mengubah kartu dibalas penjelasan, kartu tidak dikirim ulang", async () => {
    // Alur nyata: kartu diperbarui oleh "jam 5 sore", terkirim, lalu pemilik membalas tanpa isi baru.
    const draf = aktif({ data: { ...dataLengkap, kirim: { ...dataLengkap.kirim, jam: null } } });
    kueri.draf.findOne.mockImplementation(() => model(draf));
    kueri.draf.update.mockImplementation((patch) => Object.assign(draf, patch));
    // Pesan yang sudah tertaut draf, termasuk "jam 5 sore" setelah disimpan.
    kueri.pesanMasuk.findAll.mockResolvedValue(["Bu Uji 25 Snack Box, ambil 8 Des, DP Rp50.000", "jam 5 sore"]
      .map((isi, i) => model({ ...milikUji.pesan[0], id: `lama-${i}`, isi })));
    const jawab = async (id: string, isi: string, hasil: ReturnType<typeof ekstraksi>) => {
      ekstrak.mockResolvedValueOnce({ ...catatan, berhasil: true, galat: null, data: hasil });
      await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], id, isi }] }, SEKARANG, "draf-1");
    };
    await jawab("p-jam", "jam 5 sore", ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "17:00", bukti: "jam 5 sore" }) }));
    expect(kirimKartu).toHaveBeenCalledOnce();
    const versi = kueri.draf.update.mock.calls.length;
    await jawab("p-oke", "oke", ekstraksi({ menjawab_draf: true }));
    expect(kirimKartu).toHaveBeenCalledOnce();
    expect(kueri.draf.update).toHaveBeenCalledTimes(versi);
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(milikUji.nomorWa, TEKS_KARTU_TANPA_PERUBAHAN, "kartu-tetap:p-oke");
  });

  it("jawaban yang mengubah kartu tetap mengirim kartu baru", async () => {
    kueri.draf.findOne.mockResolvedValue(model(aktif()));
    ekstrak.mockResolvedValue({ ...catatan, berhasil: true, galat: null,
      data: ekstraksi({ menjawab_draf: true, kirim: kirim({ jam: "18:00", bukti: "jam 6" }) }) });
    await buatDrafDariWhatsApp({ ...milikUji, pesan: [{ ...milikUji.pesan[0], isi: "jam 6" }] }, SEKARANG, "draf-1");
    expect(kirimKartu).toHaveBeenCalledOnce();
    expect(kirimTeks).not.toHaveBeenCalledWith(milikUji.nomorWa, TEKS_KARTU_TANPA_PERUBAHAN, expect.anything());
  });
});
