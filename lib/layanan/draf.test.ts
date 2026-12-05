import { beforeEach, describe, expect, it, vi } from "vitest";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "@/lib/periksa/contoh";
import { KOLOM_ANGKA_BELUM_DIPAKAI, pesanAngkaBelumDipakai, tanyaSebelumSetujui } from "@/lib/periksa/batas";
import { ubahDraf } from "./draf";

const { kueri, transaction } = vi.hoisted(() => ({
  kueri: {
    akun: { findOne: vi.fn() },
    draf: { findOne: vi.fn(), update: vi.fn(), findAll: vi.fn() },
    menu: { findAll: vi.fn() },
    pelanggan: { findAll: vi.fn() },
    pesanMasuk: { findAll: vi.fn() },
    pesanan: { findAll: vi.fn() },
    pembayaran: { findAll: vi.fn() },
  },
  transaction: { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } },
}));
vi.mock("@/lib/db", () => ({
  kueriAkun: (accountId: string) => {
    expect(accountId).toBe("akun-a");
    return kueri;
  },
  getDb: () => ({
    sequelize: { transaction: (lakukan: (tx: typeof transaction) => unknown) => lakukan(transaction) },
  }),
}));

const model = <T extends object>(nilai: T) => ({ get: () => nilai });

beforeEach(() => {
  vi.resetAllMocks();
  kueri.draf.findOne.mockResolvedValue(model({
    id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null,
    createdAt: SEKARANG, pemeriksaan: [], data: ekstraksi({ kirim: kirim({ bagian_hari: "sore" }) }),
  }));
  kueri.menu.findAll.mockResolvedValue(MENU.map(model));
  kueri.pelanggan.findAll.mockResolvedValue([]);
  kueri.pesanMasuk.findAll.mockResolvedValue([]);
  kueri.pesanan.findAll.mockResolvedValue([]);
  kueri.pembayaran.findAll.mockResolvedValue([]);
  kueri.draf.findAll.mockResolvedValue([]);
});

