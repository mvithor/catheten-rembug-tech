// Pelanggan (Spek 02 dan 05).
import { Op, type Attributes, type Transaction } from "sequelize";
import type { Customer, ModelDb } from "@/db/models";
import type { Pelanggan, PesananRingkas, UbahPelanggan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { cocokPelanggan } from "@/lib/periksa/pelanggan-sama";
import { GalatLayanan, periksaPanjang } from "./pembayaran";
import { ambilPesananRingkas } from "./pesanan-ringkas";

/**
 * Cocokkan nama atau nama lain tanpa beda huruf besar; dari yang senama, yang alamatnya sama
 * dipilih. Buat bila belum ada, dengan alamat pesanan agar pesanan berikutnya bisa dibandingkan.
 */
export async function cariAtauBuatPelanggan(
  kueri: ReturnType<typeof kueriAkun>,
  nama: string,
  transaction: Transaction,
  /** `baru`: pemilik memilih pelanggan baru walau namanya sama. `alamat`: alamat kirim pesanan ini. */
  opsi: { baru?: boolean; alamat?: string | null } = {},
): Promise<string> {
  // Kunci akun agar dua tulisan bersamaan (Setujui, ubah pesanan) tidak membuat pelanggan ganda.
  await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
  if (!opsi.baru) {
    const pelanggan = (await kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain", "alamat"], transaction }))
      .map((baris) => baris.get({ plain: true }));
    const cocok = cocokPelanggan(nama, pelanggan, opsi.alamat);
    if (cocok) return cocok.id;
  }
  const alamat = opsi.alamat?.trim() || null;
  const baru = await kueri.pelanggan.create({ nama, telepon: null, alamat }, { transaction });
  return baru.getDataValue("id");
}

type BarisPelanggan = Attributes<Customer>;

/** Jumlah pesanan, nilai, dan sisa per pelanggan; pesanan batal tidak dihitung. Empat kueri tetap. */
async function denganHitungan(
  accountId: string,
  pelanggan: BarisPelanggan[],
  model?: ModelDb,
  transaction?: Transaction,
): Promise<Pelanggan[]> {
  if (!pelanggan.length) return [];
  const where = { customerId: { [Op.in]: pelanggan.map(({ id }) => id) }, status: { [Op.ne]: "batal" as const } };
  const [rujukan, pesanan] = await Promise.all([
    kueriAkun(accountId, model).pesanan.findAll({ attributes: ["id", "customerId"], where, transaction }),
    ambilPesananRingkas(accountId, where, model, transaction),
  ]);
  const ringkas = new Map(pesanan.map((baris) => [baris.id, baris]));
  const milik = new Map<string, PesananRingkas[]>();
  for (const baris of rujukan) {
    const satu = ringkas.get(baris.getDataValue("id"));
    const pemilik = baris.getDataValue("customerId");
    if (!satu || !pemilik) continue;
    const daftar = milik.get(pemilik);
    if (daftar) daftar.push(satu);
    else milik.set(pemilik, [satu]);
  }

  return pelanggan.map(({ id, nama, namaLain, alamat, telepon }) => {
    const daftar = milik.get(id) ?? [];
    return {
      id,
      nama,
      namaLain,
      alamat,
      telepon,
      pesanan: daftar.length,
      nilai: daftar.reduce((total, satu) => total + satu.total, 0),
      belumLunas: daftar.reduce((total, satu) => total + satu.sisa, 0),
    };
  });
}

/** Terurut menurut nama. `cari` mencocokkan nama, nama lain, alamat, atau telepon. */
export async function daftarPelanggan(accountId: string, cari?: string, model?: ModelDb): Promise<Pelanggan[]> {
  const kunci = cari?.toLowerCase() ?? "";
  const pelanggan = (await kueriAkun(accountId, model).pelanggan.findAll())
    .map((baris) => baris.get({ plain: true }))
    .filter((satu) => !kunci || [satu.nama, ...satu.namaLain, satu.alamat, satu.telepon]
      .some((teks) => teks?.toLowerCase().includes(kunci)))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  return denganHitungan(accountId, pelanggan, model);
}

export async function ubahPelanggan(
  accountId: string,
  id: string,
  masukan: UbahPelanggan,
  model?: ModelDb,
  transaction?: Transaction,
): Promise<Pelanggan> {
  const kueri = kueriAkun(accountId, model);
  const kosongNull = (label: string, teks: string | null) => periksaPanjang(label, teks?.trim() ?? "") || null;
  const ubah: Partial<BarisPelanggan> = {};
  if (masukan.nama !== undefined) ubah.nama = periksaPanjang("Nama", masukan.nama);
  if (masukan.namaLain !== undefined) ubah.namaLain = masukan.namaLain;
  if (masukan.telepon !== undefined) ubah.telepon = kosongNull("Telepon", masukan.telepon);
  if (masukan.alamat !== undefined) ubah.alamat = masukan.alamat?.trim() || null;

  // Nama pada pesanan lama tetap: itu nama saat dicatat.
  if (Object.keys(ubah).length) await kueri.pelanggan.update(ubah, { where: { id }, transaction });
  const baris = await kueri.pelanggan.findOne({ where: { id }, transaction });
  if (!baris) throw new GalatLayanan(404, "pelanggan_tidak_ada", "Pelanggan tidak ditemukan.");
  const [hasil] = await denganHitungan(accountId, [baris.get({ plain: true })], model, transaction);
  return hasil;
}
