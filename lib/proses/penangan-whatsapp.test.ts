import { beforeEach, describe, expect, it, vi } from "vitest";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { TEKS_PUTUSAN_DITUNDA, TEKS_WA_BATAS_PEMAKAIAN } from "@/lib/wa/teks";
import { penanganWhatsApp } from "./penangan-whatsapp";

const { kueri, buatDraf, kirimTeks, ambilHariIni, buatTautanMasuk, putuskanDraf, ringkasSatu } = vi.hoisted(() => ({
  kueri: {
    panggilanAi: { count: vi.fn() },
    pesanMasuk: { update: vi.fn() },
    draf: { findOne: vi.fn() },
    pesanan: { findOne: vi.fn() },
    menu: { findAll: vi.fn() },
  },
  buatDraf: vi.fn(), kirimTeks: vi.fn(), ambilHariIni: vi.fn(), buatTautanMasuk: vi.fn(), putuskanDraf: vi.fn(), ringkasSatu: vi.fn(),
}));

vi.mock("@/lib/db", () => ({ kueriAkun: () => kueri, getDb: () => ({}) }));
vi.mock("@/lib/layanan/pembayaran", () => ({ ringkasSatu }));
vi.mock("./buat-draf", () => ({ buatDrafDariWhatsApp: buatDraf, unduhLampiran: vi.fn() }));
vi.mock("./setujui", () => ({ putuskanDraf }));
vi.mock("@/lib/layanan/hari-ini", () => ({ ambilHariIni }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk, UMUR_TAUTAN_MENIT: 30 }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimTeks }),
}));

const kelompok = (draftId?: string, nomorWa = "628000000000"): KelompokPesan => ({
  accountId: "akun-a",
  nomorWa,
  drafAktif: null,
  pesan: ["p1", "p2"].map((id) => ({
    id, eventId: `e-${id}`, waMessageId: `w-${id}`, tipe: "teks", isi: "pesan",
    mediaUrl: null, diterimaPada: new Date(), percobaan: 1, ...(draftId ? { draftId } : {}),
  })),
});

beforeEach(() => {
  vi.resetAllMocks();
  kirimTeks.mockResolvedValue({ ok: true });
  kueri.pesanMasuk.update.mockResolvedValue([2]);
});

describe("batas pemakaian AI di WhatsApp", () => {
  it("59 panggilan: draf dibuat seperti biasa", async () => {
    kueri.panggilanAi.count.mockResolvedValue(59);
    await penanganWhatsApp.draf_baru!(kelompok(), { jenis: "draf_baru" });
    expect(buatDraf).toHaveBeenCalledOnce();
    expect(kueri.pesanMasuk.update).not.toHaveBeenCalled();
    expect(kirimTeks).not.toHaveBeenCalled();
  });

  it.each(["draf_baru", "jawaban_draf"] as const)(
    "60 panggilan pada %s: tanpa AI, pesan gagal tanpa ulang, pemilik dibalas sekali",
    async (jenis) => {
      kueri.panggilanAi.count.mockResolvedValue(60);
      if (jenis === "draf_baru") await penanganWhatsApp.draf_baru!(kelompok(), { jenis });
      else await penanganWhatsApp.jawaban_draf!(kelompok(), { jenis, draftId: "d1" });
      expect(buatDraf).not.toHaveBeenCalled();
      expect(kueri.panggilanAi.count).toHaveBeenCalledOnce();
      expect(kueri.pesanMasuk.update).toHaveBeenCalledExactlyOnceWith(
        { status: "gagal", percobaan: 3, galat: "Batas pemakaian AI tercapai." },
        { where: { id: ["p1", "p2"], status: "diproses" } },
      );
      expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", TEKS_WA_BATAS_PEMAKAIAN, "batas-ai:p1");
    },
  );

  it("pesan yang sudah tertaut draf hanya mengirim ulang kartu, tanpa cek batas", async () => {
    await penanganWhatsApp.draf_baru!(kelompok("d1"), { jenis: "draf_baru" });
    expect(kueri.panggilanAi.count).not.toHaveBeenCalled();
    expect(buatDraf).toHaveBeenCalledOnce();
  });

  it("perintah HARI INI dan WEB tidak kena batas", async () => {
    kueri.panggilanAi.count.mockResolvedValue(100);
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-05", jadwal: [] });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk");
    await penanganWhatsApp.hari_ini!(kelompok(), { jenis: "hari_ini" });
    await penanganWhatsApp.tautan_masuk!(kelompok(), { jenis: "tautan_masuk" });
    expect(kueri.panggilanAi.count).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledTimes(2);
  });
});