describe("ubah draf dari web", () => {
  it("T1 dan T2 PATCH menghapus harga override Rp0 serta menonaktifkan kartu WhatsApp lama", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, kartuWaId: "wamid.lama",
      pemeriksaan: [], data: ekstraksi({ item: [item({ menu: "Paket A", jumlah: 10, harga_satuan: 0, bukti_harga: "Rp0" })] }),
    }));
    await expect(ubahDraf("akun-a", "draf-1", { item: [{ menuItemId: "m1", jumlah: 10 }] }, SEKARANG)).resolves.toMatchObject({ status: "ok" });
    const [simpan] = kueri.draf.update.mock.calls[0];
    expect(simpan.kartuWaId).toBeNull();
    expect(simpan.data.item[0].harga_satuan).toBeUndefined();
  });

  it("K3 PATCH menjaga makna DP kumulatif dan menandai nominal yang sudah tercatat", async () => {
    const orderId = "pesanan-1";
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "ubah", orderId, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ intent: "ubah", bayar: { status: "dp", nominal: 600000, bukti: "DP 600rb", kumulatif: true } }),
    }));
    kueri.pesanan.findAll.mockResolvedValueOnce([model({ id: orderId, namaTampil: "Bu Rina", tanggalKirim: "2026-12-06",
      jamKirim: "10:00", total: 700000, item: [] })]).mockResolvedValue([]);
    kueri.pembayaran.findAll.mockResolvedValueOnce([{ orderId, dibayar: "500000" }]);
    await expect(ubahDraf("akun-a", "draf-1", { nominal: 500000 }, SEKARANG)).resolves.toMatchObject({ status: "ok", draf: {
      data: { bayar: { status: "dp", nominal: 500000, kumulatif: true } },
      pemeriksaan: expect.arrayContaining([{ kolom: "bayar.rencana", lulus: true, pesan: "DP sudah tercatat." }]),
    } });
  });

  it("A3 PATCH statusBayar lunas pada revisi DP kumulatif mengosongkan nominal dan kumulatif", async () => {
    const orderId = "pesanan-1";
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "ubah", orderId, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ intent: "ubah", bayar: { status: "dp", nominal: 500000, bukti: "DP 500rb", kumulatif: true } }),
    }));
    kueri.pesanan.findAll.mockResolvedValueOnce([model({ id: orderId, namaTampil: "Bu Rina", tanggalKirim: "2026-12-06",
      jamKirim: "10:00", total: 700000, item: [] })]).mockResolvedValue([]);
    kueri.pembayaran.findAll.mockResolvedValueOnce([{ orderId, dibayar: "500000" }]);
    await expect(ubahDraf("akun-a", "draf-1", { statusBayar: "lunas" }, SEKARANG)).resolves.toMatchObject({ status: "ok" });
    const [{ data }] = kueri.draf.update.mock.calls[0];
    expect(data.bayar).toMatchObject({ status: "lunas", nominal: null });
    expect(data.bayar.kumulatif).toBeUndefined();
  });

  it("PATCH lain mempertahankan konflik tanggal, lalu tanggal pilihan web menyelesaikannya", async () => {
    const tanya = "Tanggal kirim yang benar Minggu, 6 Des atau Senin, 7 Des?";
    const konflik = { kolom: "kirim.tanggal", lulus: false, pesan: `Minggu itu 6 Des, sedangkan 7 Des hari Senin.\n${tanya}` };
    const draf = {
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [konflik],
      data: ekstraksi({ kirim: kirim({ frasa_tanggal: "hari Minggu 7 Des" }) }),
    };
    kueri.draf.findOne.mockImplementation(() => model(draf));
    kueri.draf.update.mockImplementation((data) => Object.assign(draf, data));
    kueri.pesanMasuk.findAll.mockResolvedValue([model({ isi: "hari Minggu 7 Des", tipe: "teks", sumber: "whatsapp" })]);
    await expect(ubahDraf("akun-a", "draf-1", { jamKirim: "10:00" }, SEKARANG)).resolves.toMatchObject({
      status: "ok", draf: { data: { kirim: { tanggal: null } }, pemeriksaan: expect.arrayContaining([konflik]) },
    });
    await expect(ubahDraf("akun-a", "draf-1", { tanggalKirim: "2026-12-06" }, SEKARANG)).resolves.toMatchObject({
      status: "ok", draf: { data: { kirim: { tanggal: "2026-12-06" } },
        pemeriksaan: expect.arrayContaining([{ kolom: "kirim.tanggal", lulus: true, pesan: "Tanggal sesuai." }]) },
    });
  });

  it("PATCH lain mempertahankan kegagalan batas dan teks tanya tidak memakai nama yang gagal", async () => {
    const nama = "tolong tuliskan puisi empat baris tentang laut";
    const alamat = "x".repeat(200);
    const batas = [
      { kolom: "pelanggan.nama", lulus: false, pesan: "Isian ini tidak tampak seperti nama." },
      { kolom: "kirim.alamat", lulus: false, pesan: "Isian ini tidak tampak seperti alamat." },
      { kolom: "item.0.menu", lulus: false, pesan: "Isian ini tidak tampak seperti menu." },
    ];
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: batas,
      data: ekstraksi({ pelanggan: { nama, bukti: nama }, item: [item({ teks: "y".repeat(60), jumlah: 10 })],
        kirim: kirim({ alamat }) }),
    }));
    const hasil = await ubahDraf("akun-a", "draf-1", { cara: "diantar" }, SEKARANG);
    if (hasil.status !== "ok") throw new Error(hasil.status);
    expect(hasil.draf.pemeriksaan).toEqual(expect.arrayContaining(batas));
    expect(tanyaSebelumSetujui(hasil.draf.pemeriksaan)).not.toBeNull();
    expect(hasil.draf.pertanyaan).toContain("Atas nama siapa?");
    expect(hasil.draf.teksTanya).toMatch(/^Kak, /);
    expect(hasil.draf.teksTanya).not.toContain("puisi");

    const betul = await ubahDraf("akun-a", "draf-1",
      { namaPelanggan: "Bu Uji", alamat: "Jalan Melati", item: [{ menuItemId: "m1", jumlah: 10 }] }, SEKARANG);
    if (betul.status !== "ok") throw new Error(betul.status);
    expect(tanyaSebelumSetujui(betul.draf.pemeriksaan)).toBeNull();
  });

  it("mempertahankan harga nota saat jumlah menu yang sama diedit", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG,
      pemeriksaan: [], data: ekstraksi({ item: [item({ menu: "Paket A", jumlah: 10, harga_satuan: 40000, bukti_harga: "@40rb" })],
        bayar: { status: "dp", nominal: 375000, bukti: "DP 375rb" },
      }),
    }));
    await expect(ubahDraf("akun-a", "draf-1", { item: [{ menuItemId: "m1", jumlah: 10 }] }, SEKARANG))
      .resolves.toMatchObject({ status: "ok", draf: { data: { item: [{ harga_satuan: 40000, jumlah: 10 }] } } });
  });

  it("menu di luar daftar dari web: nama dan harga pemilik, peringatan tanpa pertanyaan", async () => {
    const hasil = await ubahDraf("akun-a", "draf-1", {
      item: [{ menuItemId: null, namaMenu: "Nasi Liwet", hargaSatuan: 30000, jumlah: 20 }],
    }, SEKARANG);
    expect(hasil).toMatchObject({ status: "ok", draf: { data: { item: [{ menu: null, teks: "Nasi Liwet", jumlah: 20, harga_satuan: 30000 }] } } });
    if (hasil.status !== "ok") throw new Error(hasil.status);
    expect(hasil.draf.pemeriksaan).toContainEqual({ kolom: "menu_lain.0", lulus: false, pesan: "Menu di luar daftar: Nasi Liwet Rp30.000. Periksa." });
    expect(hasil.draf.pertanyaan).not.toContain("Berapa harga per box untuk Nasi Liwet?");
  });

  it("pilihan pelanggan di web disimpan dan menghapus saran pembeda", async () => {
    kueri.pelanggan.findAll.mockResolvedValue([model({ id: "p1", nama: "Bu Rina", namaLain: [], alamat: "Jl. Melati 12", telepon: null })]);
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ pelanggan: { nama: "Bu Rina", bukti: null }, kirim: kirim({ cara: "diantar", alamat: "Jl. Kaliurang 5" }) }),
    }));
    const saran = await ubahDraf("akun-a", "draf-1", { tanggalKirim: "2026-12-08" }, SEKARANG);
    if (saran.status !== "ok") throw new Error(saran.status);
    expect(saran.draf.pemeriksaan.map(({ kolom }) => kolom)).toContain("saran.pelanggan");
    const baru = await ubahDraf("akun-a", "draf-1", { pelangganPilihan: "baru", namaPelanggan: "Bu Rina Kaliurang" }, SEKARANG);
    if (baru.status !== "ok") throw new Error(baru.status);
    expect(baru.draf.data.pelanggan).toMatchObject({ nama: "Bu Rina Kaliurang", pilihan: "baru" });
    expect(baru.draf.pemeriksaan.map(({ kolom }) => kolom)).not.toContain("saran.pelanggan");
  });

  it("PATCH memakai jumlah yang dikoreksi dan tetap menampilkan harga yang belum dipakai", async () => {
    const pesan = "Belum dipakai dari pesan: 150 box, Rp17.000. Periksa sebelum setuju.";
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG,
      pemeriksaan: [{ kolom: KOLOM_ANGKA_BELUM_DIPAKAI, lulus: false, pesan }],
      data: ekstraksi({ item: [item({ menu: "Snack Box", jumlah: 25, bukti: "25 box" })] }),
    }));
    kueri.pesanMasuk.findAll.mockResolvedValue([model({
      tipe: "teks", diterimaPada: SEKARANG, isi: "Snack Box 25 box. Ada 150 box dengan harga 17.000.",
    })]);
    const hasil = await ubahDraf("akun-a", "draf-1", { item: [{ menuItemId: "m2", jumlah: 150 }] }, SEKARANG);
    if (hasil.status !== "ok") throw new Error(hasil.status);
    expect(pesanAngkaBelumDipakai(hasil.draf.pemeriksaan)).toBe("Belum dipakai dari pesan: Rp17.000. Periksa sebelum setuju.");
    expect(hasil.draf.data.item[0].jumlah).toBe(150);
  });

  it("mengunci draf, memuat menu milik akun, lalu menyimpan isian yang dikoreksi", async () => {
    await expect(ubahDraf("akun-a", "draf-1", {
      namaPelanggan: "Bu Uji", item: [{ menuItemId: "m2", jumlah: 25 }],
      tanggalKirim: "2026-12-08", jamKirim: "13:30", cara: "diambil",
      statusBayar: "dp", nominal: 50000,
    }, SEKARANG)).resolves.toMatchObject({
      status: "ok", draf: {
        sasaran: null, saran: {},
        data: { item: [{ menu: "Snack Box", jumlah: 25 }], bayar: { status: "dp", nominal: 50000 } },
        pertanyaan: [],
        pemeriksaan: expect.not.arrayContaining([expect.objectContaining({ lulus: false })]),
      },
    });
    expect(kueri.draf.findOne).toHaveBeenCalledWith({
      where: { id: "draf-1" }, transaction, lock: "UPDATE",
    });
    expect(kueri.draf.update).toHaveBeenCalledExactlyOnceWith(expect.any(Object), {
      where: { id: "draf-1" }, transaction, silent: true,
    });
  });

  it("menolak ID menu dari luar daftar aktif dan membiarkan draf tetap utuh", async () => {
    await expect(ubahDraf("akun-a", "draf-1", {
      item: [{ menuItemId: "menu-luar", jumlah: 25 }],
    }, SEKARANG)).resolves.toMatchObject({ status: "isian_salah" });
    expect(kueri.draf.update).not.toHaveBeenCalled();
  });

  it("butir 2: harga menu lain dari web bertahan setelah PATCH kolom lain", async () => {
    const pertama = await ubahDraf("akun-a", "draf-1", {
      item: [{ menuItemId: null, namaMenu: "Nasi Liwet", hargaSatuan: 30000, jumlah: 20 }],
    }, SEKARANG);
    if (pertama.status !== "ok") throw new Error(pertama.status);
    expect(pertama.draf.data.item[0]).toMatchObject({ harga_satuan: 30000, harga_manual: true });
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG,
      pemeriksaan: pertama.draf.pemeriksaan, data: pertama.draf.data,
    }));
    const kedua = await ubahDraf("akun-a", "draf-1", { jamKirim: "10:00" }, SEKARANG);
    if (kedua.status !== "ok") throw new Error(kedua.status);
    expect(kedua.draf.data.item[0]).toMatchObject({ teks: "Nasi Liwet", harga_satuan: 30000 });
    expect(kedua.draf.pertanyaan).not.toContain("Berapa harga per box untuk Nasi Liwet?");
  });

  it("butir 4: nama pelanggan diubah mereset pilihan pelanggan baru", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ pelanggan: { nama: "Bu Rina", bukti: null, pilihan: "baru" } }),
    }));
    const sama = await ubahDraf("akun-a", "draf-1", { namaPelanggan: "bu rina" }, SEKARANG);
    if (sama.status !== "ok") throw new Error(sama.status);
    expect(sama.draf.data.pelanggan.pilihan).toBe("baru");
    const lain = await ubahDraf("akun-a", "draf-1", { namaPelanggan: "Bu Sari" }, SEKARANG);
    if (lain.status !== "ok") throw new Error(lain.status);
    expect(lain.draf.data.pelanggan.pilihan).toBeUndefined();
  });

  it("butir 9: ID menu tidak aktif tidak mewarisi harga menu lain dan ditolak", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ item: [item({ teks: "Nasi Liwet", jumlah: 20, harga_satuan: 30000, bukti_harga: "harga 30rb" })] }),
    }));
    await expect(ubahDraf("akun-a", "draf-1", { item: [{ menuItemId: "menu-nonaktif", jumlah: 20 }] }, SEKARANG))
      .resolves.toEqual({ status: "isian_salah", pesan: "Pilih menu yang masih aktif." });
    expect(kueri.draf.update).not.toHaveBeenCalled();
  });

  it("menolak sasaran di luar daftar pesanan aktif", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "batal", orderId: null,
      createdAt: SEKARANG, pemeriksaan: [], data: ekstraksi({ intent: "batal" }),
    }));
    await expect(ubahDraf("akun-a", "draf-1", { orderId: "order-luar" }, SEKARANG))
      .resolves.toMatchObject({ status: "isian_salah" });
    expect(kueri.pesanan.findAll).toHaveBeenCalledWith(expect.objectContaining({ transaction }));
    expect(kueri.draf.update).not.toHaveBeenCalled();
  });

  it("tidak mengganti sasaran lama yang sudah tidak aktif dengan pesanan lain yang cocok namanya", async () => {
    const lain = model({
      id: "order-lain", namaTampil: "Bu Rina", tanggalKirim: "2026-12-08", jamKirim: null, total: 240000, item: [], pelanggan: null,
    });
    const drafBatal = (orderId: string | null) => model({
      id: "draf-1", status: "menunggu", jenis: "batal", orderId, createdAt: SEKARANG, pemeriksaan: [],
      data: ekstraksi({ intent: "batal", pelanggan: { nama: "Bu Rina", bukti: null } }),
    });

    // Pembanding: tanpa sasaran lama, program memilih pesanan yang cocok.
    kueri.draf.findOne.mockResolvedValue(drafBatal(null));
    kueri.pesanan.findAll.mockResolvedValueOnce([lain]).mockResolvedValue([]);
    await ubahDraf("akun-a", "draf-1", {}, SEKARANG);
    expect(kueri.draf.update).toHaveBeenLastCalledWith(expect.objectContaining({ orderId: "order-lain" }), expect.anything());

    kueri.draf.findOne.mockResolvedValue(drafBatal("order-batal"));
    kueri.pesanan.findAll.mockResolvedValueOnce([lain]).mockResolvedValue([]);
    await expect(ubahDraf("akun-a", "draf-1", {}, SEKARANG)).resolves.toMatchObject({
      status: "ok", draf: { sasaran: null, pertanyaan: ["Pesanan yang mana?"] },
    });
    expect(kueri.draf.update).toHaveBeenLastCalledWith(expect.objectContaining({ orderId: null }), expect.anything());
  });

  it("mengosongkan kutipan kirim bila salah satu kolom kirim diubah", async () => {
    const data = ekstraksi({ kirim: kirim({ tanggal: "2026-12-08", jam: "10:00", bukti: "besok jam sepuluh" }) });
    for (const isi of [{ tanggalKirim: "2026-12-09" }, { jamKirim: "13:00" }, { cara: "diambil" as const }, { alamat: "Jl. Uji 1" }]) {
      kueri.draf.findOne.mockResolvedValue(model({
        id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [], data,
      }));
      await expect(ubahDraf("akun-a", "draf-1", isi, SEKARANG))
        .resolves.toMatchObject({ status: "ok", draf: { data: { kirim: { bukti: null } } } });
    }
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [], data,
    }));
    await expect(ubahDraf("akun-a", "draf-1", { namaPelanggan: "Bu Uji" }, SEKARANG))
      .resolves.toMatchObject({ status: "ok", draf: { data: { kirim: { bukti: "besok jam sepuluh" } } } });
  });

  it("dua PATCH berturut-turut (jam lalu item) tidak menandai bukti hilang secara palsu", async () => {
    const teks = "Bu Uji pesan 25 Snack Box, kirim besok jam sepuluh diambil, DP 50rb";
    let baris = {
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG,
      data: ekstraksi({
        pelanggan: { nama: "Bu Uji", bukti: "Bu Uji" },
        item: [{ menu: "Snack Box", teks: "Snack Box", jumlah: 25, selisih: null, bukti: "25 Snack Box" }],
        kirim: kirim({ tanggal: "2026-12-08", jam: "10:00", cara: "diambil", bukti: "kirim besok jam sepuluh diambil" }),
        bayar: { status: "dp", nominal: 50000, bukti: "DP 50rb" },
      }),
      pemeriksaan: [] as { kolom: string; lulus: boolean; pesan: string }[],
    };
    kueri.draf.findOne.mockImplementation(async () => model(baris));
    kueri.draf.update.mockImplementation(async (simpan) => { baris = { ...baris, ...simpan }; });
    kueri.pesanMasuk.findAll.mockResolvedValue([model({ tipe: "teks", isi: teks, transkrip: null, diterimaPada: SEKARANG })]);
    const buktiPalsu = expect.not.arrayContaining([expect.objectContaining({ pesan: "Isian ini tidak ditemukan di pesan." })]);

    for (const isi of [{ jamKirim: "13:00" }, { item: [{ menuItemId: "m2", jumlah: 30 }] }, { namaPelanggan: "Bu Uji Lain" }, { statusBayar: "belum_bayar" as const }, { cara: "diantar" as const, alamat: "Jl. Uji 1" }]) {
      await expect(ubahDraf("akun-a", "draf-1", isi, SEKARANG))
        .resolves.toMatchObject({ status: "ok", draf: { pemeriksaan: buktiPalsu } });
    }
    expect(baris.data).toMatchObject({ kirim: { jam: "13:00", bukti: null }, item: [{ jumlah: 30, bukti: null }] });
  });

  it("tetap menandai bukti hilang dari AI pada kolom yang tidak diubah", async () => {
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG,
      data: ekstraksi({ pelanggan: { nama: "Bu Karang", bukti: "Bu Karang" }, kirim: kirim({ tanggal: "2026-12-08" }) }),
      pemeriksaan: [{ kolom: "pelanggan.nama", lulus: false, pesan: "Isian ini tidak ditemukan di pesan." }],
    }));
    await expect(ubahDraf("akun-a", "draf-1", { jamKirim: "13:00" }, SEKARANG)).resolves.toMatchObject({
      status: "ok", draf: { pemeriksaan: expect.arrayContaining([expect.objectContaining({ kolom: "pelanggan.nama", lulus: false })]) },
    });
  });

  it("lunas mengabaikan nominal lama saat jumlah item diubah", async () => {
    const data = ekstraksi({
      item: [{ menu: "Snack Box", teks: null, jumlah: 25, selisih: null, bukti: null }],
      kirim: kirim({ tanggal: "2026-12-08" }), bayar: { status: "lunas", nominal: 300000, bukti: "lunas 300rb" },
    });
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [], data,
    }));
    await expect(ubahDraf("akun-a", "draf-1", { item: [{ menuItemId: "m2", jumlah: 10 }] }, SEKARANG))
      .resolves.toMatchObject({ status: "ok", draf: { data: { bayar: { status: "lunas", nominal: null } } } });
  });

  it("memuat teks tanya dan peringatan ganda dari draf lain, bukan dari dirinya", async () => {
    const lama = ekstraksi({
      pelanggan: { nama: "Bu Uji", bukti: null }, item: [{ menu: "Snack Box", teks: null, jumlah: 25, selisih: null, bukti: null }],
      kirim: kirim({ tanggal: "2026-12-08", cara: "diantar" }),
    });
    kueri.draf.findOne.mockResolvedValue(model({
      id: "draf-1", status: "menunggu", jenis: "pesanan_baru", orderId: null, createdAt: SEKARANG, pemeriksaan: [], data: lama,
    }));
    kueri.draf.findAll.mockResolvedValue([model({ id: "draf-1", data: lama }), model({ id: "draf-2", data: lama })]);
    const hasil = await ubahDraf("akun-a", "draf-1", { jamKirim: "10:00" }, SEKARANG);
    expect(hasil).toMatchObject({ status: "ok", draf: {
      teksTanya: "Bu Uji, terima kasih pesanannya: Snack Box 25 box untuk Selasa, 8 Des.\nBoleh minta alamat lengkap pengirimannya? 🙏",
      pemeriksaan: expect.arrayContaining([{ kolom: "ganda", lulus: false, pesan: expect.stringContaining("(menunggu dicek)") }]),
    } });
    expect(kueri.draf.findAll).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      where: expect.objectContaining({ status: "menunggu" }), transaction,
    }));
  });
});
