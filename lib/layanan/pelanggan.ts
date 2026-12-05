// Pelanggan (Spek 02 dan 05).
import type { Transaction } from "sequelize";
import type { kueriAkun } from "@/lib/db";
import { samakan } from "@/lib/periksa/perubahan";

/** Cocokkan nama atau nama lain tanpa beda huruf besar; buat bila belum ada. */
export async function cariAtauBuatPelanggan(
  kueri: ReturnType<typeof kueriAkun>,
  nama: string,
  transaction: Transaction,
): Promise<string> {
  // Sama dengan Setujui: kunci akun agar dua tulisan bersamaan tidak membuat pelanggan ganda.
  await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
  const pelanggan = (await kueri.pelanggan.findAll({ attributes: ["id", "nama", "namaLain"], transaction }))
    .map((baris) => baris.get({ plain: true }));
  const kunci = samakan(nama);
  const cocok = pelanggan.find((satu) => samakan(satu.nama) === kunci)
    ?? pelanggan.find((satu) => satu.namaLain.some((lain) => samakan(lain) === kunci));
  if (cocok) return cocok.id;
  const baru = await kueri.pelanggan.create({ nama, telepon: null, alamat: null }, { transaction });
  return baru.getDataValue("id");
}