describe("balasan ke nomor pengirim", () => {
  const nomorTim = "628000000002";
  const drafA = "20000000-0000-4000-8000-000000000000";

  it.each([
    ["hari_ini", () => penanganWhatsApp.hari_ini!(kelompok(undefined, nomorTim), { jenis: "hari_ini" })],
    ["tautan_masuk", () => penanganWhatsApp.tautan_masuk!(kelompok(undefined, nomorTim), { jenis: "tautan_masuk" })],
    ["batas", () => penanganWhatsApp.draf_baru!(kelompok(undefined, nomorTim), { jenis: "draf_baru" })],
  ])("%s dibalas ke nomor tim yang mengirim, bukan nomor utama", async (_jenis, jalankan) => {
    kueri.panggilanAi.count.mockResolvedValue(60);
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-05", jadwal: [] });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk");
    await jalankan();
    expect(kirimTeks).toHaveBeenCalledOnce();
    expect(kirimTeks.mock.calls[0][0]).toBe(nomorTim);
  });

  it.each([
    ["tolak", { status: "ditolak", balas: true }],
    ["setujui", { status: "belum_lengkap", pesan: "Tanggal kirim belum ada." }],
  ] as const)("tombol %s dari nomor lain di akun yang sama memutus draf akun dan membalas pengirim", async (aksi, hasil) => {
    putuskanDraf.mockResolvedValue(hasil);
    const tombol = { ...kelompok(undefined, nomorTim), pesan: [kelompok().pesan[0]] };
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi, draftId: drafA });
    expect(putuskanDraf).toHaveBeenCalledExactlyOnceWith({ accountId: "akun-a", draftId: drafA, aksi, pesanId: "p1", dariTeks: true });
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(nomorTim, expect.any(String), `${aksi}:p1`);
  });
});

