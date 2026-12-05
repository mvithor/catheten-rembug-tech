import { Op } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DrafSchema, type IsianDataUsaha, jenisIsianUsaha } from "@/lib/kontrak";
import { daftarDraf, ubahDraf } from "@/lib/layanan/draf";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { ekstraksi, SEKARANG } from "@/lib/periksa/contoh";
import { kueriAkun } from "@/lib/db";
import { buatDrafDariWeb, buatDrafDariWhatsApp } from "./buat-draf";
import { penanganWhatsApp } from "./penangan-whatsapp";
import { putuskanDraf } from "./setujui";

const { db, ekstrak, kirimKartu, kirimTeks, unduhMedia, buatTautanMasuk } = vi.hoisted(() => ({
  db: vi.fn(), ekstrak: vi.fn(), kirimKartu: vi.fn(), kirimTeks: vi.fn(), unduhMedia: vi.fn(), buatTautanMasuk: vi.fn(),
}));
vi.mock("@/lib/db/koneksi", () => ({ getDb: db }));
vi.mock("@/lib/ai", () => ({ ekstrak }));
vi.mock("@/lib/layanan/masuk", () => ({ buatTautanMasuk }));
vi.mock("@/lib/wa", async (asli) => ({
  ...await asli<typeof import("@/lib/wa")>(),
  buatKlienWa: () => ({ kirimKartu, kirimTeks, unduhMedia }),
}));

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const akun = id(1);
const akunLain = id(2);
const idPelanggan = id(3);
const idMenu = id(4);
const idDraf = id(5);
const pesanId = id(6);
const nomorUji = "0800000000";
const nomorPemilik = "628000000000";
const transaction = { LOCK: { UPDATE: "UPDATE", NO_KEY_UPDATE: "NO KEY UPDATE" } };
const modelBaris = <T extends Record<string, unknown>>(baris: T) => ({
  get: () => ({ ...baris }), getDataValue: (kolom: string) => baris[kolom],
});

type Baris = Record<string, unknown>;
type Saring = Baris & { [Op.and]?: Saring[] };
function cocok(baris: Baris, where: Saring = {}): boolean {
  return (where[Op.and] ?? []).every((bagian) => cocok(baris, bagian))
    && Object.entries(where).every(([kunci, nilai]) => {
      if (nilai && typeof nilai === "object" && Op.ne in nilai) return baris[kunci] !== nilai[Op.ne];
      if (nilai && typeof nilai === "object" && Op.in in nilai) {
        const pilihan = nilai[Op.in];
        return Array.isArray(pilihan) && pilihan.includes(baris[kunci]);
      }
      if (nilai && typeof nilai === "object" && Op.gte in nilai && Op.lt in nilai) {
        const waktu = baris[kunci];
        const awal = nilai[Op.gte];
        const akhir = nilai[Op.lt];
        return waktu instanceof Date && awal instanceof Date && akhir instanceof Date
          && waktu >= awal && waktu < akhir;
      }
      return baris[kunci] === nilai;
    });
}

function tabel(baris: Baris[], idBaru?: string) {
  const daftar = (where?: Saring) => baris.filter((satu) => cocok(satu, where));
  return {
    findAll: vi.fn(({ where }: { where?: Saring }) => daftar(where).map(modelBaris)),
    findOne: vi.fn(({ where }: { where?: Saring }) => {
      const [hasil] = daftar(where);
      return hasil ? modelBaris(hasil) : null;
    }),
    update: vi.fn((data: Baris, { where }: { where: Saring }) => daftar(where).map((satu) => Object.assign(satu, data))),
    create: vi.fn((data: Baris) => {
      const baru = { id: idBaru, createdAt: SEKARANG, updatedAt: SEKARANG, ...data };
      baris.push(baru);
      return modelBaris(baru);
    }),
  };
}

