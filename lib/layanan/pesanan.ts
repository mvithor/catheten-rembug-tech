// Daftar, detail, dan ubah pesanan (Spek 05). Status bayar, dibayar, dan sisa berasal dari pesanan-ringkas.ts.
import { Op, type Attributes, type Transaction, type WhereOptions } from "sequelize";
import type { ModelDb, Order } from "@/db/models";
import {
  PesananDetailSchema,
  type BatalPesanan,
  type DaftarPesanan,
  type PesananDetail,
  type PesananDibatalkan,
  type PesananRingkas,
  type QueryDaftarPesanan,
  type StatusBayar,
  type UbahPesanan,
} from "@/lib/kontrak";
import { getDb, kueriAkun } from "@/lib/db";
import { formatTanggal, formatUang } from "@/lib/format";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { cariAtauBuatPelanggan } from "./pelanggan";
import { GalatLayanan, kunciPesanan, MAKS_INTEGER, periksaPanjang, ringkasSatu, tulisPerubahanPesanan, type DbTulis } from "./pembayaran";
import { ambilPesananRingkas, ambilRingkasUntukDetail } from "./pesanan-ringkas";

type Saring = Pick<QueryDaftarPesanan, "status" | "cari" | "hal" | "per">;

/**
 * Hitungan murni. Pesanan batal hanya tampil di "semua": tidak punya tagihan.
 * `namaPelanggan`: id pesanan ke nama terkini dan nama lain pelanggannya, agar "Bu RT"
 * menemukan pesanan yang dicatat sebagai "Bu Rina".
 */
export function susunDaftarPesanan(
  pesanan: PesananRingkas[],
  { status, cari, hal, per }: Saring,
  namaPelanggan: ReadonlyMap<string, string[]> = new Map(),
): DaftarPesanan {
  const kunci = cari?.toLowerCase() ?? "";
  const cocok = kunci
    ? pesanan.filter((baris) => [
      baris.namaTampil,
      ...(namaPelanggan.get(baris.id) ?? []),
      ...baris.item.map((item) => item.namaMenu),
    ].some((teks) => teks.toLowerCase().includes(kunci)))
    : pesanan;
  const berstatus = (nilai: StatusBayar) =>
    cocok.filter((baris) => baris.status !== "batal" && baris.statusBayar === nilai);
  const terpilih = !status || status === "semua" ? cocok : berstatus(status);

  return {
    baris: terpilih.slice((hal - 1) * per, hal * per),
    total: terpilih.length,
    jumlahPerStatus: {
      semua: cocok.length,
      belumBayar: berstatus("belum_bayar").length,
      dp: berstatus("dp").length,
      lunas: berstatus("lunas").length,
    },
  };
}

/** Syarat kolom untuk rentang tanggal kirim; ujung yang kosong tidak membatasi. */
export function saringTanggalKirim(dari?: string, sampai?: string): WhereOptions<Attributes<Order>> {
  if (!dari && !sampai) return {};
  return { tanggalKirim: { ...(dari ? { [Op.gte]: dari } : {}), ...(sampai ? { [Op.lte]: sampai } : {}) } };
}

/**
 * Urutan bawaan: hari ini dan sesudahnya dari yang terdekat, lalu yang lampau dari yang terbaru.
 * Masukan sudah terurut naik; urutan jam dalam satu tanggal dipertahankan.
 */
export function urutkanTerdekat(pesanan: PesananRingkas[], hariIni: string): PesananRingkas[] {
  const mendatang = pesanan.filter((baris) => baris.tanggalKirim >= hariIni);
  const lampau = pesanan.filter((baris) => baris.tanggalKirim < hariIni)
    .sort((a, b) => b.tanggalKirim.localeCompare(a.tanggalKirim));
  return [...mendatang, ...lampau];
}

/**
 * Dengan saringan tanggal terurut naik; tanpa itu memakai urutan bawaan (hari ini WIB).
 * Dua kueri untuk berapa pun barisnya; tiga bila ada kata cari (nama pelanggan).
 */
export async function daftarPesanan(
  accountId: string,
  saring: QueryDaftarPesanan,
  model?: ModelDb,
  sekarang = new Date(),
): Promise<DaftarPesanan> {
  // Status bayar diturunkan dari pembayaran, jadi disaring dan dipotong per halaman setelah dihitung.
  const where = {
    ...saringTanggalKirim(saring.dari, saring.sampai),
    ...(saring.cara ? { cara: saring.cara } : {}),
  };
  const [pesanan, namaPelanggan] = await Promise.all([
    ambilPesananRingkas(accountId, where, model),
    saring.cari ? namaPelangganPerPesanan(accountId, where, model) : new Map<string, string[]>(),
  ]);
  const berentang = Boolean(saring.dari || saring.sampai);
  return susunDaftarPesanan(
    berentang ? pesanan : urutkanTerdekat(pesanan, tanggalJakarta(sekarang)),
    saring,
    namaPelanggan,
  );
}

