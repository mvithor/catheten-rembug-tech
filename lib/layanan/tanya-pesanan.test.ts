import { Sequelize } from "sequelize";
import { afterEach, describe, expect, it, vi } from "vitest";
import { siapkanModel } from "@/db/models";
import { opsiKoneksi } from "@/lib/db/koneksi";
import type { PesananRingkas, TanyaPesanan } from "@/lib/kontrak";
import { TEKS_TANYA_KOSONG, teksJawabanTanya } from "@/lib/wa/teks";
import {
  cariPesananTanya, MAKS_HASIL_TANYA, namaCocok, rapikanTanya, statusCocok, susunHasilTanya,
} from "./tanya-pesanan";

const akun = "10000000-0000-4000-8000-000000000000";
const uuid = (awalan: number, nomor: number) => `${awalan}0000000-0000-4000-8000-${String(nomor).padStart(12, "0")}`;
// Sabtu, 5 Des 2026, 10.00 WIB.
const SEKARANG = new Date("2026-12-05T10:00:00+07:00");
const TAUTAN = "https://contoh.invalid/masuk?t=abc";

const tanya = (ubahan: Partial<TanyaPesanan> = {}): TanyaPesanan => ({
  nama: null, tanggal_dari: null, tanggal_sampai: null, status_bayar: null, topik: null, ...ubahan,
});

function ringkas(n: number, ubahan: Partial<PesananRingkas> = {}): PesananRingkas {
  return {
    id: uuid(2, n), namaTampil: `Pelanggan ${n}`, tanggalKirim: "2026-12-06", jamKirim: "10:00", cara: "diantar",
    alamat: null, status: "aktif", sumber: "chat", item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }],
    totalBox: 20, total: 700000, dibayar: 200000, sisa: 500000, statusBayar: "dp", ...ubahan,
  };
}

describe("formulir tanya dari AI", () => {
  it("merapikan nama kosong dan menukar rentang terbalik", () => {
    expect(rapikanTanya(tanya({ nama: "  ", tanggal_dari: "2026-12-06", tanggal_sampai: "2026-11-30" })))
      .toEqual({ nama: null, dari: "2026-11-30", sampai: "2026-12-06", statusBayar: null, topik: null });
    expect(rapikanTanya(null)).toEqual({ nama: null, dari: null, sampai: null, statusBayar: null, topik: null });
    expect(rapikanTanya(tanya({ nama: " Bu Rina ", status_bayar: "belum_lunas", topik: "bayar" })))
      .toMatchObject({ nama: "Bu Rina", statusBayar: "belum_lunas", topik: "bayar" });
  });

  it.each([
    ["Bu Rina", ["Rina"], true],
    ["rina", ["Bu Rina Wati"], true],
    ["Bu Rina", ["Ibu R", "bu rina"], true],
    ["Bu Rina", ["Bu Rini"], false],
    ["Rina Wati", ["Bu Rina"], false],
    ["", ["Bu Rina"], false],
  ] as const)("nama %j cocok dengan %j: %s", (cari, nama, harap) => {
    expect(namaCocok(cari, [...nama])).toBe(harap);
  });

  it.each([
    ["belum_bayar", null, true],
    ["lunas", "belum_lunas", false],
    ["dp", "belum_lunas", true],
    ["belum_bayar", "belum_lunas", true],
    ["dp", "lunas", false],
    ["lunas", "lunas", true],
    ["belum_bayar", "dp", false],
  ] as const)("status %s dengan saringan %s: %s", (status, saring, harap) => {
    expect(statusCocok(status, saring)).toBe(harap);
  });
});

