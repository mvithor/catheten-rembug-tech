// Satu kelompok uji per skenario B1 sampai B11 (Spek 12). SQL asli Sequelize dengan jawaban tiruan;
// tidak ada koneksi jaringan. Angka dibandingkan dengan fungsi layanan yang dipakai halaman web.
import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { opsiKoneksi } from "@/lib/db/koneksi";
import type { DataDraf, TanyaPesanan } from "@/lib/kontrak";
import { teksJawab, TEKS_TAGIHAN_BERIKUT, TEKS_TANYA_KOSONG } from "@/lib/wa/teks-jawab";
import { daftarDraf } from "../draf";
import { ambilHariIni } from "../hari-ini";
import { daftarPelanggan } from "../pelanggan";
import { detailPesanan } from "../pesanan";
import { ambilPenjualan } from "../penjualan";
import { cariJawaban } from "./index";

const akun = "10000000-0000-4000-8000-000000000000";
const akunLain = "90000000-0000-4000-8000-000000000000";
const uuid = (awalan: number, nomor: number) => `${awalan}0000000-0000-4000-8000-${String(nomor).padStart(12, "0")}`;
// Sabtu, 5 Des 2026, 10.00 WIB.
const SEKARANG = new Date("2026-12-05T10:00:00+07:00");
const TAUTAN = "https://contoh.invalid/masuk?t=abc";

const tanya = (ubahan: Partial<TanyaPesanan>): TanyaPesanan => ({
  jenis: "pesanan", nama: null, tanggal_dari: null, tanggal_sampai: null,
  status_bayar: null, topik: null, menu: null, ...ubahan,
});
const hari = (tanggal: string) => ({ tanggal_dari: tanggal, tanggal_sampai: tanggal });

const PELANGGAN = [
  { id: uuid(4, 1), nama: "Bu Rina", namaLain: ["Bu RT"], alamat: "Jl. Melati 12", telepon: null },
  { id: uuid(4, 2), nama: "Pak Sari", namaLain: [], alamat: null, telepon: null },
  { id: uuid(4, 3), nama: "Bu Sari", namaLain: [], alamat: "Jl. Kenanga 3", telepon: null },
];
const MENU = [
  { id: uuid(5, 1), nama: "Paket A", alias: ["pkt a"], harga: 35000, satuan: "box", isi: "Nasi, ayam", aktif: true },
  { id: uuid(5, 2), nama: "Snack Box", alias: ["snek"], harga: 12000, satuan: "box", isi: null, aktif: true },
];

type Pesanan = {
  id: string; customerId: string | null; namaTampil: string; tanggalKirim: string; jamKirim: string | null;
  status: "aktif" | "batal"; menu: string; jumlah: number; harga: number;
};
const pesanan = (n: number, pelanggan: number, ubahan: Partial<Pesanan> = {}): Pesanan => ({
  id: uuid(2, n), customerId: PELANGGAN[pelanggan].id, namaTampil: PELANGGAN[pelanggan].nama,
  tanggalKirim: "2026-12-06", jamKirim: "10:00:00", status: "aktif", menu: "Paket A", jumlah: 20, harga: 35000, ...ubahan,
});
const PESANAN = [
  pesanan(1, 0),
  pesanan(2, 1, { jamKirim: "11:30:00", menu: "Snack Box", jumlah: 15, harga: 12000 }),
  pesanan(3, 2, { tanggalKirim: "2026-12-09", jumlah: 10 }),
  pesanan(4, 0, { tanggalKirim: "2026-11-20", menu: "Snack Box", jumlah: 10, harga: 12000 }),
  pesanan(5, 0, { status: "batal", jumlah: 99 }),
];
const BAYAR = [
  { orderId: uuid(2, 4), jumlah: 120000, tanggal: "2026-11-19" },
  { orderId: uuid(2, 3), jumlah: 350000, tanggal: "2026-12-04" },
  { orderId: uuid(2, 1), jumlah: 500000, tanggal: "2026-12-05" },
];
const RIWAYAT = [
  { orderId: uuid(2, 1), keterangan: "Pesanan diubah. Alasan: tambah 5", createdAt: new Date("2026-12-05T02:00:00Z") },
  { orderId: uuid(2, 4), keterangan: "Pesanan dibuat dari draf.", createdAt: new Date("2026-11-18T03:30:00Z") },
];
const DRAF: {
  id: string; jenis: string; nama: string; menu: string; jumlah: number; tanggal: string | null;
  perubahanUsaha?: DataDraf["perubahanUsaha"];
}[] = [{
  id: uuid(3, 1), jenis: "pesanan_baru", nama: "Mbak Ayu", menu: "Snack Box", jumlah: 25, tanggal: "2026-12-08",
}];

type Isi = { pesanan?: Pesanan[]; bayar?: typeof BAYAR; draf?: typeof DRAF; pelanggan?: typeof PELANGGAN; kapasitas?: number; satuanLain?: boolean };

let sequelize: Sequelize | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  await sequelize?.close();
  sequelize = undefined;
});