/**
 * Satu kueri, hanya bila ada kata cari: nama terkini dan nama lain pelanggan untuk pesanan yang
 * punya pelanggan. Nama terkini dipakai karena `nama_tampil` adalah nama saat dicatat.
 */
async function namaPelangganPerPesanan(
  accountId: string,
  where: WhereOptions<Attributes<Order>>,
  model?: ModelDb,
): Promise<Map<string, string[]>> {
  const baris = await kueriAkun(accountId, model).pesanan.findAll({
    attributes: ["id"],
    where,
    include: [{ association: "pelanggan", attributes: ["nama", "namaLain"], required: true }],
  });
  const hasil = new Map<string, string[]>();
  for (const satu of baris) {
    const { id, pelanggan } = satu.get({ plain: true }) as { id: string; pelanggan?: { nama?: unknown; namaLain?: unknown } };
    const nama = [pelanggan?.nama, ...(Array.isArray(pelanggan?.namaLain) ? pelanggan.namaLain : [])]
      .filter((teks): teks is string => typeof teks === "string" && teks.trim() !== "");
    if (nama.length) hasil.set(id, nama);
  }
  return hasil;
}

/** Teks yang disalin pemilik untuk menagih. Null bila tidak ada yang ditagih. */
export function teksTagihan(pesanan: PesananRingkas, satuan: Map<string, string> = new Map()): string | null {
  if (pesanan.status === "batal" || pesanan.sisa <= 0) return null;
  const sapa = pesanan.namaTampil === "Tanpa nama" ? "Halo" : `Halo ${pesanan.namaTampil}`;
  const isi = pesanan.item
    .map((item) => `${item.jumlah} ${satuan.get(item.namaMenu) ?? "box"} ${item.namaMenu}`)
    .join(", ");
  const tanggal = formatTanggal(pesanan.tanggalKirim).replace(",", "");
  return `${sapa}, sisa pembayaran ${isi} untuk ${tanggal} sebesar ${formatUang(pesanan.sisa)}. Terima kasih.`;
}

/** Null bila pesanan tidak ada di akun ini. Jumlah kueri tetap. */
export async function detailPesanan(accountId: string, id: string, model?: ModelDb): Promise<PesananDetail | null> {
  const kueri = kueriAkun(accountId, model);
  const pesanan = await kueri.pesanan.findOne({ where: { id }, attributes: ["kutipan"] });
  if (!pesanan) return null;

  const [ringkas, riwayat, pembayaran, menu] = await Promise.all([
    ambilRingkasUntukDetail(accountId, id, model),
    kueri.riwayatPesanan.findAll({ where: { orderId: id }, order: [["createdAt", "ASC"]] }),
    kueri.pembayaran.findAll({ where: { orderId: id }, order: [["tanggal", "ASC"], ["createdAt", "ASC"]] }),
    kueri.menu.findAll({ attributes: ["nama", "satuan"] }),
  ]);
  if (!ringkas) return null;

  // Kutipan lama yang bentuknya tidak dikenal tidak boleh menggagalkan halaman.
  const kutipan = PesananDetailSchema.shape.kutipan.safeParse(pesanan.getDataValue("kutipan"));
  const satuan = new Map<string, string>(menu.map((baris) => [baris.getDataValue("nama"), baris.getDataValue("satuan")]));

  return {
    ...ringkas,
    kutipan: kutipan.success ? kutipan.data : null,
    riwayat: riwayat.map((baris) => ({
      jenis: baris.getDataValue("jenis"),
      keterangan: baris.getDataValue("keterangan"),
      waktu: baris.getDataValue("createdAt").toISOString(),
    })),
    pembayaran: pembayaran.map((baris) => ({
      jumlah: baris.getDataValue("jumlah"),
      cara: baris.getDataValue("cara"),
      tanggal: baris.getDataValue("tanggal"),
      catatan: baris.getDataValue("catatan"),
    })),
    teksTagihan: teksTagihan(ringkas, satuan),
  };
}

export const teksTotalKurang = (total: number, dibayar: number) =>
  `Total baru ${formatUang(total)} lebih kecil dari yang sudah dibayar ${formatUang(dibayar)}. Pesanan tidak diubah.`;

type ItemSimpan = { menuItemId: string | null; namaMenu: string; jumlah: number; hargaSatuan: number };

// Menu di luar daftar tidak punya ID; identitasnya nama dan harga.
const kunciItem = (item: { menuItemId: string | null; namaMenu?: string; hargaSatuan?: number }) =>
  item.menuItemId ?? `lain:${(item.namaMenu ?? "").trim().toLowerCase()}:${item.hargaSatuan}`;