describe("tautan balasan menuju halaman terkait", () => {
  const draftId = "20000000-0000-4000-8000-000000000000";
  const orderId = "30000000-0000-4000-8000-000000000000";
  const tombol = (aksi: string) => ({ ...kelompok(), pesan: [{ ...kelompok().pesan[0], tipe: "tombol" as const, isi: `${aksi}:${draftId}` }] });

  beforeEach(() => buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk?t=abc"));

  it("Tersimpan setelah Setujui menaut ke /pesanan/<id>", async () => {
    putuskanDraf.mockResolvedValue({ status: "disetujui", orderId, balas: true });
    kueri.pesanan.findOne.mockResolvedValue({ getDataValue: () => "2026-12-08" });
    kueri.draf.findOne.mockResolvedValue({ getDataValue: () => "ubah_pesanan" });
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-08", jadwal: [] });
    await penanganWhatsApp.aksi_draf!(tombol("setujui"), { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: `/pesanan/${orderId}`, kunci: "setujui:p1" });
    expect(kirimTeks.mock.calls[0][1]).toContain("Lihat pesanan: https://contoh.invalid/masuk?t=abc");
  });

  it("Ubah pada draf yang perlu dicek menaut ke /cek/<id>", async () => {
    kueri.draf.findOne.mockResolvedValue({ get: () => ({ status: "menunggu", orderId: null }) });
    await penanganWhatsApp.aksi_draf!(tombol("ubah"), { jenis: "aksi_draf", aksi: "ubah", draftId });
    expect(buatTautanMasuk).toHaveBeenCalledExactlyOnceWith("akun-a", { tujuan: `/cek/${draftId}` });
    expect(kirimTeks.mock.calls[0][1]).toBe("*UBAH · Kartu*\nBuka tautan ini untuk membetulkan: https://contoh.invalid/masuk?t=abc");
  });
});

describe("balasan Tersimpan dipecah dua pesan", () => {
  const draftId = "20000000-0000-4000-8000-000000000000";
  const orderId = "30000000-0000-4000-8000-000000000000";
  const tombol = { ...kelompok(), pesan: [{ ...kelompok().pesan[0], tipe: "tombol" as const, isi: `setujui:${draftId}` }] };
  const tumpeng = { id: "menu-tumpeng", nama: "Tumpeng Mini", alias: ["nasi kuning"], harga: 25000, satuan: "porsi", aktif: true };
  const paketA = { id: "menu-a", nama: "Paket A", alias: [], harga: 35000, satuan: "box", aktif: true };
  const baris = (id: string, namaTampil: string, item: { menuItemId?: string; namaMenu: string; jumlah: number }[]) =>
    ({ id, namaTampil, item: item.map((i) => ({ ...i, hargaSatuan: 25000 })), totalBox: item.reduce((n, i) => n + i.jumlah, 0),
      total: item.reduce((n, i) => n + i.jumlah * 25000, 0), sisa: item.reduce((n, i) => n + i.jumlah * 25000, 0), statusBayar: "belum_bayar" });

  function siapkan(jenis: string, tersimpan = baris(orderId, "Bang Bursah", [{ menuItemId: "menu-tumpeng", namaMenu: "Tumpeng Mini", jumlah: 10 }])) {
    putuskanDraf.mockResolvedValue({ status: "disetujui", orderId, balas: true });
    kueri.pesanan.findOne.mockResolvedValue({ getDataValue: () => "2026-12-07" });
    kueri.draf.findOne.mockResolvedValue({ getDataValue: (kunci: string) => kunci === "jenis" ? jenis : { item: [], kirim: {}, bayar: {} } });
    kueri.menu.findAll.mockResolvedValue([tumpeng, paketA].map((m) => ({ get: () => m })));
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-07", jadwal: [
      baris("lain-1", "Bu Rina", [{ menuItemId: "menu-a", namaMenu: "Paket A", jumlah: 200 }]),
      baris("lain-2", "Desi", [{ namaMenu: "Paket A", jumlah: 49 }]),
      tersimpan,
    ] });
    buatTautanMasuk.mockResolvedValue("https://contoh.invalid/masuk?t=abc");
  }

  it("teks pelanggan (tanpa tautan) dikirim lebih dulu, lalu konfirmasi pemilik bertautan dengan satuan porsi", async () => {
    siapkan("pesanan_baru");
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks.mock.calls).toEqual([
      ["628000000000", "Baik Bang Bursah, pesanan Tumpeng Mini 10 porsi untuk Senin 7 Des sudah kami catat.", "setujui-pelanggan:p1"],
      ["628000000000", [
        "*TERSIMPAN · Pesanan Bang Bursah*",
        "*Senin, 7 Des* · Tumpeng Mini × *10 porsi*",
        "Total *Rp250.000* · belum bayar",
        "",
        "Hari itu: 3 pesanan, 249 box, 10 porsi",
        "Lihat pesanan: https://contoh.invalid/masuk?t=abc",
        "",
        "_Pesan di atas bisa diteruskan ke pelanggan._",
      ].join("\n"), "setujui:p1"],
    ]);
    expect(kueri.menu.findAll).toHaveBeenCalledOnce();
  });

  it("percobaan ulang memakai kunci kirim dan kunci tautan yang sama untuk kedua pesan", async () => {
    siapkan("pesanan_baru");
    kirimTeks.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false });
    await expect(penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId })).rejects.toThrow();
    kirimTeks.mockResolvedValue({ ok: true });
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks.mock.calls.map(([, , kunci]) => kunci))
      .toEqual(["setujui-pelanggan:p1", "setujui:p1", "setujui-pelanggan:p1", "setujui:p1"]);
    expect(buatTautanMasuk.mock.calls.map(([, opsi]) => opsi)).toEqual(
      [{ tujuan: `/pesanan/${orderId}`, kunci: "setujui:p1" }, { tujuan: `/pesanan/${orderId}`, kunci: "setujui:p1" }],
    );
  });

  it("retry pesan 2 tidak ganda: penyedia yang menolak kunci ulang menerima tiap pesan sekali dengan isi yang sama", async () => {
    siapkan("pesanan_baru");
    const terkirim = new Map<string, string>();
    let gagalSekali = true;
    kirimTeks.mockImplementation(async (_ke: string, teks: string, kunci: string) => {
      if (terkirim.has(kunci)) {
        // Kunci yang dipakai ulang dengan isi berbeda ditolak penyedia; yang sama dianggap sudah terkirim.
        return terkirim.get(kunci) === teks ? { ok: true } : { ok: false, status: 409 };
      }
      if (kunci === "setujui:p1" && gagalSekali) { gagalSekali = false; return { ok: false, status: 500 }; }
      terkirim.set(kunci, teks);
      return { ok: true };
    });
    // Tautan diturunkan dari kunci: sama pada setiap percobaan.
    buatTautanMasuk.mockImplementation(async (_akun: string, { kunci }: { kunci: string }) => `https://contoh.invalid/masuk?t=${kunci}`);
    await expect(penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId })).rejects.toThrow();
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect([...terkirim.keys()]).toEqual(["setujui-pelanggan:p1", "setujui:p1"]);
    expect(terkirim.get("setujui:p1")).toContain("Lihat pesanan: https://contoh.invalid/masuk?t=setujui:p1");
    expect(kirimTeks.mock.calls.filter(([, , kunci]) => kunci === "setujui-pelanggan:p1").map(([, teks]) => teks))
      .toEqual(Array(2).fill("Baik Bang Bursah, pesanan Tumpeng Mini 10 porsi untuk Senin 7 Des sudah kami catat."));
  });

  it("pesanan tanpa nama: ringkasan tanpa nama, teks pelanggan menyapa tanpa nama, menu dicocokkan lewat nama", async () => {
    siapkan("pesanan_baru", baris(orderId, "Tanpa nama", [{ namaMenu: "nasi kuning", jumlah: 10 }]));
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks.mock.calls[1][1]).toMatch(/^\*TERSIMPAN · Pesanan\*\n\*Senin, 7 Des\* · nasi kuning × \*10 porsi\*\n/);
    expect(kirimTeks.mock.calls[0][1]).toBe("Baik, pesanan nasi kuning 10 porsi untuk Senin 7 Des sudah kami catat.");
  });

  it("perubahan pesanan hanya mengirim pesan 1", async () => {
    siapkan("ubah");
    ringkasSatu.mockResolvedValue({
      namaTampil: "Bu Rina", tanggalKirim: "2026-12-07", jamKirim: "11:00", alamat: null, dibayar: 0,
      total: 625000, sisa: 625000, statusBayar: "belum_bayar",
      item: [{ namaMenu: "Paket A", menuItemId: "menu-a", jumlah: 25, hargaSatuan: 25000 }],
    });
    await penanganWhatsApp.aksi_draf!(tombol, { jenis: "aksi_draf", aksi: "setujui", draftId });
    expect(kirimTeks).toHaveBeenCalledOnce();
    expect(kirimTeks.mock.calls[0][1]).not.toContain("pelanggan");
  });
});