/** Meniru saringan yang dipakai layanan: id, status batal, dan rentang tanggal. */
function dbUji(isi: Isi = {}) {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const sql: string[] = [];
  const semua = { pesanan: PESANAN, bayar: BAYAR, draf: DRAF, pelanggan: PELANGGAN, ...isi };

  const disebut = (perintah: string, kolom: RegExp, id: string) => !kolom.test(perintah) || perintah.includes(`'${id}'`);
  function dalamRentang(perintah: string, kolom: string, nilai: string) {
    const antara = perintah.match(new RegExp(`"${kolom}" BETWEEN '([^']+)' AND '([^']+)'`));
    if (antara) return nilai >= antara[1] && nilai <= antara[2];
    return [...perintah.matchAll(new RegExp(`"${kolom}" (>=|<=|<) '([^']+)'`, "g"))].every(([, tanda, batas]) =>
      tanda === ">=" ? nilai >= batas : tanda === "<=" ? nilai <= batas : nilai < batas);
  }
  const bangun = (satu: { build: (data: never, opsi: object) => unknown }, data: object, opsi: object = {}) =>
    satu.build(data as never, { raw: true, ...opsi });

  const baris = (perintah: string): unknown[] => {
    const dari = (tabel: string) => perintah.includes(`FROM "public"."${tabel}"`);
    if (dari("payments")) {
      const cocok = semua.bayar.filter((b) =>
        disebut(perintah, /"order_id" IN/, b.orderId) && dalamRentang(perintah, "tanggal", b.tanggal));
      if (!perintah.includes("SUM(")) return cocok.map((b) => bangun(model.Payment, b));
      return [...new Set(cocok.map((b) => b.orderId))].map((orderId) => ({
        orderId, dibayar: String(cocok.filter((b) => b.orderId === orderId).reduce((t, b) => t + b.jumlah, 0)),
      }));
    }
    if (dari("accounts")) return isi.kapasitas ? [{ kapasitasBoxHarian: isi.kapasitas }] : [];
    if (perintah.includes("BOOL_OR(")) return [{ tanggalKirim: "2026-12-06", box: "35", satuanLain: Boolean(isi.satuanLain) }];
    if (dari("customers")) return semua.pelanggan.map((p) => bangun(model.Customer, p));
    if (dari("menu_items")) return MENU.map((m) => bangun(model.MenuItem, m));
    if (dari("order_events")) {
      return RIWAYAT.filter((r) => disebut(perintah, /"order_id" IN/, r.orderId))
        .map((r) => bangun(model.OrderEvent, r));
    }
    if (dari("drafts")) {
      return semua.draf.map((d) => bangun(model.Draft, {
        id: d.id, jenis: d.jenis, status: "menunggu", orderId: null, pertanyaan: [], pemeriksaan: [],
        createdAt: SEKARANG, pesan: [],
        data: {
          versi: "1", transkrip: null, intent: d.jenis, menjawab_draf: false, pelanggan: { nama: d.nama, bukti: null },
          item: [{ menu: d.menu, teks: null, jumlah: d.jumlah, selisih: null, bukti: null }],
          kirim: { tanggal: d.tanggal, frasa_tanggal: null, jam: null, bagian_hari: null, cara: null, alamat: null, bukti: null },
          bayar: { status: null, nominal: null, bukti: null }, ragu: [], pertanyaan: [], perubahanUsaha: d.perubahanUsaha,
        },
      }, { include: [{ association: model.Draft.associations.pesan }] }));
    }
    if (dari("orders")) {
      return semua.pesanan
        .filter((p) => disebut(perintah, /"id" (IN|= ')/, p.id)
          && !(perintah.includes("!= 'batal'") && p.status === "batal")
          && dalamRentang(perintah, "tanggal_kirim", p.tanggalKirim))
        .map((p) => bangun(model.Order, {
          ...p, accountId: akun, cara: "diantar", alamat: null, total: p.jumlah * p.harga, sumber: "chat",
          kutipan: null, catatan: null,
          item: [{ menuItemId: null, namaMenu: p.menu, jumlah: p.jumlah, hargaSatuan: p.harga }],
        }, { include: [{ association: model.Order.associations.item }] }));
    }
    return [];
  };
  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string, opsi?: { plain?: boolean }) => {
    sql.push(perintah);
    // findOne meminta satu baris, findAll meminta daftar.
    return opsi?.plain ? baris(perintah)[0] ?? null : baris(perintah);
  }) as never);

  return { model, sql };
}

async function jawab(isian: Partial<TanyaPesanan>, isi?: Isi, accountId = akun) {
  const db = dbUji(isi);
  const jawaban = await cariJawaban(accountId, tanya(isian), SEKARANG, db.model);
  const sql = [...db.sql];
  // Setiap kueri dikunci ke akun pemanggil, dan hanya membaca.
  for (const perintah of sql) {
    expect(perintah.startsWith("SELECT")).toBe(true);
    expect(perintah).toContain(`'${accountId}'`);
  }
  const pesan = teksJawab(jawaban, TAUTAN);
  for (const satu of pesan) expect(satu.length).toBeLessThanOrEqual(1024);
  expect(pesan[0]).toContain(TAUTAN);
  return { jawaban, pesan, teks: pesan[0], baris: pesan[0].split("\n"), sql, model: db.model };
}

/** Pesanan tambahan milik banyak pelanggan, untuk uji hitung kueri dan panjang. */
const banyak = (n: number, ubahan: Partial<Pesanan> = {}) =>
  Array.from({ length: n }, (_, i) => pesanan(100 + i, 0, ubahan));

describe("B1 daftar masak", () => {
  it("per menu, angkanya sama dengan Hari ini", async () => {
    const { baris, model, jawaban } = await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*DAFTAR MASAK · Minggu, 6 Des*",
        "Total *35 box*",
        "",
        "Paket A · *20 box*",
        "Snack Box · *15 box*",
        "",
        "Lihat Hari ini: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    const web = await ambilHariIni(akun, "2026-12-06", model);
    expect(jawaban).toMatchObject({ daftar: web.daftarMasak, tujuan: "/" });
  });

  it("tanggal tanpa pesanan dan rentang beberapa hari", async () => {
    expect((await jawab({ jenis: "daftar_masak", ...hari("2026-12-07") })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*DAFTAR MASAK · Senin, 7 Des*",
          "Belum ada yang perlu dimasak. Belum ada pesanan disetujui untuk tanggal itu.",
          "",
        ]
      `);
    const rentang = await jawab({ jenis: "daftar_masak", tanggal_dari: "2026-11-30", tanggal_sampai: "2026-12-06" });
    expect(rentang.jawaban).toMatchObject({ tanggal: "2026-12-05", perHari: true });
    expect(rentang.teks).toContain("Daftar masak dihitung per hari.");
  });
});

describe("kapasitas harian di jawaban daftar masak dan jadwal", () => {
  it("menyebut kapasitas bila diisi, dan menyebut lewat", async () => {
    expect((await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") }, { kapasitas: 150 })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*DAFTAR MASAK · Minggu, 6 Des*",
          "Total *35 dari kapasitas 150 box*",
          "",
        ]
      `);
    expect((await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") }, { kapasitas: 30 })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*DAFTAR MASAK · Minggu, 6 Des*",
          "Total *35 dari kapasitas 30 box (lewat 5)*",
          "",
        ]
      `);
    expect((await jawab({ jenis: "jadwal", ...hari("2026-12-06") }, { kapasitas: 30 })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*JADWAL · Minggu, 6 Des*",
          "*2 pesanan* · *35 dari kapasitas 30 box (lewat 5)*",
          "",
        ]
      `);
  });

  it("ada item bersatuan selain box hari itu: box/porsi", async () => {
    expect((await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") }, { kapasitas: 30, satuanLain: true })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*DAFTAR MASAK · Minggu, 6 Des*",
          "Total *35 dari kapasitas 30 box/porsi (lewat 5)*",
          "",
        ]
      `);
    expect((await jawab({ jenis: "jadwal", ...hari("2026-12-06") }, { kapasitas: 150, satuanLain: true })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*JADWAL · Minggu, 6 Des*",
          "*2 pesanan* · *35 dari kapasitas 150 box/porsi*",
          "",
        ]
      `);
  });

  it("tanpa kapasitas, hari kosong, atau disaring menu: kalimat lama", async () => {
    expect((await jawab({ jenis: "jadwal", ...hari("2026-12-06") })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*JADWAL · Minggu, 6 Des*",
        "*2 pesanan* · *35 box*",
        "",
      ]
    `);
    expect((await jawab({ jenis: "jadwal", ...hari("2026-12-07") }, { kapasitas: 30 })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*JADWAL · Senin, 7 Des*",
          "Belum ada kiriman untuk tanggal ini.",
          "",
        ]
      `);
    const menu = await jawab({ jenis: "daftar_masak", ...hari("2026-12-06"), menu: "Paket A" }, { kapasitas: 10 });
    expect(menu.teks).not.toContain("kapasitas");
  });
});