const tandaItem = (item: ({ menuItemId: string | null; namaMenu?: string; hargaSatuan?: number; jumlah: number })[]) =>
  item.map((satu) => `${kunciItem(satu)}:${satu.jumlah}`).sort().join("|");

/** Item yang sudah ada memakai nama dan harga saat dicatat; item baru memakai menu sekarang. */
async function susunItem(
  kueri: ReturnType<typeof kueriAkun>,
  lama: ItemSimpan[],
  diminta: NonNullable<UbahPesanan["item"]>,
  transaction: Transaction,
): Promise<ItemSimpan[]> {
  if (!diminta.length) throw new GalatLayanan(400, "item_kosong", "Pesanan perlu paling sedikit satu menu.");
  const kunci = diminta.map((satu) => satu.menuItemId ?? `lain:${satu.namaMenu.trim().toLowerCase()}`);
  if (new Set(kunci).size !== kunci.length) {
    throw new GalatLayanan(400, "item_ganda", "Tiap menu cukup ditulis satu kali.");
  }
  const id = diminta.flatMap(({ menuItemId }) => menuItemId ? [menuItemId] : []);
  const menu = new Map((id.length ? await kueri.menu.findAll({ where: { id: { [Op.in]: id } }, transaction }) : [])
    .map((baris) => baris.get({ plain: true }))
    .map((baris) => [baris.id, baris]));

  return diminta.map((satu) => {
    const { menuItemId, jumlah } = satu;
    // Menu di luar daftar: nama dan harga dari pemilik.
    if (menuItemId === null) return { menuItemId, namaMenu: satu.namaMenu.trim(), jumlah, hargaSatuan: satu.hargaSatuan };
    const ada = lama.find((item) => item.menuItemId === menuItemId);
    const baru = menu.get(menuItemId);
    if (!ada && !baru) throw new GalatLayanan(400, "menu_tidak_ada", "Menu tidak ditemukan.");
    const hargaSatuan = ada?.hargaSatuan ?? baru!.harga;
    if (hargaSatuan <= 0) throw new GalatLayanan(400, "harga_tidak_sah", "Harga menu harus lebih dari Rp0.");
    return { menuItemId, namaMenu: ada?.namaMenu ?? baru!.nama, jumlah, hargaSatuan };
  });
}

export const PESAN_UBAH_SELESAI = "Pesanan yang sudah selesai tidak bisa diubah. Pembayaran tetap bisa dicatat.";

/** Satu transaksi: pesanan, item, dan satu baris riwayat berisi kolom yang berubah saja. */
export async function ubahPesanan(
  accountId: string,
  id: string,
  masukan: UbahPesanan,
  db: DbTulis = getDb(),
): Promise<PesananRingkas> {
  if (masukan.statusBayar != null || masukan.nominal != null || masukan.orderId != null) {
    throw new GalatLayanan(400, "isian_salah", "Pembayaran dicatat lewat Catat pembayaran.");
  }
  const kueri = kueriAkun(accountId, db.model);

  await db.sequelize.transaction(async (transaction) => {
    // Persetujuan kartu juga mengunci akun dulu. Perubahan nama mengikuti urutan yang sama.
    if (masukan.namaPelanggan) {
      await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    }
    const pesanan = await kunciPesanan(kueri, id, transaction);
    if (pesanan.status === "selesai") throw new GalatLayanan(409, "pesanan_selesai", PESAN_UBAH_SELESAI);
    const ubah: Partial<Attributes<Order>> = {};
    const sebelum: Record<string, unknown> = {};
    const sesudah: Record<string, unknown> = {};

    function ganti<K extends keyof Attributes<Order>>(kolom: K, nilai: Attributes<Order>[K] | undefined) {
      if (nilai === undefined || nilai === pesanan[kolom]) return;
      ubah[kolom] = nilai;
      sebelum[kolom] = pesanan[kolom];
      sesudah[kolom] = nilai;
    }

    const nama = masukan.namaPelanggan && periksaPanjang("Nama pelanggan", masukan.namaPelanggan);
    ganti("namaTampil", nama);
    ganti("tanggalKirim", masukan.tanggalKirim);
    // Database menyimpan detik; masukan hanya jam dan menit.
    if (masukan.jamKirim !== (pesanan.jamKirim?.slice(0, 5) ?? null)) ganti("jamKirim", masukan.jamKirim);
    ganti("cara", masukan.cara);
    ganti("alamat", masukan.alamat === undefined ? undefined : masukan.alamat?.trim() || null);

    let item: ItemSimpan[] | undefined;
    if (masukan.item) {
      const lama = (await kueri.itemPesanan.findAll({ where: { orderId: id }, transaction })).map((baris) => {
        const { menuItemId, namaMenu, jumlah, hargaSatuan } = baris.get({ plain: true });
        return { menuItemId, namaMenu, jumlah, hargaSatuan };
      });
      if (tandaItem(lama) !== tandaItem(masukan.item)) {
        item = await susunItem(kueri, lama, masukan.item, transaction);
        const total = item.reduce((jumlah, satu) => jumlah + satu.jumlah * satu.hargaSatuan, 0);
        if (total > MAKS_INTEGER || item.some((satu) => satu.jumlah > MAKS_INTEGER)) {
          throw new GalatLayanan(400, "jumlah_terlalu_besar", "Periksa jumlah pesanan.");
        }
        const bayar = await kueri.pembayaran.findAll({ attributes: ["jumlah"], where: { orderId: id }, transaction });
        const dibayar = bayar.reduce((jumlah, baris) => jumlah + baris.getDataValue("jumlah"), 0);
        if (total < dibayar) throw new GalatLayanan(409, "total_kurang_dari_dibayar", teksTotalKurang(total, dibayar));
        sebelum.item = lama;
        sesudah.item = item;
        ganti("total", total);
      }
    }

    // Kirim ulang isian yang sama tidak menambah riwayat.
    if (!Object.keys(sesudah).length) return;
    if (ubah.namaTampil !== undefined) {
      ubah.customerId = await cariAtauBuatPelanggan(kueri, ubah.namaTampil, transaction);
    }
    await tulisPerubahanPesanan(kueri, pesanan, ubah, transaction);
    if (item) {
      await kueri.itemPesanan.destroy({ where: { orderId: id }, transaction });
      await kueri.itemPesanan.bulkCreate(item.map((satu) => ({ ...satu, orderId: id })), { transaction });
    }
    await kueri.riwayatPesanan.create({
      orderId: id,
      draftId: null,
      jenis: "ubah",
      keterangan: `Pesanan diubah. Alasan: ${masukan.alasan}`.slice(0, 255),
      sebelum,
      sesudah,
    }, { transaction });
  });

  return ringkasSatu(accountId, id, db);
}