function siapkanModel() {
  const pelanggan = { id: idPelanggan, accountId: akun, nama: "Bu Rina", namaLain: ["Mbak Rin"], alamat: "Jl. Mawar 5", telepon: null };
  const menu = { id: idMenu, accountId: akun, nama: "Paket A", alias: ["pkt a"], harga: 35000, satuan: "box", aktif: true, isi: null };
  const menuLain = { ...menu, nama: "Menu Akun Lain", id: id(7), accountId: akunLain };
  const orangLain = { ...pelanggan, nama: "Bu Rina", id: id(8), accountId: akunLain };
  const pesan = {
    id: pesanId, waMessageId: "wamid.pesan", eventId: "event.pesan", tipe: "teks" as "teks" | "suara", sumber: "whatsapp",
    isi: "", mediaUrl: null, diterimaPada: SEKARANG, percobaan: 1, accountId: akun, nomorPengirim: nomorPemilik,
  };
  const draf: Baris[] = [];
  const model = {
    Account: tabel([{ id: akun }, { id: akunLain }]), Customer: tabel([pelanggan, orangLain]),
    MenuItem: tabel([menu, menuLain], id(9)),
    Draft: { ...tabel(draf, idDraf), associations: { pesan: { target: { name: "InboxMessage" } } } },
    InboxMessage: tabel([pesan]),
    Order: { ...tabel([]), associations: { item: { target: { name: "OrderItem" } }, pelanggan: { target: { name: "Customer" } } } },
    OrderItem: tabel([]), Payment: tabel([]), OrderEvent: tabel([]), AiCall: tabel([]),
  };
  db.mockReturnValue({
    model, sequelize: { transaction: (jalan: (t: typeof transaction) => unknown) => jalan(transaction) },
  });
  return { model, pesan, pelanggan, orangLain, menu, menuLain, draf };
}

let uji: ReturnType<typeof siapkanModel>;
beforeEach(() => {
  vi.resetAllMocks();
  uji = siapkanModel();
  kirimKartu.mockResolvedValue({ ok: true, wamid: "wamid.kartu" });
  kirimTeks.mockResolvedValue({ ok: true });
  unduhMedia.mockResolvedValue({ ok: true, data: Uint8Array.of(1), mimeType: "audio/ogg" });
  buatTautanMasuk.mockResolvedValue("https://example.test/masuk");
});

async function kirim(teks: string, perubahan_usaha: IsianDataUsaha, media = false) {
  uji.pesan.isi = media ? "" : teks;
  uji.pesan.tipe = media ? "suara" : "teks";
  ekstrak.mockResolvedValue({
    berhasil: true, model: "uji", data: ekstraksi({ intent: jenisIsianUsaha(perubahan_usaha), perubahan_usaha, transkrip: media ? teks : null }),
  });
  const kelompok: KelompokPesan = { accountId: akun, nomorWa: nomorPemilik, drafAktif: null, pesan: [uji.pesan] };
  await buatDrafDariWhatsApp(kelompok, SEKARANG);
}

const alamat = { aksi: "alamat", nama: "Bu Rina", nilai: "Jl. Kenanga 5", bukti: "Jl. Kenanga 5" } as const;
const harga = { aksi: "harga", nama: "Paket A", nilai: 37000, bukti: "37rb" } as const;
const setujui = { accountId: akun, draftId: idDraf, aksi: "setujui", sekarang: SEKARANG } as const;