describe("suara satu kata atas kartu aktif", () => {
  const draftId = "20000000-0000-4000-8000-000000000000";
  const suara = { ...kelompok(), pesan: [{ ...kelompok().pesan[0], tipe: "suara" as const, isi: null }] };

  it.each(["setujui", "tolak"] as const)("buat-draf mengenali %s lalu draf diputus seperti teks", async (aksi) => {
    kueri.panggilanAi.count.mockResolvedValue(0);
    buatDraf.mockResolvedValue({ status: "aksi", aksi, draftId });
    putuskanDraf.mockResolvedValue(aksi === "tolak" ? { status: "ditolak", balas: true } : { status: "belum_lengkap", pesan: "Tanggal kirim belum ada." });
    await penanganWhatsApp.jawaban_draf!(suara, { jenis: "jawaban_draf", draftId });
    expect(putuskanDraf).toHaveBeenCalledExactlyOnceWith({ accountId: "akun-a", draftId, aksi, pesanId: "p1", dariTeks: true });
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", expect.any(String), `${aksi}:p1`);
  });

  it("suara yang datang bersama pesan baru (ditunda) tidak memutus draf lama; pemilik diminta memeriksa kartu terbaru", async () => {
    kueri.panggilanAi.count.mockResolvedValue(0);
    buatDraf.mockResolvedValue({ status: "aksi", aksi: "setujui", draftId, ditunda: true });
    await penanganWhatsApp.jawaban_draf!(suara, { jenis: "jawaban_draf", draftId });
    expect(putuskanDraf).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", TEKS_PUTUSAN_DITUNDA, "putusan-ditunda:p1");
  });

  it("suara \"setujui\" saat dua kartu menunggu tidak memutus; dijawab jumlah kartu", async () => {
    kueri.panggilanAi.count.mockResolvedValue(0);
    buatDraf.mockResolvedValue({ status: "aksi", aksi: "setujui", draftId, ditunda: false });
    const dua = { ...suara, drafAktif: { id: draftId, dibuatPada: new Date(), pertanyaan: [], jumlahMenunggu: 2 } };
    await penanganWhatsApp.jawaban_draf!(dua, { jenis: "jawaban_draf", draftId });
    expect(putuskanDraf).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(
      "628000000000", "*PERLU JAWABAN · Kartu mana*\nAda 2 kartu menunggu.\n\n_Ketuk tombol pada kartu yang dimaksud._", "aksi-ambigu:p1",
    );
  });

  it("percobaan ulang suara yang sudah memutus draf mengulang balasan putusan walau kini ada banyak kartu menunggu", async () => {
    kueri.panggilanAi.count.mockResolvedValue(0);
    buatDraf.mockResolvedValue({ status: "aksi", aksi: "tolak", draftId, ditunda: false });
    putuskanDraf.mockResolvedValue({ status: "ditolak", balas: true });
    const ulang = { ...suara, pesan: [{ ...suara.pesan[0], draftId }],
      drafAktif: { id: "draf-lain", dibuatPada: new Date(), pertanyaan: [], jumlahMenunggu: 2 } };
    await penanganWhatsApp.jawaban_draf!(ulang, { jenis: "jawaban_draf", draftId: "draf-lain" });
    expect(putuskanDraf).toHaveBeenCalledOnce();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith("628000000000", expect.any(String), "tolak:p1");
  });

  it("tanpa aksi dari buat-draf, tidak ada putusan", async () => {
    kueri.panggilanAi.count.mockResolvedValue(0);
    buatDraf.mockResolvedValue(undefined);
    await penanganWhatsApp.draf_baru!(suara, { jenis: "draf_baru" });
    expect(putuskanDraf).not.toHaveBeenCalled();
  });
});