describe("B2 jadwal", () => {
  it("jam, nama, isi, dan status bayar; batal tidak ikut", async () => {
    const { baris } = await jawab({ jenis: "jadwal", ...hari("2026-12-06") });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*JADWAL · Minggu, 6 Des*",
        "*2 pesanan* · *35 box*",
        "",
        "10.00 · *Bu Rina* · Paket A 20 · DP, sisa *Rp200.000*",
        "11.30 · *Pak Sari* · Snack Box 15 · belum bayar *Rp180.000*",
        "",
        "Lihat jadwal: https://contoh.invalid/masuk?t=abc",
      ]
    `);
  });

  it("paling banyak lima baris, sisanya dihitung", async () => {
    const { baris } = await jawab({ jenis: "jadwal", ...hari("2026-12-06") }, { pesanan: banyak(8) });
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*JADWAL · Minggu, 6 Des*",
        "*8 pesanan* · *160 box*",
        "",
      ]
    `);
    expect(baris.filter((b) => /^\d\d\.\d\d · /.test(b))).toHaveLength(5);
    expect(baris).toContain("dan 3 lainnya");
  });

  it("disaring status bayar", async () => {
    const { baris } = await jawab({ jenis: "jadwal", ...hari("2026-12-06"), status_bayar: "dp" });
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Bu Rina*",
        "_Dicari: Minggu, 6 Des; DP._",
        "*Minggu, 6 Des*, jam *10.00* · diantar",
      ]
    `);
  });

  it("tanggal kosong", async () => {
    expect((await jawab({ jenis: "jadwal", ...hari("2026-12-07") })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*JADWAL · Senin, 7 Des*",
        "Belum ada kiriman untuk tanggal ini.",
        "",
      ]
    `);
  });
});

describe("B3 uang masuk", () => {
  it("dua bagian berlabel: kiriman hari ini seperti Hari ini, lalu menurut tanggal bayar", async () => {
    const bayar = [...BAYAR, { orderId: uuid(2, 3), jumlah: 75000, tanggal: "2026-12-05" }];
    const { baris, sql, jawaban, model } = await jawab({ jenis: "uang_masuk", ...hari("2026-12-05") }, {
      bayar, pesanan: [...PESANAN, pesanan(6, 1, { tanggalKirim: "2026-12-05", jumlah: 4 })],
    });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*UANG MASUK · hari ini*",
        "Diterima *Rp575.000* (menurut tanggal bayar)",
        "Untuk kiriman hari ini (sama dengan halaman Hari ini): sudah masuk *Rp0*, belum dibayar *Rp140.000*",
        "",
        "1. *Bu Rina* · Rp500.000",
        "2. *Bu Sari* · Rp75.000",
        "",
        "Lihat Hari ini: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(sql.some((p) => p.includes("BETWEEN '2026-12-05' AND '2026-12-05'"))).toBe(true);
    expect(jawaban).toMatchObject({ kiriman: (await ambilHariIni(akun, "2026-12-05", model)).pembayaran, tujuan: "/" });
  });

  it("hari lain memakai tanggalnya", async () => {
    const { baris, jawaban } = await jawab({ jenis: "uang_masuk", ...hari("2026-12-06") });
    expect(baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*UANG MASUK · Minggu, 6 Des*",
        "Diterima *Rp0* (menurut tanggal bayar)",
      ]
    `);
    expect(jawaban.tujuan).toBe("/pesanan");
  });

  it("rentang beberapa hari hanya menurut tanggal bayar; pembayaran pesanan batal disebut", async () => {
    const bayar = [...BAYAR, { orderId: uuid(2, 5), jumlah: 100000, tanggal: "2026-12-05" }];
    const { baris } = await jawab({ jenis: "uang_masuk", tanggal_dari: "2026-12-04", tanggal_sampai: "2026-12-05" }, { bayar });
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*UANG MASUK · Jumat, 4 Des sampai Sabtu, 5 Des*",
        "Diterima *Rp950.000* (menurut tanggal bayar)",
        "",
      ]
    `);
    expect(baris).toContain("Termasuk Rp100.000 dari pesanan yang sudah dibatalkan.");
  });
});

