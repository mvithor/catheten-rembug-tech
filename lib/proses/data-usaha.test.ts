import { Op } from "sequelize";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DrafSchema, type EkstraksiV1, type IsianDataUsaha, jenisIsianUsaha } from "@/lib/kontrak";
import { daftarDraf, ubahDraf } from "@/lib/layanan/draf";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { ekstraksi, item, kirim as isiKirim, SEKARANG } from "@/lib/periksa/contoh";
import { versiMenuDraf } from "@/lib/periksa/perubahan";
import { syaratSetujui } from "@/lib/periksa/setujui";
import { kueriAkun } from "@/lib/db";
import { TEKS_KARTU_DIPERBARUI } from "@/lib/wa/teks";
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
type Saring = Baris & { [Op.and]?: Saring[]; [Op.or]?: Saring[] };
function cocok(baris: Baris, where: Saring = {}): boolean {
  const salahSatu = where[Op.or];
  return (where[Op.and] ?? []).every((bagian) => cocok(baris, bagian))
    && (!salahSatu || salahSatu.some((bagian) => cocok(baris, bagian)))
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
      if (nilai && typeof nilai === "object" && Op.gte in nilai) {
        const aktual = baris[kunci];
        const awal = nilai[Op.gte];
        return typeof aktual === "string" && typeof awal === "string" && aktual >= awal;
      }
      return baris[kunci] === nilai;
    });
}