describe("susun hasil tanya", () => {
  const saring = rapikanTanya(tanya({ tanggal_dari: "2026-11-30", tanggal_sampai: "2026-12-06" }));

  it("nol, satu, dan banyak: paling banyak lima dengan total asli", () => {
    expect(susunHasilTanya([], saring, "2026-12-05")).toEqual({ saring, pesanan: [], total: 0 });
    expect(susunHasilTanya([ringkas(1)], saring, "2026-12-05").pesanan).toHaveLength(1);
    const banyak = susunHasilTanya(Array.from({ length: 7 }, (_, i) => ringkas(i + 1)), saring, "2026-12-05");
    expect(banyak.pesanan).toHaveLength(MAKS_HASIL_TANYA);
    expect(banyak.total).toBe(7);
  });

  it("menyaring status bayar dan melewati pesanan batal", () => {
    const pesanan = [
      ringkas(1, { statusBayar: "lunas", sisa: 0 }),
      ringkas(2, { statusBayar: "belum_bayar" }),
      ringkas(3),
      ringkas(4, { status: "batal", statusBayar: "belum_bayar" }),
    ];
    const hasil = susunHasilTanya(pesanan, { ...saring, statusBayar: "belum_lunas" }, "2026-12-05");
    expect(hasil.pesanan.map((p) => p.namaTampil)).toEqual(["Pelanggan 2", "Pelanggan 3"]);
    expect(susunHasilTanya(pesanan, { ...saring, statusBayar: "lunas" }, "2026-12-05").total).toBe(1);
  });

  it("tanpa rentang: yang akan datang dulu, lalu yang lampau terbaru", () => {
    const pesanan = ["2026-12-01", "2026-12-04", "2026-12-06", "2026-12-09"]
      .map((tanggalKirim, i) => ringkas(i + 1, { tanggalKirim }));
    const hasil = susunHasilTanya(pesanan, rapikanTanya(null), "2026-12-05");
    expect(hasil.pesanan.map((p) => p.tanggalKirim)).toEqual(["2026-12-06", "2026-12-09", "2026-12-04", "2026-12-01"]);
  });
});

let sequelize: Sequelize | undefined;
afterEach(async () => {
  await sequelize?.close();
  sequelize = undefined;
});

/** SQL asli Sequelize dengan jawaban tiruan; tidak ada koneksi jaringan. */
function dbUji() {
  sequelize = new Sequelize(opsiKoneksi("postgresql://fixture@invalid.example/contoh"));
  const model = siapkanModel(sequelize);
  const { Order, Customer } = model;
  const sql: string[] = [];
  const calon = [
    { id: uuid(2, 1), namaTampil: "Ibu R", customerId: uuid(4, 1) },
    { id: uuid(2, 2), namaTampil: "Rina", customerId: null },
    { id: uuid(2, 3), namaTampil: "Pak Budi", customerId: uuid(4, 2) },
  ];
  const pesanan = (id: string[]) => calon.filter((satu) => id.includes(satu.id)).map((satu, i) => Order.build({
    ...satu, accountId: akun, tanggalKirim: `2026-12-0${i + 4}`, jamKirim: "10:00:00", cara: "diambil", alamat: null,
    status: "aktif", total: 100000, sumber: "chat", kutipan: null, catatan: null,
    item: [{ accountId: akun, orderId: satu.id, menuItemId: null, namaMenu: "Snack Box", jumlah: 10, hargaSatuan: 10000 }],
  } as never, { raw: true, include: [{ association: Order.associations.item }] }));

  vi.spyOn(sequelize, "query").mockImplementation((async (perintah: string) => {
    sql.push(perintah);
    if (perintah.includes("SUM(")) return [{ orderId: uuid(2, 1), dibayar: "40000" }];
    if (perintah.includes('FROM "public"."customers"')) {
      return [
        Customer.build({ id: uuid(4, 1), nama: "Ibu R", namaLain: ["Bu Rina"] } as never, { raw: true }),
        Customer.build({ id: uuid(4, 2), nama: "Pak Budi", namaLain: [] } as never, { raw: true }),
      ];
    }
    if (perintah.includes('"order_items"')) {
      return pesanan(calon.map(({ id }) => id).filter((id) => perintah.includes(id) || !perintah.includes("IN (")));
    }
    if (perintah.includes('FROM "public"."orders"')) return calon.map((satu) => Order.build(satu as never, { raw: true }));
    return [];
  }) as never);

  return { model, sql };
}

