// Batas pemakaian AI per akun: dihitung dari baris ai_calls satu jam terakhir.
import { Op } from "sequelize";
import type { kueriAkun } from "@/lib/db";
import { MAKS_PERCOBAAN_PESAN } from "@/lib/layanan/pesan-masuk";

export const BATAS_AI_PER_JAM = 60;

/** Batas dari env BATAS_AI_PER_JAM (bilangan bulat positif); selain itu bawaan 60. */
export function batasAiPerJam(nilai = process.env.BATAS_AI_PER_JAM) {
  const angka = Number(nilai?.trim());
  return nilai?.trim() && Number.isSafeInteger(angka) && angka > 0 ? angka : BATAS_AI_PER_JAM;
}
const SATU_JAM_MS = 60 * 60 * 1000;

type KueriAkun = ReturnType<typeof kueriAkun>;

/** Banyak panggilan AI akun ini dalam 60 menit terakhir, dengan satu kueri count. */
export function hitungPanggilanAiSejam(kueri: Pick<KueriAkun, "panggilanAi">, sekarang = new Date()) {
  return kueri.panggilanAi.count({
    where: { createdAt: { [Op.gt]: new Date(sekarang.getTime() - SATU_JAM_MS) } },
  });
}

export async function batasAiTercapai(kueri: Pick<KueriAkun, "panggilanAi">, sekarang = new Date()) {
  return (await hitungPanggilanAiSejam(kueri, sekarang)) >= batasAiPerJam();
}

/** Pesan WhatsApp yang ditolak karena batas: gagal tanpa percobaan ulang. */
export function tandaiPesanKenaBatas(kueri: Pick<KueriAkun, "pesanMasuk">, idPesan: string[]) {
  return kueri.pesanMasuk.update(
    { status: "gagal", percobaan: MAKS_PERCOBAAN_PESAN, galat: "Batas pemakaian AI tercapai." },
    { where: { id: idPesan, status: "diproses" } },
  );
}
