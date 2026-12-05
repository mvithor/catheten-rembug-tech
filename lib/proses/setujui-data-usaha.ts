import { isDeepStrictEqual } from "node:util";
import { randomUUID } from "node:crypto";
import { cast, col, fn, Op, type Attributes, type Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import { PerubahanDataUsahaSchema } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { ambilMenuDraf, ambilPesanDraf, teksPesanDraf } from "@/lib/layanan/konteks-draf";
import { tambahMenu, ubahMenu } from "@/lib/layanan/menu";
import { ubahPelanggan } from "@/lib/layanan/pelanggan";
import { GalatLayanan } from "@/lib/layanan/pembayaran";
import { periksaDataUsaha } from "@/lib/periksa/data-usaha";
import { cariMenu } from "@/lib/periksa/perubahan";

export class GalatPersetujuanUsaha extends Error {}

async function perbaruiKartuBermenu(kueri: ReturnType<typeof kueriAkun>, menuId: string, transaction: Transaction) {
  const menunggu = { status: "menunggu" as const, jenis: { [Op.in]: ["pesanan_baru", "ubah"] as const } };
  const draf = (await kueri.draf.findAll({
    where: menunggu, attributes: ["id", "data", "orderId", "updatedAt"], transaction,
  })).map((baris) => baris.get({ plain: true }));
  if (!draf.length) return;
  const orderIds = [...new Set(draf.flatMap(({ orderId }) => orderId ? [orderId] : []))];
  const [menu, itemLama] = await Promise.all([
    ambilMenuDraf(kueri, transaction),
    orderIds.length ? kueri.itemPesanan.findAll({
      where: { orderId: { [Op.in]: orderIds }, [Op.or]: [{ menuItemId: menuId }, { menuItemId: null }] },
      attributes: ["orderId", "menuItemId", "namaMenu"], transaction,
    }) : [],
  ]);
  const pesananBermenu = new Set(itemLama.flatMap((baris) => {
    const { orderId, menuItemId, namaMenu } = baris.get({ plain: true });
    return (menuItemId ?? cariMenu(namaMenu, menu)?.id) === menuId ? [orderId] : [];
  }));
  const terkait = draf.filter(({ data, orderId }) => (orderId && pesananBermenu.has(orderId))
    || data.item.some((satu) => (cariMenu(satu.menu, menu) ?? cariMenu(satu.teks, menu))?.id === menuId));
  if (!terkait.length) return;

  // Satu tulis untuk semua draf. Tanda milik program tetap ada walau kartu WhatsApp dikirim ulang.
  const penanda = fn("to_jsonb", cast(randomUUID(), "text"));
  const data = fn("jsonb_set", col("data"), "{menuDiperbarui}", penanda) as unknown as Attributes<Draft>["data"];
  const versi = terkait.reduce((waktu, satu) => Math.max(waktu, satu.updatedAt.getTime() + 1), Date.now());
  await kueri.draf.update({ data, kartuWaId: null, updatedAt: new Date(versi) }, {
    where: { ...menunggu, id: { [Op.in]: terkait.map(({ id }) => id) } }, transaction, silent: true,
  });
}

export async function setujuiDataUsaha(
  accountId: string, kueri: ReturnType<typeof kueriAkun>, draf: Attributes<Draft>,
  transaction: Transaction, sekarang: Date, pesanId?: string,
): Promise<string | null> {
  const simpanan = PerubahanDataUsahaSchema.safeParse(draf.data.perubahanUsaha);
  if (!simpanan.success || draf.data.intent !== draf.jenis) return "Perubahan data tidak tersedia. Kirim ulang pesannya.";

  try {
    // putuskanDraf mengunci akun sebelum mengunci kartu dan memeriksa menu.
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
        await perbaruiKartuBermenu(kueri, ubah.id, transaction);
        break;
      case "nonaktif":
        await ubahMenu(accountId, ubah.id, { aktif: ubah.baru }, undefined, transaction);
        await perbaruiKartuBermenu(kueri, ubah.id, transaction);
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