describe("kueri tanya pesanan", () => {
  it("tanpa nama: dua kueri milik akun dengan rentang tanggal dan tanpa pesanan batal", async () => {
    const { model, sql } = dbUji();
    const hasil = await cariPesananTanya(akun, tanya({ tanggal_dari: "2026-11-30", tanggal_sampai: "2026-12-06" }), SEKARANG, model);
    expect(sql).toHaveLength(2);
    for (const perintah of sql) expect(perintah).toContain(`"account_id" = '${akun}'`);
    expect(sql[0]).toContain(">= '2026-11-30'");
    expect(sql[0]).toContain("<= '2026-12-06'");
    expect(sql[0]).toContain("!= 'batal'");
    expect(hasil.total).toBe(3);
  });

  it("tanpa rentang: hanya 90 hari ke belakang", async () => {
    const { model, sql } = dbUji();
    await cariPesananTanya(akun, null, SEKARANG, model);
    expect(sql[0]).toContain(">= '2026-09-06'");
  });

  it("dengan nama: cocok lewat nama tampil dan nama lain pelanggan, empat kueri milik akun", async () => {
    const { model, sql } = dbUji();
    const hasil = await cariPesananTanya(akun, tanya({ nama: "Bu Rina" }), SEKARANG, model);
    expect(sql).toHaveLength(4);
    for (const perintah of sql) expect(perintah).toContain(`"account_id" = '${akun}'`);
    expect(hasil.pesanan.map((p) => p.id).sort()).toEqual([uuid(2, 1), uuid(2, 2)]);
    expect(sql[2]).not.toContain(uuid(2, 3));
    expect(hasil.pesanan.find((p) => p.id === uuid(2, 1))).toMatchObject({ dibayar: 40000, sisa: 60000, statusBayar: "dp" });
  });

  it("nama tanpa kecocokan: berhenti setelah dua kueri", async () => {
    const { model, sql } = dbUji();
    const hasil = await cariPesananTanya(akun, tanya({ nama: "Mbak Dewi" }), SEKARANG, model);
    expect(hasil).toMatchObject({ pesanan: [], total: 0 });
    expect(sql).toHaveLength(2);
  });

  it("akun lain tidak ikut: setiap kueri dikunci ke akun pemanggil", async () => {
    const lain = "90000000-0000-4000-8000-000000000000";
    const { model, sql } = dbUji();
    await cariPesananTanya(lain, tanya({ nama: "Bu Rina" }), SEKARANG, model);
    expect(sql.length).toBeGreaterThan(0);
    for (const perintah of sql) {
      expect(perintah).toContain(`"account_id" = '${lain}'`);
      expect(perintah).not.toContain(akun);
    }
  });
});

describe("templat jawaban tanya", () => {
  const saring = { nama: null, dari: null, sampai: null, statusBayar: null };

  it("nol hasil", () => {
    expect(teksJawabanTanya({ saring, pesanan: [], total: 0, tautan: TAUTAN }))
      .toBe(`${TEKS_TANYA_KOSONG}\nLihat daftar pesanan: ${TAUTAN}`);
  });

  it("satu hasil: nama, waktu, item, total, dibayar, sisa, status", () => {
    const teks = teksJawabanTanya({
      saring: { ...saring, nama: "Bu Rina", dari: "2026-12-04", sampai: "2026-12-04" },
      pesanan: [ringkas(1, { namaTampil: "Bu Rina", tanggalKirim: "2026-12-04" })], total: 1, tautan: TAUTAN,
    });
    expect(teks).toBe([
      "Dicari: Bu Rina; Jumat, 4 Des.",
      "Bu Rina",
      "Jumat, 4 Des, jam 10.00, diantar",
      "Paket A x 20",
      "Total: Rp700.000",
      "Dibayar: Rp200.000",
      "Sisa: Rp500.000",
      "Status: DP",
      `Buka pesanan: ${TAUTAN}`,
    ].join("\n"));
  });

  it("banyak hasil: daftar ringkas dan sisa yang tidak tampil", () => {
    const pesanan = [
      ringkas(1, { statusBayar: "belum_bayar", sisa: 700000, dibayar: 0 }),
      ringkas(2, { jamKirim: null }),
    ];
    const teks = teksJawabanTanya({
      saring: { ...saring, dari: "2026-11-30", sampai: "2026-12-06", statusBayar: "belum_lunas" },
      pesanan, total: 7, tautan: TAUTAN,
    });
    expect(teks.split("\n")).toEqual([
      "Dicari: Senin, 30 Nov sampai Minggu, 6 Des; belum lunas.",
      "7 pesanan cocok:",
      "- Minggu, 6 Des 10.00 Pelanggan 1: Paket A 20; belum bayar Rp700.000",
      "- Minggu, 6 Des Pelanggan 2: Paket A 20; DP, sisa Rp500.000",
      "dan 5 lainnya.",
      `Lihat daftar pesanan: ${TAUTAN}`,
    ]);
  });

  it("paling panjang 1024 karakter dengan tautan tetap utuh", () => {
    const panjang = ringkas(1, { namaTampil: "N".repeat(300), item: Array.from({ length: 20 }, () => ({ namaMenu: "M".repeat(30), jumlah: 1, hargaSatuan: 1 })) });
    const teks = teksJawabanTanya({ saring, pesanan: Array(5).fill(panjang), total: 9, tautan: TAUTAN });
    expect(teks.length).toBeLessThanOrEqual(1024);
    expect(teks.endsWith(`Lihat daftar pesanan: ${TAUTAN}`)).toBe(true);
  });
});