describe("data usaha dari WhatsApp sampai putusan", () => {
  it.each([
    ["alamat Bu Rina sekarang Jl. Kenanga 5", alamat, { alamat: "Jl. Kenanga 5" }, "Jl. Mawar 5 → Jl. Kenanga 5"],
    [`nomor Bu Rina ${nomorUji}`, { aksi: "telepon", nama: "Bu Rina", nilai: nomorUji, bukti: nomorUji }, { telepon: nomorUji }, `Belum diisi → ${nomorUji}`],
    ["Rina juga dipanggil Bu Rin", { aksi: "nama_lain", nama: "Rina", nilai: "Bu Rin", bukti: "Bu Rin" }, { namaLain: ["Mbak Rin", "Bu Rin"] }, "Mbak Rin → Mbak Rin, Bu Rin"],
  ] as const)("menulis data pelanggan hanya setelah Setujui pada %s", async (teks, isian, ubah, perbandingan) => {
    await kirim(teks, isian);
    const { model, pelanggan, orangLain } = uji;
    expect(kirimTeks).not.toHaveBeenCalled();
    expect(kirimKartu).toHaveBeenCalledExactlyOnceWith(nomorPemilik, expect.stringContaining(perbandingan), idDraf, `kartu:${pesanId}`, { bolehUbah: false });
    expect(model.Customer.update).not.toHaveBeenCalled();
    expect(DrafSchema.parse((await daftarDraf(akun))[0]).data.perubahanUsaha?.nama).toBe("Bu Rina");
    expect(await daftarDraf(akunLain)).toEqual([]);
    await expect(putuskanDraf({ ...setujui, accountId: akunLain })).resolves.toEqual({ status: "tidak_ada" });
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", orderId: null });
    expect(model.Customer.update).toHaveBeenCalledExactlyOnceWith(ubah, {
      where: { [Op.and]: [{ accountId: akun }, { id: idPelanggan }] }, transaction,
    });
    expect(pelanggan).toMatchObject(ubah);
    expect(orangLain).toMatchObject({ alamat: "Jl. Mawar 5", telepon: null, namaLain: ["Mbak Rin"] });
    expect(model.Order.update).not.toHaveBeenCalled();
  });

  it.each([
    ["Paket A naik jadi 37rb", harga, { harga: 37000 }, "Rp35.000 per box → Rp37.000 per box"],
    ["Paket A tidak dijual lagi", { aksi: "nonaktif", nama: "Paket A", bukti: "tidak dijual lagi" }, { aktif: false }, "Bisa dipesan → Tidak bisa dipesan"],
  ] as const)("mengubah menu tanpa menulis pesanan lama pada %s", async (teks, isian, ubah, perbandingan) => {
    await kirim(teks, isian);
    const { model, menu } = uji;
    expect(kirimKartu.mock.calls[0][1]).toContain(perbandingan);
    expect(kirimKartu.mock.calls[0][1]).toContain("Berlaku untuk pesanan baru.");
    expect(model.MenuItem.update).not.toHaveBeenCalled();
    const putusanApi = await putuskanDraf(setujui);
    expect(putusanApi).toMatchObject({ status: "disetujui", orderId: null });
    expect(model.MenuItem.update).toHaveBeenCalledExactlyOnceWith(ubah, {
      where: { [Op.and]: [{ accountId: akun }, { id: idMenu }] }, transaction,
    });
    expect(menu).toMatchObject(ubah);
    expect(model.Order.update).not.toHaveBeenCalled();
    expect(model.OrderItem.create).not.toHaveBeenCalled();
    expect(model.OrderItem.update).not.toHaveBeenCalled();
    expect(model.OrderEvent.create).not.toHaveBeenCalled();
  });

  it("menambah menu setelah Setujui dan retry tidak menambah baris", async () => {
    await kirim("tambah menu Nasi Kuning 30rb per box", { aksi: "tambah", nama: "Nasi Kuning", harga: 30000, satuan: "box", bukti: "30rb" });
    expect(kirimKartu.mock.calls[0][1]).toContain("Belum ada di daftar menu → Rp30.000 per box, bisa dipesan");
    const { model } = uji;
    expect(model.MenuItem.create).not.toHaveBeenCalled();
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", balas: true });
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui", balas: false });
    expect(model.MenuItem.create).toHaveBeenCalledExactlyOnceWith({
      accountId: akun, nama: "Nasi Kuning", harga: 30000, satuan: "box", aktif: true, alias: [], isi: null,
    }, { transaction });
  });

  it("hanya membalas teks saat sasaran ada di akun lain atau harga belum sah", async () => {
    await kirim("Menu Akun Lain naik jadi 37rb", { ...harga, nama: "Menu Akun Lain" });
    await kirim("Paket A naik jadi Rp500", { ...harga, nilai: 500, bukti: "Rp500" });
    expect(kirimTeks.mock.calls.map(([, teks]) => teks)).toEqual([
      "Tidak ada menu bernama Menu Akun Lain.", "Tulis harga baru minimal Rp1.000, misalnya Rp37.000 atau 37rb.",
    ]);
    expect(kirimKartu).not.toHaveBeenCalled();
    expect(uji.model.Draft.create).not.toHaveBeenCalled();
  });

  it("menjaga Tambah dari web sebagai alur pesanan", async () => {
    ekstrak.mockResolvedValue({ berhasil: true, data: ekstraksi({ intent: "ubah_pelanggan", perubahan_usaha: alamat }) });
    const pesan = { ...uji.pesan, isi: "alamat Bu Rina sekarang Jl. Kenanga 5" };
    await expect(buatDrafDariWeb(kueriAkun(akun), pesan)).resolves.toEqual({ status: "bukan_pesanan" });
    expect(uji.model.Customer.findAll).not.toHaveBeenCalled();
    expect(uji.model.Draft.create).not.toHaveBeenCalled();
  });

  it("tidak meneruskan nomor telepon dari galat basis data", async () => {
    await kirim(`nomor Bu Rina ${nomorUji}`, { aksi: "telepon", nama: "Bu Rina", nilai: nomorUji, bukti: nomorUji });
    uji.model.Customer.update.mockRejectedValueOnce(new Error(`nilai telepon: ${nomorUji}`));
    await expect(putuskanDraf(setujui)).rejects.toThrow(/^Persetujuan data usaha gagal\.$/);
    expect(uji.draf[0].status).toBe("menunggu");
  });

  it("mempertahankan peringatan cek harga dari suara hingga daftar Perlu dicek", async () => {
    await kirim("Paket A naik jadi 37rb", harga, true);
    expect(kirimKartu.mock.calls[0][1]).toContain("Harga dari suara, cek ulang.");
    const [draf] = await daftarDraf(akun);
    expect(draf.pemeriksaan).toContainEqual({ kolom: "media", lulus: false, pesan: "Harga dari suara, cek ulang." });
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
  });

  it("Tolak tidak mengubah data, dan PATCH draf pesanan tidak membuka jalur edit kartu usaha", async () => {
    await kirim("alamat Bu Rina sekarang Jl. Kenanga 5", alamat);
    await expect(ubahDraf(akun, idDraf, { alamat: "Alamat lainnya" })).resolves.toMatchObject({ status: "isian_salah" });
    await expect(putuskanDraf({ ...setujui, aksi: "tolak", alasan: "Isian keliru" })).resolves.toMatchObject({ status: "ditolak" });
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "sudah_diputus" });
    expect(uji.model.Customer.update).not.toHaveBeenCalled();
  });

  it("menolak kartu lama jika ID kartu berbeda atau nilai yang tampil sudah berubah", async () => {
    await kirim("Paket A naik jadi 37rb", harga);
    await expect(putuskanDraf({ ...setujui, konteksKartu: "wamid.lama" })).resolves.toEqual({ status: "kartu_basi" });
    uji.menu.harga = 39000;
    await expect(putuskanDraf({ ...setujui, konteksKartu: "wamid.kartu" })).resolves.toMatchObject({ status: "belum_lengkap", pesan: expect.stringContaining("Data sudah berubah") });
    expect(uji.model.MenuItem.update).not.toHaveBeenCalled();
  });

  it("membalas kartu yang sudah disetujui tanpa membaca jadwal atau mengulangi tulisan", async () => {
    await kirim("Paket A naik jadi 37rb", harga);
    const klik = { ...uji.pesan, id: id(10), tipe: "tombol" as const, isi: `setujui:${idDraf}` };
    const kelompok: KelompokPesan = { accountId: akun, nomorWa: nomorPemilik, drafAktif: null, pesan: [klik] };
    const tombol = { jenis: "aksi_draf", aksi: "setujui", draftId: idDraf } as const;
    await penanganWhatsApp.aksi_draf?.(kelompok, tombol);
    await penanganWhatsApp.aksi_draf?.({ ...kelompok, pesan: [{ ...klik, id: id(11) }] }, tombol);
    expect(kirimTeks.mock.calls.map(([, teks]) => teks)).toEqual([
      "Perubahan menu disimpan. Lihat di https://example.test/masuk",
      "Perubahan menu sudah tersimpan. Lihat di https://example.test/masuk",
    ]);
    expect(buatTautanMasuk).toHaveBeenCalledWith(akun, { tujuan: "/menu" });
    expect(uji.model.MenuItem.update).toHaveBeenCalledTimes(1);
    expect(uji.model.Order.findOne).not.toHaveBeenCalled();
  });
});
