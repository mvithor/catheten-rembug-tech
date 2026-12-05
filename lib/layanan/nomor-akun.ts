// Nomor WhatsApp tambahan untuk satu akun usaha (pemilik dan anggota tim).
import type { Sequelize } from "sequelize";
import type { ModelDb } from "@/db/models";
import { profilDemo } from "@/db/demo/data-demo";
import { cariAkunDenganNomor, kueriAkun, polaNomorWa } from "@/lib/db/akun";

export class GalatNomor extends Error {}

/** Menyamarkan nomor untuk log: 6280xxxxxx123. Tidak pernah mencetak nomor lengkap. */
export function samarkanNomor(nomor: string) {
  if (nomor.length <= 7) return "x".repeat(nomor.length);
  return `${nomor.slice(0, 4)}${"x".repeat(nomor.length - 7)}${nomor.slice(-3)}`;
}

export type HasilTambahNomor = "ditambahkan" | "sudah_terdaftar";

/**
 * Menambah nomor ke akun demo "Dapur Bu Sari". Idempoten: nomor yang sudah ada pada akun
 * yang sama hanya diperbarui labelnya. Nomor milik akun lain ditolak.
 */
export async function tambahNomorAkunDemo(
  sequelize: Sequelize, model: ModelDb, nomorWa: string, label: string | null,
): Promise<HasilTambahNomor> {
  if (!polaNomorWa.test(nomorWa)) throw new GalatNomor("Nomor wajib berupa angka dengan awalan 62.");
  const labelBersih = label?.trim() || null;
  if (labelBersih && labelBersih.length > 100) throw new GalatNomor("Label maksimal 100 karakter.");

  return sequelize.transaction(async (transaction) => {
    // Dua proses dengan nomor yang sama dijalankan bergantian.
    await sequelize.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", {
      bind: [`nomor-akun:${nomorWa}`], transaction,
    });
    const demo = await model.Account.findAll({
      where: { demo: true, namaUsaha: profilDemo.namaUsaha }, attributes: ["id"], limit: 2, transaction,
    });
    if (demo.length !== 1) throw new GalatNomor("Akun demo Dapur Bu Sari tidak ditemukan atau lebih dari satu.");
    const accountId = demo[0].getDataValue("id");

    const pemilik = await cariAkunDenganNomor(nomorWa, model, { transaction });
    if (pemilik && pemilik.getDataValue("id") !== accountId) {
      throw new GalatNomor("Nomor sudah terdaftar pada akun lain.");
    }

    const kueri = kueriAkun(accountId, model);
    const ada = pemilik ? await kueri.nomor.findOne({ where: { nomorWa }, attributes: ["id"], transaction }) : null;
    if (ada) {
      if (labelBersih) await kueri.nomor.update({ label: labelBersih }, { where: { nomorWa }, transaction });
      return "sudah_terdaftar";
    }
    await kueri.nomor.create({ nomorWa, label: labelBersih }, { transaction });
    return pemilik ? "sudah_terdaftar" : "ditambahkan";
  });
}