describe("B4 belum bayar", () => {
  it("daftar dan total semua hasil", async () => {
    const { baris, jawaban } = await jawab({ jenis: "tagihan", status_bayar: "belum_lunas" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*BELUM DIBAYAR*",
        "*Rp380.000* dari 2 pesanan",
        "",
        "1. *Bu Rina* · Minggu, 6 Des · DP, sisa *Rp200.000*",
        "2. *Pak Sari* · Minggu, 6 Des · *Rp180.000*",
        "",
        "Daftar lengkap: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban.tujuan).toBe("/pesanan");
  });

  it("total mencakup yang tidak ditampilkan, juga bila AI memilih jenis pesanan", async () => {
    const { baris } = await jawab({ jenis: "pesanan", status_bayar: "belum_lunas" }, { pesanan: banyak(40), bayar: [] });
    expect(baris.filter((b) => /^\d\. /.test(b))).toHaveLength(5);
    expect(baris).toContain("dan 35 lainnya");
    expect(baris).toContain("*Rp28.000.000* dari 40 pesanan");
  });

  it("sebulan: sama dengan Belum dibayar di Penjualan", async () => {
    const { jawaban, model } = await jawab({
      jenis: "tagihan", tanggal_dari: "2026-12-01", tanggal_sampai: "2026-12-31",
    });
    const web = await ambilPenjualan(akun, "2026-12", model);
    expect(jawaban).toMatchObject({ totalSisa: web.belumDibayar });
  });

  it("nama panjang tidak memotong total dan tautan", async () => {
    const panjang = banyak(9, { namaTampil: "N".repeat(400), customerId: null });
    const { teks, baris } = await jawab({ jenis: "tagihan" }, { pesanan: panjang, bayar: [] });
    expect(teks.length).toBeLessThanOrEqual(1024);
    expect(baris.slice(-2)).toMatchInlineSnapshot(`
      [
        "",
        "Daftar lengkap: https://contoh.invalid/masuk?t=abc",
      ]
    `);
  });

  it("semua lunas tetap memberi baris total", async () => {
    const { baris } = await jawab({ jenis: "tagihan" }, { pesanan: [PESANAN[3]] });
    expect(baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*BELUM DIBAYAR*",
        "Tidak ada pesanan yang belum dibayar.",
      ]
    `);
  });
});

describe("B5 tagihan satu pelanggan", () => {
  it("ringkasan lalu teks tagihan yang sama dengan rincian pesanan di web", async () => {
    const { pesan, jawaban, model } = await jawab({ jenis: "tagihan", nama: "Bu Rina" });
    expect(pesan).toHaveLength(2);
    expect(pesan[0].split("\n")).toEqual([
      "*TAGIHAN · Bu Rina*",
      "Sisa *Rp200.000* dari Rp700.000",
      "",
      `_${TEKS_TAGIHAN_BERIKUT}_`,
      "",
      `Buka pesanan: ${TAUTAN}`,
    ]);
    expect(pesan[1]).toBe((await detailPesanan(akun, uuid(2, 1), model).then((d) => d!.teksTagihan)));
    expect(pesan[1]).not.toContain(TAUTAN);
    expect(jawaban.tujuan).toBe(`/pesanan/${uuid(2, 1)}`);
  });

  it("sudah lunas: satu pesan saja", async () => {
    const { pesan } = await jawab({ jenis: "tagihan", nama: "Bu Sari" });
    expect(pesan).toHaveLength(1);
    expect(pesan[0]).toContain("Tidak ada sisa pembayaran.");
    // Rentang tanpa pesanan tidak boleh terbaca sebagai "semua sudah lunas".
    expect((await jawab({ jenis: "tagihan", nama: "Bu Rina", ...hari("2026-12-20") })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*TAGIHAN · Bu Rina*",
          "Kirim Minggu, 20 Des",
          "Tidak ada sisa pembayaran.",
        ]
      `);
  });

  it("nama tidak ada, nama mirip disarankan, nama ganda diberi pilihan", async () => {
    expect((await jawab({ jenis: "tagihan", nama: "Mbak Dewi" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Mbak Dewi*",
        "Tidak ada pesanan atas nama Mbak Dewi.",
        "",
      ]
    `);
    const mirip = await jawab({ jenis: "tagihan", nama: "Bu Rini" });
    expect(mirip.pesan).toHaveLength(1);
    expect(mirip.baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Bu Rini*",
        "Tidak ada pesanan atas nama Bu Rini.",
      ]
    `);
    const ganda = await jawab({ jenis: "tagihan", nama: "Sari" });
    expect(ganda.pesan).toHaveLength(1);
    expect(ganda.baris.slice(0, 4)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Sari*",
        "Ada *2 pelanggan* yang cocok:",
        "",
        "1. Pak Sari",
      ]
    `);
  });
});

describe("sapaan yang bertentangan tidak dianggap cocok", () => {
  const hanyaPakSari = { pelanggan: [PELANGGAN[1]], pesanan: [PESANAN[1]] };

  it.each(["tagihan", "pesanan", "riwayat"] as const)("%s: diminta Bu Sari, yang ada Pak Sari", async (jenis) => {
    const { pesan, baris } = await jawab({ jenis, nama: "Bu Sari" }, hanyaPakSari);
    expect(pesan).toHaveLength(1);
    expect(baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Bu Sari*",
        "Tidak ada pesanan atas nama Bu Sari.",
      ]
    `);
  });

  it("pelanggan, dan nama tanpa sapaan tetap cocok", async () => {
    expect((await jawab({ jenis: "pelanggan", nama: "Bu Sari" }, hanyaPakSari)).baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Bu Sari*",
        "Tidak ada pelanggan atas nama Bu Sari.",
      ]
    `);
    expect((await jawab({ jenis: "pelanggan", nama: "Sari" }, hanyaPakSari)).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Pak Sari*",
        "Sudah pesan *1 kali*, total *Rp180.000*.",
        "Belum dibayar *Rp180.000*",
      ]
    `);
  });
});

describe("pertanyaan pesanan (isi dan status)", () => {
  it("nama lain pelanggan, dengan rincian bayar", async () => {
    const { baris } = await jawab({ nama: "Bu RT", ...hari("2026-12-06"), topik: "bayar" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*PESANAN · Bu Rina*",
        "_Dicari: Bu Rina; Minggu, 6 Des._",
        "*Minggu, 6 Des*, jam *10.00* · diantar",
        "Paket A × *20 box*",
        "",
        "Total *Rp700.000*",
        "Dibayar Rp500.000",
        "Sisa *Rp200.000* · DP",
        "",
        "Buka pesanan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
  });

  it("tanggal tanpa pesanan", async () => {
    expect((await jawab({ ...hari("2026-12-07") })).baris).toEqual([
      "*PESANAN*", "_Dicari: Senin, 7 Des._", TEKS_TANYA_KOSONG, "", `Lihat daftar pesanan: ${TAUTAN}`,
    ]);
  });
});

describe("B6 penjualan", () => {
  const bulan = { tanggal_dari: "2026-12-01", tanggal_sampai: "2026-12-31" };

  it("ringkasan sama dengan halaman Penjualan", async () => {
    const { baris, jawaban, model } = await jawab({ jenis: "penjualan", ...bulan });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Des 2026*",
        "Penjualan *Rp1.230.000*",
        "3 pesanan · 45 box",
        "",
        "Sudah masuk *Rp850.000*",
        "Belum dibayar *Rp380.000*",
        "",
        "Lihat Penjualan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban).toMatchObject({ data: await ambilPenjualan(akun, "2026-12", model), tujuan: "/penjualan" });
  });

  it("menu terlaris dan pelanggan terbesar, tanpa tanggal memakai bulan berjalan", async () => {
    expect((await jawab({ jenis: "penjualan", topik: "menu_terlaris" })).baris).toMatchInlineSnapshot(`
      [
        "*MENU TERLARIS · Des 2026*",
        "",
        "1. Paket A · *30 box* · Rp1.050.000",
        "2. Snack Box · *15 box* · Rp180.000",
        "",
        "Lihat Penjualan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    // Topik menang walau AI memilih jenis lain.
    expect((await jawab({ jenis: "pelanggan", topik: "pelanggan_terbesar" })).baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN TERBESAR · Des 2026*",
        "",
      ]
    `);
  });

  it("rentang sebagian diberi keterangan; bulan kosong", async () => {
    expect((await jawab({ jenis: "penjualan", ...hari("2026-12-05") })).teks).toContain("dihitung per bulan");
    expect((await jawab({ jenis: "penjualan", ...hari("2027-03-05") })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Mar 2027*",
        "Belum ada penjualan Mar 2027.",
        "",
      ]
    `);
  });
});

describe("B7 pelanggan", () => {
  it("jumlah pesanan dan alamat sama dengan halaman Pelanggan", async () => {
    const { baris, jawaban, model } = await jawab({ jenis: "pelanggan", nama: "Bu Rina" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Bu Rina*",
        "Sudah pesan *2 kali*, total *Rp820.000*.",
        "Belum dibayar *Rp200.000*",
        "Alamat: Jl. Melati 12",
        "",
        "Lihat Pelanggan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    const web = (await daftarPelanggan(akun, undefined, model)).find((p) => p.id === uuid(4, 1));
    expect(jawaban).toMatchObject({ pelanggan: web, tujuan: "/pelanggan" });
  });

  it("alamat saja, alamat kosong, tidak ada, dan pilihan", async () => {
    expect((await jawab({ jenis: "pelanggan", nama: "Bu Rina", topik: "alamat" })).baris.slice(0, 2))
      .toMatchInlineSnapshot(`
        [
          "*PELANGGAN · Bu Rina*",
          "Alamat: Jl. Melati 12",
        ]
      `);
    expect((await jawab({ jenis: "pelanggan", nama: "Pak Sari", topik: "alamat" })).baris[1]).toMatchInlineSnapshot(`"Alamat belum tercatat."`);
    expect((await jawab({ jenis: "pelanggan", nama: "Mbak Dewi" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Mbak Dewi*",
        "Tidak ada pelanggan atas nama Mbak Dewi.",
        "",
      ]
    `);
    expect((await jawab({ jenis: "pelanggan", nama: "Sari" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Sari*",
        "Ada *2 pelanggan* yang cocok:",
        "",
      ]
    `);
  });
});

describe("B8 menu", () => {
  it("harga satu menu lewat alias", async () => {
    expect((await jawab({ jenis: "menu", menu: "pkt a" })).baris).toMatchInlineSnapshot(`
      [
        "*HARGA · Paket A*",
        "*Rp35.000* per box",
        "Isi: Nasi, ayam",
        "",
        "Lihat Menu: https://contoh.invalid/masuk?t=abc",
      ]
    `);
  });

  it("daftar menu dan menu yang tidak ada", async () => {
    expect((await jawab({ jenis: "menu" })).baris).toMatchInlineSnapshot(`
      [
        "*MENU*",
        "*2 menu* aktif",
        "",
        "Paket A · *Rp35.000* per box",
        "Snack Box · *Rp12.000* per box",
        "",
        "Lihat Menu: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect((await jawab({ jenis: "menu", menu: "Tumpeng" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*MENU · Tumpeng*",
        "Tidak ada menu bernama Tumpeng.",
        "",
      ]
    `);
  });
});

describe("butir 10 menu di luar daftar", () => {
  const liwet = [
    ...PESANAN,
    pesanan(6, 2, { menu: "Nasi Liwet", jumlah: 20, harga: 30000 }),
    pesanan(7, 1, { menu: "nasi liwet.", jumlah: 5, harga: 30000 }),
  ];
  it("'siapa pesan nasi liwet?' mencari di nama menu pesanan", async () => {
    const { jawaban } = await jawab({ jenis: "pesanan", menu: "nasi liwet" }, { pesanan: liwet });
    expect(jawaban).toMatchObject({ jenis: "pesanan", total: 2 });
    if (jawaban.jenis !== "pesanan") throw new Error(jawaban.jenis);
    expect(jawaban.pesanan.map((satu) => satu.namaTampil).sort()).toMatchInlineSnapshot(`
      [
        "Bu Sari",
        "Pak Sari",
      ]
    `);
  });
  it("daftar masak mengelompokkan nama menu lain yang dinormalkan", async () => {
    const { jawaban } = await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") }, { pesanan: liwet });
    if (jawaban.jenis !== "daftar_masak") throw new Error(jawaban.jenis);
    expect(jawaban.daftar).toContainEqual({ namaMenu: "Nasi Liwet", jumlah: 25 });
  });
});

describe("B9 belum dicek", () => {
  it("draf menunggu yang sama dengan halaman Perlu dicek", async () => {
    const { baris, jawaban, model } = await jawab({ jenis: "belum_dicek" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*PERLU DICEK*",
        "*1 kartu* menunggu",
        "",
        "1. Pesanan baru · *Mbak Ayu* · Snack Box 25 · Selasa, 8 Des",
        "",
        "Lihat Perlu dicek: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban).toMatchObject({ draf: await daftarDraf(akun, model), tujuan: `/cek/${uuid(3, 1)}` });
  });

  it("tidak ada yang menunggu", async () => {
    expect((await jawab({ jenis: "belum_dicek" }, { draf: [] })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PERLU DICEK*",
        "Tidak ada yang perlu dicek.",
        "",
      ]
    `);
  });

  it("6 menyaring perubahan pelanggan/menu lewat nama, tanpa mengelompokkannya sebagai tanggal kosong", async () => {
    const dataPelanggan: typeof DRAF[number] = {
      ...DRAF[0], id: uuid(3, 2), jenis: "ubah_pelanggan", nama: "", tanggal: null,
      perubahanUsaha: { aksi: "alamat", id: PELANGGAN[0].id, nama: "Bu Rina", lama: null, baru: "Jl. Kenanga 5" },
    };
    const dataMenu: typeof DRAF[number] = {
      ...DRAF[0], id: uuid(3, 3), jenis: "ubah_menu", nama: "", tanggal: null,
      perubahanUsaha: { aksi: "harga", id: MENU[0].id, nama: "Paket A", lama: 35000, baru: 37000, satuan: "box" },
    };
    const isi = { draf: [...DRAF, dataPelanggan, dataMenu] };
    expect((await jawab({ jenis: "belum_dicek", nama: "Bu Rina" }, isi)).teks)
      .toContain("Perubahan pelanggan · *Bu Rina*");
    expect((await jawab({ jenis: "belum_dicek", nama: "Paket A" }, isi)).teks)
      .toContain("Perubahan menu · *Paket A*");
    expect((await jawab({ jenis: "belum_dicek", ...hari("2026-12-08") }, isi)).jawaban)
      .toMatchObject({ tanpaTanggal: 0, draf: [{ id: DRAF[0].id }] });
  });
});

describe("B10 riwayat", () => {
  it("perubahan dari order_events, waktu WIB", async () => {
    const { baris, sql } = await jawab({ jenis: "riwayat", nama: "Bu Rina" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*RIWAYAT · Bu Rina*",
        "Perubahan terbaru:",
        "",
        "Sabtu, 5 Des 09.00 (kirim Minggu, 6 Des) · Pesanan diubah. Alasan: tambah 5",
        "Rabu, 18 Nov 10.30 (kirim Jumat, 20 Nov) · Pesanan dibuat dari draf.",
        "",
        "Buka pesanan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(sql.some((p) => p.includes('"order_events"'))).toBe(true);
  });

  it("tanpa nama memakai Perubahan terbaru; nama tidak ada", async () => {
    expect((await jawab({ jenis: "riwayat" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*RIWAYAT*",
        "Perubahan terbaru:",
        "",
      ]
    `);
    expect((await jawab({ jenis: "riwayat", nama: "Mbak Dewi" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Mbak Dewi*",
        "Tidak ada pesanan atas nama Mbak Dewi.",
        "",
      ]
    `);
  });
});

describe("B11 excel", () => {
  it("tautan ke halaman dengan tombol Unduh Excel, tanpa kueri", async () => {
    const { baris, jawaban, sql } = await jawab({ jenis: "excel" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*UNDUH EXCEL*",
        "Berkas Excel diunduh dari halaman Penjualan lewat tombol Unduh Excel.",
        "",
        "Buka Penjualan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban.tujuan).toBe("/penjualan");
    expect(sql).toHaveLength(0);
  });
});

const SEMUA_SKENARIO: Partial<TanyaPesanan>[] = [
  { jenis: "daftar_masak" }, { jenis: "jadwal" }, { jenis: "uang_masuk" }, { jenis: "tagihan" },
  { jenis: "tagihan", nama: "Bu Rina" }, { jenis: "pesanan" }, { jenis: "pesanan", nama: "Bu Rina" },
  { jenis: "penjualan" }, { jenis: "pelanggan", nama: "Bu Rina" }, { jenis: "menu" }, { jenis: "belum_dicek" },
  { jenis: "riwayat" }, { jenis: "riwayat", nama: "Bu Rina" },
  { jenis: "pesanan", menu: "Paket A" }, { jenis: "tagihan", nama: "Bu Rina", menu: "Paket A" },
  { jenis: "jadwal", menu: "Paket A" }, { jenis: "penjualan", nama: "Bu Rina" },
];

describe("isolasi akun dan jumlah kueri", () => {
  it.each(SEMUA_SKENARIO)("akun lain: %o", async (isian) => {
    const { sql } = await jawab(isian, undefined, akunLain);
    expect(sql.length).toBeGreaterThan(0);
    for (const perintah of sql) expect(perintah).not.toContain(`"account_id" = '${akun}'`);
  });

  it.each(SEMUA_SKENARIO)("tanpa N+1: %o", async (isian) => {
    const sedikit = (await jawab(isian)).sql.length;
    await sequelize!.close();
    const tambahan = banyak(30, { tanggalKirim: "2026-12-05" });
    const ramai = (await jawab(isian, {
      pesanan: [...PESANAN, ...tambahan],
      bayar: [...BAYAR, ...tambahan.map(({ id }) => ({ orderId: id, jumlah: 1000, tanggal: "2026-12-05" }))],
      draf: Array.from({ length: 12 }, (_, i) => ({ ...DRAF[0], id: uuid(3, i + 2) })),
    })).sql.length;
    // Data tambahan boleh memunculkan satu kueri lanjutan (hasil yang semula kosong), bukan per baris.
    expect(ramai).toBeLessThanOrEqual(sedikit + 2);
    expect(ramai).toBeLessThanOrEqual(8);
  });
});

describe("temuan 1: nama sama dibedakan per pelanggan", () => {
  const dua = [PELANGGAN[0], { id: uuid(4, 9), nama: "Bu Rina", namaLain: [], alamat: "Jl. Anggrek 7", telepon: null }];
  const milikKedua = pesanan(9, 0, { customerId: uuid(4, 9), tanggalKirim: "2026-12-10" });
  const isi = { pelanggan: dua, pesanan: [PESANAN[0], milikKedua] };

  it.each(["tagihan", "pesanan", "riwayat", "pelanggan"] as const)("%s: pilihan dengan alamat, tidak digabung", async (jenis) => {
    const { pesan, baris } = await jawab({ jenis, nama: "Bu Rina" }, isi);
    expect(pesan).toHaveLength(1);
    expect(baris.slice(0, 4)).toMatchInlineSnapshot(`
      [
        "*PELANGGAN · Bu Rina*",
        "Ada *2 pelanggan* yang cocok:",
        "",
        "1. Bu Rina (Jl. Melati 12)",
      ]
    `);
  });

  it("tanpa alamat dibedakan lewat tanggal kiriman", async () => {
    const polos = dua.map((p) => ({ ...p, alamat: null }));
    const { teks } = await jawab({ jenis: "tagihan", nama: "Bu Rina" }, { ...isi, pelanggan: polos as typeof PELANGGAN });
    expect(teks).toContain("Bu Rina (kiriman terakhir Minggu, 6 Des)");
    expect(teks).toContain("Bu Rina (kiriman terakhir Kamis, 10 Des)");
  });

  it("pelanggan yang hanya punya pesanan batal tidak dicocokkan atau ditawarkan", async () => {
    const batal = { pelanggan: dua, pesanan: [PESANAN[0], { ...milikKedua, status: "batal" as const }] };
    const { baris, jawaban } = await jawab({ jenis: "tagihan", nama: "Bu Rina" }, batal);
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*TAGIHAN · Bu Rina*",
        "Sisa *Rp200.000* dari Rp700.000",
        "",
      ]
    `);
    expect(jawaban).toMatchObject({ totalSisa: 200000 });
    const hanyaBatal = await jawab({ jenis: "pesanan", nama: "Bu Rina" }, { pesanan: [PESANAN[4]] });
    expect(hanyaBatal.baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Bu Rina*",
        "Tidak ada pesanan atas nama Bu Rina.",
      ]
    `);
  });

  it("saran mirip tetap jalan, tetapi bukan ke pelanggan tanpa pesanan aktif", async () => {
    expect((await jawab({ jenis: "pesanan", nama: "Rini" })).baris[1]).toMatchInlineSnapshot(`"Tidak ada pesanan atas nama Rini."`);
    expect((await jawab({ jenis: "pelanggan", nama: "Rini" })).baris[1]).toMatchInlineSnapshot(`"Tidak ada pelanggan atas nama Rini."`);
    for (const jenis of ["pesanan", "pelanggan"] as const) {
      const { baris } = await jawab({ jenis, nama: "Rini" }, { pesanan: [PESANAN[4]] });
      expect(baris.join("\n")).not.toContain("Maksudnya");
    }
  });

  it("pesanan tanpa data pelanggan digabung ke satu pelanggan senama", async () => {
    const lepas = pesanan(8, 0, { customerId: null });
    const { jawaban } = await jawab({ jenis: "tagihan", nama: "Bu Rina" }, { pesanan: [PESANAN[0], lepas] });
    expect(jawaban).toMatchObject({ jenis: "tagihan", total: 2, totalSisa: 900000 });
  });

  it("B6 riwayat orang yang seluruh pesanannya batal tetap dijawab, daftar pesanan tidak", async () => {
    const isi = { pesanan: [PESANAN[4]] };
    const { jawaban, sql } = await jawab({ jenis: "riwayat", nama: "Bu Rina" }, isi);
    expect(jawaban).toMatchObject({ jenis: "riwayat", nama: "Bu Rina" });
    expect(sql.find((p) => p.includes('"order_events"'))).toContain(uuid(2, 5));
    expect((await jawab({ jenis: "pesanan", nama: "Bu Rina" }, isi)).jawaban).toMatchObject({ jenis: "tidak_ada" });
  });

  it("riwayat orang yang jelas tetap memuat pesanannya yang batal", async () => {
    const { sql } = await jawab({ jenis: "riwayat", nama: "Bu Rina" });
    expect(sql.find((p) => p.includes('"order_events"'))).toContain(uuid(2, 5));
  });
});

describe("temuan 2: saringan menu", () => {
  const besok = hari("2026-12-06");

  it("pesanan, belum bayar, dan tagihan lewat alias", async () => {
    const daftar = await jawab({ jenis: "pesanan", menu: "snek", ...besok });
    expect(daftar.baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PESANAN · Pak Sari*",
        "_Dicari: Minggu, 6 Des; pesanan berisi Snack Box._",
      ]
    `);
    const belum = await jawab({ jenis: "tagihan", menu: "pkt a" });
    expect(belum.teks).toContain("*Rp200.000* dari 1 pesanan");
    expect(belum.teks).toContain("pesanan berisi Paket A");
    expect(belum.teks).not.toContain("Pak Sari");
    const tagih = await jawab({ jenis: "tagihan", nama: "Bu Rina", menu: "Snack Box" });
    expect(tagih.pesan).toHaveLength(1);
    expect(tagih.baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*TAGIHAN · Bu Rina*",
        "Berisi Snack Box",
        "Tidak ada sisa pembayaran.",
      ]
    `);
  });

  it("jadwal dan daftar masak hanya menghitung menu itu", async () => {
    expect((await jawab({ jenis: "jadwal", menu: "Paket A", ...besok })).baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*JADWAL · Minggu, 6 Des, Paket A*",
        "*1 pesanan* berisi Paket A · *20 box*",
      ]
    `);
    expect((await jawab({ jenis: "daftar_masak", menu: "snek", ...besok })).baris.slice(0, 2))
      .toMatchInlineSnapshot(`
        [
          "*DAFTAR MASAK · Minggu, 6 Des, Snack Box*",
          "Total *15 box*",
        ]
      `);
  });

  it("menu tidak dikenal atau tidak jelas tidak ditebak", async () => {
    expect((await jawab({ jenis: "jadwal", menu: "Tumpeng" })).baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*MENU · Tumpeng*",
        "Tidak ada menu bernama Tumpeng.",
        "",
      ]
    `);
    const sebagian = await jawab({ jenis: "pesanan", menu: "Box" });
    expect(sebagian.baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*MENU · Box*",
        "Tidak ada menu bernama Box.",
      ]
    `);
  });

  it("penjualan menjelaskan bahwa menu belum bisa disaring", async () => {
    const { teks, baris } = await jawab({ jenis: "penjualan", menu: "Paket A" });
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Des 2026*",
        "Penjualan *Rp1.230.000*",
        "3 pesanan · 45 box",
      ]
    `);
    expect(teks).toContain("Penjualan belum bisa disaring per menu. Angka ini untuk semua menu.");
  });
});

describe("temuan 3: penjualan per orang dan per bulan", () => {
  const rentang = (tanggal_dari: string, tanggal_sampai: string) => ({ jenis: "penjualan" as const, tanggal_dari, tanggal_sampai });

  it("penjualan seseorang dihitung dalam bulan itu, bukan sepanjang masa", async () => {
    const ini = await jawab({ ...rentang("2026-12-01", "2026-12-31"), nama: "Bu Rina" });
    expect(ini.baris).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Bu Rina, Des 2026*",
        "Penjualan *Rp700.000*",
        "1 pesanan · 20 box",
        "",
        "Sudah masuk *Rp500.000*",
        "Belum dibayar *Rp200.000*",
        "",
        "Lihat Penjualan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect((await jawab({ ...rentang("2026-11-01", "2026-11-30"), nama: "Bu Rina" })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*PENJUALAN · Bu Rina, Nov 2026*",
          "Penjualan *Rp120.000*",
          "1 pesanan · 10 box",
        ]
      `);
    expect((await jawab({ ...rentang("2027-01-01", "2027-01-31"), nama: "Bu Rina" })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*PENJUALAN · Bu Rina, Jan 2027*",
          "Belum ada penjualan Jan 2027 dari Bu Rina.",
          "",
        ]
      `);
  });

  it("rentang lintas bulan memakai bulan tanggal akhir dan menyebutkannya", async () => {
    const { baris, teks } = await jawab(rentang("2026-11-20", "2026-12-05"));
    expect(baris.slice(0, 3)).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Des 2026*",
        "Penjualan *Rp1.230.000*",
        "3 pesanan · 45 box",
      ]
    `);
    expect(teks).toContain("Yang ditampilkan hanya Des 2026, bulan tanggal akhir.");
    expect((await jawab({ jenis: "penjualan", tanggal_dari: "2026-11-01" })).teks).toContain("hanya Des 2026");
  });

  it.each([
    ["2026-12-01", "2026-12-31", false], ["2027-02-01", "2027-02-28", false], ["2028-02-01", "2028-02-29", false],
    ["2026-12-01", "2026-12-28", true], ["2028-02-01", "2028-02-28", true], ["2026-11-01", "2026-11-30", false],
  ])("%s sampai %s, sebagian: %s", async (dari, sampai, sebagian) => {
    expect((await jawab(rentang(dari, sampai))).jawaban).toMatchObject({ rentang: sebagian ? "sebagian" : null });
  });

  it("pelanggan dengan tanggal disebut menyatakan angkanya sepanjang waktu", async () => {
    expect((await jawab({ jenis: "pelanggan", nama: "Bu Rina", ...hari("2026-12-05") })).teks)
      .toContain("dihitung dari semua waktu");
  });
});

describe("temuan 4: ubah di web, laba, dan pesanan batal", () => {
  it.each([
    [{ topik: "ubah_menu", menu: "Paket A" }, "/menu"],
    [{ topik: "ubah_pelanggan", nama: "Bu Rina" }, "/pelanggan"],
    [{ topik: "hapus" }, "/pesanan"],
    [{ menu: "Paket A" }, "/menu"],
  ] as const)("ubah di web %o menaut ke %s tanpa mengklaim apa pun", async (isian, tujuan) => {
    const { pesan, jawaban, sql } = await jawab({ jenis: "ubah_di_web", ...isian });
    expect(pesan).toMatchInlineSnapshot(`
      [
        "*TIDAK DIPROSES · Ubah di web*
      Belum bisa diubah lewat chat.

      Ubah di web: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban.tujuan).toBe(tujuan);
    expect(sql).toHaveLength(0);
  });

  it("untung dijawab bukan laba, lalu angka penjualan", async () => {
    const { baris } = await jawab({ jenis: "penjualan", topik: "laba" });
    expect(baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PENJUALAN · Des 2026*",
        "_CATHETEN mencatat penjualan, bukan laba, karena biaya bahan belum dicatat._",
      ]
    `);
  });

  it("pesanan batal diarahkan ke halaman Pesanan", async () => {
    const { baris, jawaban } = await jawab({ jenis: "pesanan", topik: "batal" });
    expect(baris).toMatchInlineSnapshot(`
      [
        "*PESANAN · Dibatalkan*",
        "Pesanan yang dibatalkan tidak dirinci lewat chat. Lihat tab Semua di halaman Pesanan.",
        "",
        "Lihat daftar pesanan: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect(jawaban.tujuan).toBe("/pesanan");
  });
});

describe("temuan 5: rentang satu ujung dan tanggal pada riwayat serta draf", () => {
  it("jadwal mulai besok mencakup semua sesudahnya", async () => {
    const { baris, sql } = await jawab({ jenis: "jadwal", tanggal_dari: "2026-12-06" });
    expect(baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*PESANAN*",
        "_Dicari: mulai Minggu, 6 Des._",
      ]
    `);
    expect(sql[0]).toContain(">= '2026-12-06'");
    expect(sql[0]).not.toContain("<=");
  });

  it("jadwal sampai suatu hari dimulai hari ini", async () => {
    expect((await jawab({ jenis: "jadwal", tanggal_sampai: "2026-12-06" })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*PESANAN*",
          "_Dicari: Sabtu, 5 Des sampai Minggu, 6 Des._",
          "*2 pesanan* cocok",
        ]
      `);
  });

  it("uang masuk sejak dan sampai", async () => {
    expect((await jawab({ jenis: "uang_masuk", tanggal_dari: "2026-12-01" })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*UANG MASUK · Selasa, 1 Des sampai Sabtu, 5 Des*",
          "Diterima *Rp850.000* (menurut tanggal bayar)",
          "",
        ]
      `);
    expect((await jawab({ jenis: "uang_masuk", tanggal_sampai: "2026-12-04" })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*UANG MASUK · sampai Jumat, 4 Des*",
          "Diterima *Rp470.000* (menurut tanggal bayar)",
          "",
        ]
      `);
  });

  it("daftar masak satu ujung dijawab per hari dengan keterangan", async () => {
    const { jawaban, teks } = await jawab({ jenis: "daftar_masak", tanggal_dari: "2026-12-06" });
    expect(jawaban).toMatchObject({ tanggal: "2026-12-06", perHari: true });
    expect(teks).toContain("Daftar masak dihitung per hari.");
  });

  it("riwayat menyatakan saringan tanggal diabaikan", async () => {
    expect((await jawab({ jenis: "riwayat", nama: "Bu Rina", ...hari("2026-12-05") })).baris.slice(0, 2)).toMatchInlineSnapshot(`
      [
        "*RIWAYAT · Bu Rina*",
        "_Riwayat belum bisa disaring menurut tanggal. Berikut yang terbaru._",
      ]
    `);
  });

  it("belum dicek disaring menurut tanggal kirim", async () => {
    const draf = [DRAF[0], { ...DRAF[0], id: uuid(3, 2), nama: "Mas Tio", tanggal: null }];
    const cocok = await jawab({ jenis: "belum_dicek", ...hari("2026-12-08") }, { draf });
    expect(cocok.baris).toMatchInlineSnapshot(`
      [
        "*PERLU DICEK*",
        "*1 kartu* menunggu untuk kirim Selasa, 8 Des",
        "",
        "1. Pesanan baru · *Mbak Ayu* · Snack Box 25 · Selasa, 8 Des",
        "",
        "Ada 1 lagi yang belum punya tanggal kirim.",
        "",
        "Lihat Perlu dicek: https://contoh.invalid/masuk?t=abc",
      ]
    `);
    expect((await jawab({ jenis: "belum_dicek", ...hari("2026-12-09") })).baris.slice(0, 3))
      .toMatchInlineSnapshot(`
        [
          "*PERLU DICEK*",
          "Tidak ada yang perlu dicek untuk kirim Rabu, 9 Des.",
          "",
        ]
      `);
  });
});

describe("temuan 6: urutan daftar masak dan pemotongan", () => {
  it("daftar masak terbanyak dulu, seperti web", async () => {
    const isi = { pesanan: [PESANAN[0], { ...PESANAN[1], jumlah: 50 }] };
    expect((await jawab({ jenis: "daftar_masak", ...hari("2026-12-06") }, isi)).baris.slice(1, 3))
      .toMatchInlineSnapshot(`
        [
          "Total *70 box*",
          "",
        ]
      `);
  });

  it("teks tagihan yang tidak muat utuh tidak ikut, dan disebut", async () => {
    const panjang = banyak(5, { menu: "M".repeat(300), jumlah: 1 });
    const { pesan, teks } = await jawab({ jenis: "tagihan", nama: "Bu Rina" }, { pesanan: panjang, bayar: [] });
    const terusan = pesan[1].split("\n\n");
    expect(terusan.length).toBeGreaterThan(0);
    expect(terusan.length).toBeLessThan(5);
    for (const satu of terusan) expect(satu.endsWith("Terima kasih.")).toBe(true);
    expect(teks).toContain(`hanya untuk ${terusan.length} dari 5 pesanan`);
    expect(teks.endsWith(TAUTAN)).toBe(true);
  });

  it("satu teks tagihan pun tidak muat: tidak dikirim terpotong", async () => {
    const raksasa = banyak(1, { menu: "M".repeat(1100), jumlah: 1 });
    const { pesan, teks } = await jawab({ jenis: "tagihan", nama: "Bu Rina" }, { pesanan: raksasa, bayar: [] });
    expect(pesan).toHaveLength(1);
    expect(teks).toContain("Teks tagihan terlalu panjang untuk chat. Salin dari halaman pesanan.");
    expect(teks.endsWith(TAUTAN)).toBe(true);
  });
});
