import { randomUUID } from "node:crypto";
import type { Sequelize, Transaction } from "sequelize";
import { TanggalSchema } from "../../lib/kontrak";
import { cariAkunDenganNomor, kueriAkun, polaNomorWa } from "../../lib/db/akun";
import type { ModelDb } from "../models";
import { bangunDataDemo, hariIniWib, profilDemo } from "./data-demo";

type OperasiDemo = "seed" | "reset" | "undo";
type DataDemo = ReturnType<typeof bangunDataDemo>;
type KueriDemo = ReturnType<typeof kueriAkun>;

class GalatDemo extends Error {}

function idDari(peta: Map<string, string>, nama: string) {
  const id = peta.get(nama);
  if (!id) throw new GalatDemo("Rujukan menu atau pelanggan pada data demo tidak ditemukan.");
  return id;
}

async function hapusIsiDemo(kueri: KueriDemo, transaction: Transaction) {
  const opsi = { transaction };
  await kueri.pesanMasuk.destroy(opsi);
  await kueri.panggilanAi.destroy(opsi);
  await kueri.token.destroy(opsi);
  await kueri.pembayaran.destroy(opsi);
  await kueri.riwayatPesanan.destroy(opsi);
  await kueri.draf.destroy(opsi);
  await kueri.pesanan.destroy(opsi); // order_items dihapus oleh kunci asing.
  await kueri.pelanggan.destroy(opsi);
  await kueri.menu.destroy(opsi);
}

async function isiDataDemo(kueri: KueriDemo, data: DataDemo, dasar: string, transaction: Transaction) {
  const opsi = { transaction };
  const menu = data.menu.map((baris) => ({ ...baris, id: randomUUID() }));
  const pelanggan = data.pelanggan.map((baris) => ({ ...baris, id: randomUUID() }));
  const idMenu = new Map(menu.map(({ nama, id }) => [nama, id]));
  const idPelanggan = new Map(pelanggan.map(({ nama, id }) => [nama, id]));
  const pesanan = [...data.pesanan, ...data.riwayat].map((baris) => ({ ...baris, id: randomUUID() }));
  const draf = data.draf.map((baris) => ({ ...baris, id: randomUUID() }));

  await kueri.menu.bulkCreate(menu, opsi);
  await kueri.pelanggan.bulkCreate(pelanggan, opsi);
  await kueri.pesanan.bulkCreate(pesanan.map((row) => ({
    id: row.id,
    customerId: idDari(idPelanggan, row.namaTampil),
    namaTampil: row.namaTampil,
    tanggalKirim: row.tanggalKirim,
    jamKirim: row.jamKirim,
    cara: row.cara,
    alamat: row.alamat,
    status: row.status,
    total: row.total,
    sumber: row.sumber,
  })), opsi);
  await kueri.itemPesanan.bulkCreate(pesanan.flatMap((row) => row.item.map((item) => ({
    orderId: row.id,
    menuItemId: idDari(idMenu, item.namaMenu),
    ...item,
  }))), opsi);

  await kueri.pembayaran.bulkCreate(pesanan.filter(({ dibayar }) => dibayar > 0).map((row) => ({
    orderId: row.id,
    jumlah: row.dibayar,
    tanggal: row.tanggalKirim < dasar ? row.tanggalKirim : dasar,
  })), opsi);
  await kueri.riwayatPesanan.bulkCreate(pesanan.map((row) => ({
    orderId: row.id,
    jenis: "dibuat",
    keterangan: `Pesanan ${row.namaTampil} dicatat`,
    createdAt: new Date(`${row.tanggalKirim < dasar ? row.tanggalKirim : dasar}T08:00:00+07:00`),
  })), opsi);

  await kueri.draf.bulkCreate(draf.map((row) => ({
    id: row.id,
    jenis: row.jenis,
    status: row.status,
    data: row.data,
    pemeriksaan: row.pemeriksaan,
    pertanyaan: row.pertanyaan,
    createdAt: new Date(row.dibuatPada),
  })), opsi);
  await kueri.pesanMasuk.bulkCreate(draf.map((row) => ({
    draftId: row.id,
    eventId: `demo:${row.id}`,
    sumber: "whatsapp",
    tipe: row.sumber === "suara" ? "suara" : "teks",
    isi: row.teksAsli,
    transkrip: row.data.transkrip,
    mediaUrl: row.mediaUrl,
    status: "selesai",
    diterimaPada: new Date(row.dibuatPada),
  })), opsi);
}

export async function jalankanDemo(sequelize: Sequelize, model: ModelDb, operasi: OperasiDemo, lingkungan = {
  nomorWa: process.env.SEED_OWNER_WA,
  tanggalDasar: process.env.SEED_BASE_DATE,
}) {
  const { nomorWa, tanggalDasar } = lingkungan;
  if (!nomorWa || !polaNomorWa.test(nomorWa)) throw new GalatDemo("SEED_OWNER_WA wajib berupa angka dengan awalan 62.");
  const tanggal = TanggalSchema.safeParse(tanggalDasar || hariIniWib(new Date()));
  if (!tanggal.success) throw new GalatDemo("SEED_BASE_DATE harus berupa tanggal YYYY-MM-DD yang sah.");

  try {
    const data = operasi === "undo" ? null : bangunDataDemo(tanggal.data);
    await sequelize.transaction(async (transaction) => {
      // Seed dan reset dengan nomor yang sama dijalankan bergantian, termasuk saat akun belum ada.
      await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", { bind: [nomorWa], transaction });
      const ada = await cariAkunDenganNomor(nomorWa, model, { transaction, lock: transaction.LOCK.UPDATE });
      if (ada && !ada.getDataValue("demo")) throw new GalatDemo("Nomor pemilik sudah terdaftar pada akun biasa.");
      if (!ada && operasi === "undo") return;
      if (!ada && operasi === "reset") throw new GalatDemo("Akun demo belum tersedia. Jalankan db:seed dahulu.");

      const account = ada ?? await model.Account.create({ ...profilDemo, nomorWa }, { transaction });
      const kueri = kueriAkun(account.getDataValue("id"), model);
      if (ada) await hapusIsiDemo(kueri, transaction);
      if (data) {
        await kueri.akun.update(profilDemo, { transaction });
        await isiDataDemo(kueri, data, tanggal.data, transaction);
      } else {
        await kueri.akun.destroy({ transaction });
      }
    });
  } catch (galat) {
    if (galat instanceof GalatDemo) throw galat;
    throw new GalatDemo("Data demo gagal disimpan. Periksa koneksi dan pastikan migrasi sudah dijalankan.");
  }
}
