import { isDeepStrictEqual } from "node:util";
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import { PerubahanDataUsahaSchema } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { ambilPesanDraf, teksPesanDraf } from "@/lib/layanan/konteks-draf";
import { tambahMenu, ubahMenu } from "@/lib/layanan/menu";
import { ubahPelanggan } from "@/lib/layanan/pelanggan";
import { GalatLayanan } from "@/lib/layanan/pembayaran";
import { periksaDataUsaha } from "@/lib/periksa/data-usaha";

export class GalatPersetujuanUsaha extends Error {}

export async function setujuiDataUsaha(
  accountId: string, kueri: ReturnType<typeof kueriAkun>, draf: Attributes<Draft>,
  transaction: Transaction, sekarang: Date, pesanId?: string,
): Promise<string | null> {
  const simpanan = PerubahanDataUsahaSchema.safeParse(draf.data.perubahanUsaha);
  if (!simpanan.success || draf.data.intent !== draf.jenis) return "Perubahan data tidak tersedia. Kirim ulang pesannya.";

  try {
    // Dua kartu yang menambah nama menu atau nama lain harus memeriksa ulang secara berurutan.
    if (simpanan.data.aksi === "tambah" || simpanan.data.aksi === "nama_lain") {
      await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    }
    const pesan = await ambilPesanDraf(kueri, draf.id, transaction);
    const cek = await periksaDataUsaha(kueri, draf.data, teksPesanDraf(pesan), { transaction });
    if ("pesan" in cek || !isDeepStrictEqual(cek.perubahan, simpanan.data)) {
      return "Data sudah berubah sejak kartu dibuat. Tolak kartu ini lalu kirim ulang pesannya.";
    }

    const ubah = cek.perubahan;
    switch (ubah.aksi) {
      case "alamat":
      case "telepon":
        await ubahPelanggan(accountId, ubah.id, { [ubah.aksi]: ubah.baru }, undefined, transaction);
        break;
      case "nama_lain":
        await ubahPelanggan(accountId, ubah.id, { namaLain: ubah.baru }, undefined, transaction);
        break;
      case "harga":
        await ubahMenu(accountId, ubah.id, { harga: ubah.baru }, undefined, transaction);
        break;
      case "nonaktif":
        await ubahMenu(accountId, ubah.id, { aktif: ubah.baru }, undefined, transaction);
        break;
      case "tambah":
        await tambahMenu(accountId, { nama: ubah.nama, ...ubah.baru, aktif: true, alias: [] }, undefined, transaction);
        break;
    }

    await kueri.draf.update({ status: "disetujui", disetujuiPada: sekarang }, { where: { id: draf.id }, transaction });
    if (pesanId) await kueri.pesanMasuk.update({ draftId: draf.id }, { where: { id: pesanId }, transaction });
    return null;
  } catch (galat) {
    // Biarkan transaksi dibatalkan. Pesan galat SQL bisa memuat nilai telepon.
    if (galat instanceof GalatLayanan && galat.galat === "nama_menu_dipakai") {
      throw new GalatPersetujuanUsaha("Nama menu sudah dipakai. Tolak kartu ini lalu periksa daftar menu.");
    }
    throw new Error("Persetujuan data usaha gagal.");
  }
}