export const ALASAN_TOLAK_PESANAN_BATAL = "Pesanan sudah dibatalkan";

/**
 * Batalkan pesanan aktif dari web. Satu transaksi: status, satu baris riwayat, dan penolakan
 * draf menunggu (ubah, batal, info bayar) yang menunjuk pesanan ini, agar tidak ada kartu yang
 * menunggu untuk pesanan yang sudah batal. Kirim ulang untuk pesanan yang sudah batal tidak
 * menulis riwayat. Pembayaran tidak dihapus; jumlahnya dikembalikan agar pemilik tahu berapa
 * yang perlu dikembalikan ke pelanggan.
 */
export async function batalkanPesanan(
  accountId: string,
  id: string,
  { alasan }: BatalPesanan,
  db: DbTulis = getDb(),
): Promise<PesananDibatalkan> {
  const kueri = kueriAkun(accountId, db.model);
  const alasanRapi = alasan?.trim() || null;

  const sudahBatal = await db.sequelize.transaction(async (transaction) => {
    // Urutan kunci sama dengan putuskanDraf (draf lalu pesanan), agar keduanya tidak saling menunggu.
    const drafSasaran = { orderId: id, status: "menunggu" as const, jenis: { [Op.ne]: "pesanan_baru" as const } };
    const drafMenunggu = await kueri.draf.findAll({
      attributes: ["id"], where: drafSasaran, transaction, lock: transaction.LOCK.UPDATE,
    });
    const baris = await kueri.pesanan.findOne({ where: { id }, transaction, lock: transaction.LOCK.UPDATE });
    if (!baris) throw new GalatLayanan(404, "pesanan_tidak_ada", "Pesanan tidak ditemukan.");
    const status = baris.getDataValue("status");
    if (status !== "aktif" && status !== "batal") {
      throw new GalatLayanan(409, "pesanan_selesai", "Pesanan yang sudah selesai tidak bisa dibatalkan.");
    }
    if (drafMenunggu.length) {
      await kueri.draf.update({
        status: "ditolak", ditolakPada: new Date(), alasanTolak: ALASAN_TOLAK_PESANAN_BATAL,
      }, { where: drafSasaran, transaction });
    }
    if (status === "batal") return true;

    await kueri.pesanan.update({ status: "batal" }, { where: { id }, transaction });
    await kueri.riwayatPesanan.create({
      orderId: id,
      draftId: null,
      jenis: "batal",
      keterangan: (alasanRapi ? `Pesanan dibatalkan. Alasan: ${alasanRapi}` : "Pesanan dibatalkan.").slice(0, 255),
      sebelum: { status },
      sesudah: { status: "batal" },
    }, { transaction });
    return false;
  });

  const pesanan = await ringkasSatu(accountId, id, db);
  return { pesanan, perluDikembalikan: pesanan.dibayar, sudahBatal };
}