describe("teks ya/tolak saat beberapa kartu menunggu", () => {
  it("aksi_ambigu hanya membalas jumlah kartu, tanpa memutus, dengan kunci per pesan", async () => {
    await penanganWhatsApp.aksi_ambigu!(kelompok(), { jenis: "aksi_ambigu", jumlah: 3 });
    expect(putuskanDraf).not.toHaveBeenCalled();
    expect(kirimTeks).toHaveBeenCalledExactlyOnceWith(
      "628000000000", "*PERLU JAWABAN · Kartu mana*\nAda 3 kartu menunggu.\n\n_Ketuk tombol pada kartu yang dimaksud._", "aksi-ambigu:p1",
    );
  });
});

describe("hari ini per satuan", () => {
  it("jumlah total ditulis per satuan seperti Tersimpan, bukan semuanya box", async () => {
    kueri.menu.findAll.mockResolvedValue([
      { id: "menu-tumpeng", nama: "Tumpeng Mini", alias: [], harga: 25000, satuan: "porsi", aktif: true },
      { id: "menu-a", nama: "Paket A", alias: [], harga: 35000, satuan: "box", aktif: true },
    ].map((m) => ({ get: () => m })));
    const baris = (id: string, namaTampil: string, namaMenu: string, menuItemId: string, jumlah: number) => ({
      id, namaTampil, jamKirim: "10:00", sisa: 0, statusBayar: "lunas", item: [{ menuItemId, namaMenu, jumlah, hargaSatuan: 0 }],
    });
    ambilHariIni.mockResolvedValue({ tanggal: "2026-12-07", jadwal: [
      baris("o1", "Bu Rina", "Paket A", "menu-a", 20), baris("o2", "Bang Bursah", "Tumpeng Mini", "menu-tumpeng", 10),
    ] });
    await penanganWhatsApp.hari_ini!(kelompok(), { jenis: "hari_ini" });
    const [, teks] = kirimTeks.mock.calls[0];
    expect(teks).toContain("*2 pesanan* · *20 box, 10 porsi*");
    expect(teks).toContain("*Bang Bursah* · Tumpeng Mini × 10 porsi · lunas");
    expect(teks).toContain("*Bu Rina* · Paket A × 20 · lunas");
    expect(kueri.menu.findAll).toHaveBeenCalledOnce();
  });
});
