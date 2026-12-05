// Menu dan harga (Spek 02 dan 05). Pesanan menyimpan salinan nama dan harga, jadi tidak ikut berubah.
import { UniqueConstraintError, type Attributes, type Transaction } from "sequelize";
import type { MenuItem, ModelDb } from "@/db/models";
import type { Menu, SimpanMenu } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { GalatLayanan, MAKS_INTEGER, periksaPanjang } from "./pembayaran";

const keMenu = ({ id, nama, harga, satuan, alias, isi, aktif }: Attributes<MenuItem>): Menu =>
  ({ id, nama, harga, satuan, alias, isi, aktif });

function hargaSah(harga: number) {
  if (harga <= 0) throw new GalatLayanan(400, "harga_tidak_sah", "Harga menu harus lebih dari Rp0.");
  if (harga > MAKS_INTEGER) throw new GalatLayanan(400, "harga_terlalu_besar", "Periksa harga menu.");
  return harga;
}

function isiSimpan({ nama, harga, satuan, alias, isi, aktif }: SimpanMenu) {
  const hargaValid = hargaSah(harga);
  return {
    nama: periksaPanjang("Nama menu", nama),
    harga: hargaValid,
    satuan,
    alias,
    aktif,
    // `isi` yang tidak dikirim dibiarkan seperti adanya.
    ...(isi !== undefined ? { isi: isi?.trim() || null } : {}),
  };
}

// Nama unik per akun dijaga indeks database.
async function tanpaNamaGanda<T>(tulis: () => Promise<T>): Promise<T> {
  try {
    return await tulis();
  } catch (galat) {
    if (galat instanceof UniqueConstraintError) {
      throw new GalatLayanan(409, "nama_menu_dipakai", "Nama menu itu sudah ada.");
    }
    throw galat;
  }
}

export async function daftarMenu(accountId: string, model?: ModelDb): Promise<Menu[]> {
  const menu = await kueriAkun(accountId, model).menu.findAll({ order: [["createdAt", "ASC"], ["nama", "ASC"]] });
  return menu.map((baris) => keMenu(baris.get({ plain: true })));
}

export async function tambahMenu(accountId: string, masukan: SimpanMenu, model?: ModelDb, transaction?: Transaction): Promise<Menu> {
  const data = { isi: null, ...isiSimpan(masukan) };
  const baris = await tanpaNamaGanda(() => kueriAkun(accountId, model).menu.create(data, { transaction }));
  return keMenu(baris.get({ plain: true }));
}

export async function ubahMenu(
  accountId: string, id: string, masukan: SimpanMenu | Pick<SimpanMenu, "aktif"> | Pick<SimpanMenu, "harga">,
  model?: ModelDb, transaction?: Transaction,
): Promise<Menu> {
  const kueri = kueriAkun(accountId, model);
  const data = "nama" in masukan ? isiSimpan(masukan)
    : "harga" in masukan ? { harga: hargaSah(masukan.harga) } : { aktif: masukan.aktif };
  await tanpaNamaGanda(() => kueri.menu.update(data, { where: { id }, transaction }));
  const baris = await kueri.menu.findOne({ where: { id }, transaction });
  if (!baris) throw new GalatLayanan(404, "menu_tidak_ada", "Menu tidak ditemukan.");
  return keMenu(baris.get({ plain: true }));
}