function tabel(baris: Baris[], idBaru?: string | (() => string)) {
  const daftar = (where?: Saring) => baris.filter((satu) => cocok(satu, where));
  return {
    findAll: vi.fn(({ where }: { where?: Saring }) => daftar(where).map(modelBaris)),
    findOne: vi.fn(({ where }: { where?: Saring }) => {
      const [hasil] = daftar(where);
      return hasil ? modelBaris(hasil) : null;
    }),
    update: vi.fn((isi: Baris, { where }: { where: Saring }) => daftar(where).map((satu) => {
      const ekspresi = isi.data as { fn?: string; args?: [unknown, string, { args: [{ val: string }] }] } | undefined;
      if (ekspresi?.fn === "jsonb_set" && ekspresi.args?.[1] === "{menuDiperbarui}") {
        return Object.assign(satu, { ...isi, data: {
          ...(satu.data as Baris), menuDiperbarui: ekspresi.args[2].args[0].val,
        } });
      }
      return Object.assign(satu, isi);
    })),
    create: vi.fn((data: Baris) => {
      const baru = { id: typeof idBaru === "function" ? idBaru() : idBaru, createdAt: SEKARANG, updatedAt: SEKARANG, ...data };
      baris.push(baru);
      return modelBaris(baru);
    }),
    bulkCreate: vi.fn((data: Baris[]) => baris.push(...data)),
    destroy: vi.fn(({ where }: { where: Saring }) => {
      const sasaran = daftar(where);
      sasaran.forEach((satu) => baris.splice(baris.indexOf(satu), 1));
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
  const pesanMasuk = [pesan];
  const pesanan: Baris[] = [];
  const itemPesanan: Baris[] = [];
  let nomorDraf = 0;
  const model = {
    Account: tabel([{ id: akun }, { id: akunLain }]), Customer: tabel([pelanggan, orangLain]),
    MenuItem: tabel([menu, menuLain], id(9)),
    Draft: { ...tabel(draf, () => nomorDraf++ === 0 ? idDraf : id(20 + nomorDraf)), associations: { pesan: { target: { name: "InboxMessage" } } } },
    InboxMessage: tabel(pesanMasuk),
    Order: { ...tabel(pesanan, id(40)), associations: { item: { target: { name: "OrderItem" } }, pelanggan: { target: { name: "Customer" } } } },
    OrderItem: tabel(itemPesanan), Payment: tabel([]), OrderEvent: tabel([]), AiCall: tabel([]),
  };
  db.mockReturnValue({
    model, sequelize: { transaction: (jalan: (t: typeof transaction) => unknown) => jalan(transaction) },
  });
  return { model, pesan, pesanMasuk, pelanggan, orangLain, menu, menuLain, draf, pesanan, itemPesanan };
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

async function kirimPesan(teks: string, data: EkstraksiV1) {
  const pesan = { ...uji.pesan, id: id(50 + uji.pesanMasuk.length), isi: teks };
  uji.pesanMasuk.push(pesan);
  ekstrak.mockResolvedValueOnce({ berhasil: true, model: "uji", data });
  await buatDrafDariWhatsApp({ accountId: akun, nomorWa: nomorPemilik, drafAktif: null, pesan: [pesan] }, SEKARANG);
}

const isianPesanan = ekstraksi({
  pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" },
  item: [item({ menu: "Paket A", jumlah: 10, bukti: "10 box Paket A" })],
  kirim: isiKirim({ tanggal: "2026-12-08", frasa_tanggal: "8 Des", bukti: "8 Des" }),
});
const pesanPesanan = "Bu Rina pesan 10 box Paket A untuk 8 Des.";
const agendaHarga = ekstraksi({ intent: "ubah_menu", perubahan_usaha: harga });
const agendaNonaktif = ekstraksi({ intent: "ubah_menu", perubahan_usaha: {
  aksi: "nonaktif", nama: "Paket A", bukti: "tidak dijual lagi",
} });

async function bukaKartuBasi() {
  const pesan = { ...uji.pesan, id: id(66), tipe: "tombol" as const,
    mediaUrl: "konteks-wa:wamid.kartu", isi: `setujui:${idDraf}` };
  kirimKartu.mockResolvedValueOnce({ ok: true, wamid: "wamid.baru" });
  await penanganWhatsApp.aksi_draf?.({ accountId: akun, nomorWa: nomorPemilik, drafAktif: null, pesan: [pesan] },
    { jenis: "aksi_draf", aksi: "setujui", draftId: idDraf });
  expect(kirimTeks).toHaveBeenLastCalledWith(nomorPemilik, TEKS_KARTU_DIPERBARUI, `setujui:${pesan.id}`);
  expect(uji.draf[0]).toMatchObject({ status: "menunggu", kartuWaId: "wamid.baru" });
  expect(uji.model.Order.create).not.toHaveBeenCalled();
}

describe("data usaha dari WhatsApp sampai putusan", () => {
  it.each(["WhatsApp", "web"] as const)("1 harga: pesanan lama → ubah harga → ketuk kartu lama → lihat harga baru → setujui dari %s", async (saluran) => {
    await kirimPesan(pesanPesanan, isianPesanan);
    const versiLama = versiMenuDraf(isianPesanan, [uji.menu]);
    const drafLain: Baris = { ...uji.draf[0], id: id(13), data: { ...isianPesanan,
      item: [item({ menu: "Snack Box", jumlah: 2 })] } };
    const lintasAkun: Baris = { ...uji.draf[0], id: id(14), accountId: akunLain };
    uji.draf.push(drafLain, lintasAkun);
    await kirimPesan("Paket A naik jadi 37rb", agendaHarga);
    const draftId = String(uji.draf.at(-1)?.id);
    await expect(putuskanDraf({ ...setujui, draftId })).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.draf[0]).toMatchObject({ kartuWaId: null, data: { menuDiperbarui: expect.any(String) } });
    expect(drafLain.kartuWaId).toBe("wamid.kartu");
    expect(lintasAkun.kartuWaId).toBe("wamid.kartu");
    expect(uji.model.Draft.update.mock.calls.filter(([isi]) =>
      (isi.data as { fn?: string } | undefined)?.fn === "jsonb_set")).toHaveLength(1);
    await expect(putuskanDraf({ ...setujui, versiMenu: versiLama })).resolves.toEqual({ status: "kartu_basi" });
    await expect(putuskanDraf(setujui)).resolves.toEqual({ status: "kartu_basi" });
    await bukaKartuBasi();
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Paket A × *10 box* · Rp37.000");
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Total *Rp370.000*");
    await expect(putuskanDraf({ ...setujui, konteksKartu: "wamid.kartu" })).resolves.toEqual({ status: "kartu_basi" });
    const kartuTerbaru = DrafSchema.parse((await daftarDraf(akun)).find(({ id }) => id === idDraf));
    const versiMenu = versiMenuDraf(kartuTerbaru.data, [uji.menu]);
    const buktiTerbaru = saluran === "web" ? { versiMenu } : { konteksKartu: "wamid.baru" };
    await expect(putuskanDraf({ ...setujui, ...buktiTerbaru })).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.itemPesanan).toEqual([expect.objectContaining({ menuItemId: idMenu, hargaSatuan: 37000, jumlah: 10 })]);
  });

  it("1 nonaktif: pesanan menunggu masih bisa disetujui setelah kartu baru, pesanan baru tidak bisa memakai menu itu", async () => {
    await kirimPesan(pesanPesanan, isianPesanan);
    await kirimPesan("Paket A tidak dijual lagi", agendaNonaktif);
    const draftId = String(uji.draf.at(-1)?.id);
    await expect(putuskanDraf({ ...setujui, draftId })).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.menu.aktif).toBe(false);
    await bukaKartuBasi();
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Paket A × *10 box* · Rp35.000");
    await expect(putuskanDraf({ ...setujui, konteksKartu: "wamid.baru" })).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.itemPesanan[0]).toMatchObject({ menuItemId: idMenu, hargaSatuan: 35000 });
    await kirimPesan(pesanPesanan, isianPesanan);
    const drafBaru = uji.draf.at(-1)!;
    expect(drafBaru.pemeriksaan).toContainEqual(expect.objectContaining({ pesan: "Menu sudah tidak bisa dipesan." }));
    await expect(putuskanDraf({ ...setujui, draftId: String(drafBaru.id) }))
      .resolves.toMatchObject({ status: "belum_lengkap", pesan: expect.stringContaining("tidak bisa dipesan") });
  });

  it.each(["perubahan eksplisit", "pesan lengkap"] as const)("2 revisi: nonaktifkan menu lalu ubah pesanan aktif lewat %s", async (cara) => {
    const orderId = id(41);
    const baris = { accountId: akun, orderId, menuItemId: idMenu, namaMenu: "Paket A", jumlah: 10, hargaSatuan: 35000 };
    uji.itemPesanan.push(baris);
    uji.pesanan.push({ accountId: akun, id: orderId, status: "aktif", namaTampil: "Bu Rina", tanggalKirim: "2026-12-08",
      jamKirim: null, total: 350000, updatedAt: SEKARANG, item: [baris] });
    await kirimPesan("Paket A tidak dijual lagi", agendaNonaktif);
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    if (cara === "perubahan eksplisit") {
      await kirimPesan("Bu Rina Paket A tambah 5 box", ekstraksi({
        intent: "ubah", pelanggan: { nama: "Bu Rina", bukti: "Bu Rina" },
        item: [item({ menu: "Paket A", selisih: 5, bukti: "Paket A tambah 5 box" })],
      }));
    } else {
      await kirimPesan("Bu Rina pesan 15 box Paket A untuk 8 Des.", {
        ...isianPesanan, item: [item({ menu: "Paket A", jumlah: 15, bukti: "15 box Paket A" })],
      });
    }
    const drafBaru = uji.draf.at(-1)!;
    expect(drafBaru).toMatchObject({ orderId, data: { item: [{ menu: "Paket A" }] } });
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Paket A: ~10~ → *15 box*");
    await expect(putuskanDraf({ ...setujui, draftId: String(drafBaru.id) })).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.itemPesanan[0]).toMatchObject({ menuItemId: idMenu, hargaSatuan: 35000, jumlah: 15 });
  });

  it("3 sapaan Pak tidak menunjuk Bu Rina lewat nama tanpa sapaan atau alias", async () => {
    uji.pelanggan.namaLain.push("Rin", "Pak Rin");
    for (const nama of ["Rina", "Rin", "Pak Rin"]) {
      const asli = nama === "Rina" ? "Pak Rina" : "Pak Rin";
      await kirimPesan(`alamat ${asli} sekarang Jl. Kenanga 5`, ekstraksi({
        intent: "ubah_pelanggan", perubahan_usaha: { ...alamat, nama },
      }));
      expect(kirimTeks.mock.lastCall?.[1]).toContain("Maksudnya Bu Rina?");
    }
    expect(uji.model.Draft.create).not.toHaveBeenCalled();
    await kirimPesan("alamat Bu Rina sekarang Jl. Kenanga 5", ekstraksi({ intent: "ubah_pelanggan", perubahan_usaha: alamat }));
    const [draf] = (await daftarDraf(akun)).map((satu) => DrafSchema.parse(satu));
    expect(syaratSetujui(draf.jenis, draf.data, null)).toEqual({ boleh: true, kurang: [] });
    expect(syaratSetujui(draf.jenis, { ...draf.data, perubahanUsaha: undefined }, null))
      .toEqual({ boleh: false, kurang: ["perubahanUsaha"] });
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
  });

  it("4 harga pesanan: simpan Rp40.000 untuk pesanan pelanggan, cegah tafsir ubah daftar menu", async () => {
    const teks = "Bu Rina pesan Paket A 10 box harga 40rb untuk 8 Des.";
    await kirimPesan(teks, ekstraksi({ intent: "ubah_menu",
      perubahan_usaha: { ...harga, nilai: 40000, bukti: "40rb" } }));
    expect(kirimTeks.mock.lastCall?.[1]).toContain("Pesan ini memuat jumlah pesanan pelanggan.");
    expect(uji.draf).toHaveLength(0);
    await kirimPesan(teks, { ...isianPesanan, intent: "ubah_menu", perubahan_usaha: { ...harga, nilai: 40000, bukti: "40rb" },
      item: [item({
        menu: "Paket A", jumlah: 10, bukti: "Paket A 10 box", harga_satuan: 40000, bukti_harga: "harga 40rb",
      })] });
    expect(uji.draf[0].jenis).toBe("pesanan_baru");
    expect(kirimKartu.mock.lastCall?.[1]).toContain("Paket A × *10 box* · Rp40.000");
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    expect(uji.itemPesanan[0]).toMatchObject({ menuItemId: idMenu, hargaSatuan: 40000 });
    expect(uji.menu.harga).toBe(35000);
  });

  it("5 Paket-A cocok dengan Paket A, tambah nama yang bertabrakan dengan nama atau alias ditolak", async () => {
    await kirimPesan("Paket-A naik jadi 37rb", agendaHarga);
    expect(kirimKartu.mock.lastCall?.[1]).toContain("*Paket A*");
    await expect(putuskanDraf(setujui)).resolves.toMatchObject({ status: "disetujui" });
    for (const nama of ["Paket-A", "pkt-a"]) {
      await kirimPesan(`tambah menu ${nama} 30rb per box`, ekstraksi({ intent: "ubah_menu",
        perubahan_usaha: { aksi: "tambah", nama, harga: 30000, bukti: "30rb", satuan: "box" } }));
      expect(kirimTeks.mock.lastCall?.[1]).toContain("sudah dipakai sebagai nama atau alias menu");
    }
    expect(uji.draf).toHaveLength(1);
  });

  it.each([
    ["alamat Bu Rina sekarang Jl. Kenanga 5", alamat, { alamat: "Jl. Kenanga 5" }, "~Jl. Mawar 5~ → *Jl. Kenanga 5*"],
    [`nomor Bu Rina ${nomorUji}`, { aksi: "telepon", nama: "Bu Rina", nilai: nomorUji, bukti: nomorUji }, { telepon: nomorUji }, `~Belum diisi~ → *${nomorUji}*`],
    ["Rina juga dipanggil Bu Rin", { aksi: "nama_lain", nama: "Rina", nilai: "Bu Rin", bukti: "Bu Rin" }, { namaLain: ["Mbak Rin", "Bu Rin"] }, "~Mbak Rin~ → *Mbak Rin, Bu Rin*"],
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
    ["Paket A naik jadi 37rb", harga, { harga: 37000 }, "~Rp35.000~ → *Rp37.000* per box"],
    ["Paket A tidak dijual lagi", { aksi: "nonaktif", nama: "Paket A", bukti: "tidak dijual lagi" }, { aktif: false }, "~Bisa dipesan~ → *Tidak bisa dipesan*"],
  ] as const)("mengubah menu tanpa menulis pesanan lama pada %s", async (teks, isian, ubah, perbandingan) => {
    await kirim(teks, isian);
    const { model, menu } = uji;
    expect(kirimKartu.mock.calls[0][1]).toContain(perbandingan);
    expect(kirimKartu.mock.calls[0][1]).toContain(isian.aksi === "harga"
      ? "Periksa kartu terbaru" : "Draf menunggu dan pesanan aktif masih bisa memakai menu ini.");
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
    expect(kirimKartu.mock.calls[0][1]).toContain("~Belum ada di daftar menu~ → *Rp30.000 per box, bisa dipesan*");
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
      "*TIDAK DIPROSES · Perubahan data*\nTidak ada menu bernama Menu Akun Lain.",
      "*TIDAK DIPROSES · Perubahan data*\nTulis harga baru minimal Rp1.000, misalnya Rp37.000 atau 37rb.",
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
      "*TERSIMPAN · Menu*\n\nLihat di web: https://example.test/masuk",
      "*SUDAH TERSIMPAN · Menu*\nSudah disimpan tadi. Tidak ada yang berubah.\n\nLihat di web: https://example.test/masuk",
    ]);
    expect(buatTautanMasuk).toHaveBeenCalledWith(akun, { tujuan: "/menu" });
    expect(uji.model.MenuItem.update).toHaveBeenCalledTimes(1);
    expect(uji.model.Order.findOne).not.toHaveBeenCalled();
  });
});
