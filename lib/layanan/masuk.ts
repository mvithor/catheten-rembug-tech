// Masuk (Spek 05, K5): tautan dari bot dan kode akun demo.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { Op } from "sequelize";
import { getDb, kueriAkun } from "@/lib/db";

export const UMUR_TAUTAN_MENIT = 30;

const sha256 = (teks: string) => createHash("sha256").update(teks).digest();

/** Kembalikan tautan masuk untuk dikirim bot. Yang disimpan hanya hash token. */
export async function buatTautanMasuk(accountId: string, sekarang = new Date()): Promise<string> {
  const asal = process.env.APP_URL;
  if (!asal) throw new Error("APP_URL wajib diisi.");

  const token = randomBytes(32).toString("base64url");
  const tautan = new URL("/masuk", asal);
  tautan.searchParams.set("t", token);
  await kueriAkun(accountId).token.create({
    tokenHash: sha256(token).toString("hex"),
    berlakuSampai: new Date(sekarang.getTime() + UMUR_TAUTAN_MENIT * 60_000),
  });
  return tautan.toString();
}

// Token unik dicari sebelum accountId diketahui.
export async function akunDariTautan(token: string, sekarang = new Date()): Promise<string | null> {
  const baris = await getDb().model.LoginToken.findOne({
    attributes: ["accountId"],
    where: { tokenHash: sha256(token).toString("hex"), berlakuSampai: { [Op.gt]: sekarang } },
  });
  return baris?.getDataValue("accountId") ?? null;
}

export type HasilKodeDemo =
  | { status: "ok"; accountId: string }
  | { status: "salah" }
  | { status: "belum_siap" };

export async function masukDenganKodeDemo(kode: string): Promise<HasilKodeDemo> {
  const benar = process.env.DEMO_ACCESS_CODE;
  if (!benar) return { status: "belum_siap" };
  if (!timingSafeEqual(sha256(kode), sha256(benar))) return { status: "salah" };

  // Hanya akun demo; akun biasa tidak bisa dimasuki lewat kode.
  const akun = await getDb().model.Account.findOne({
    attributes: ["id"],
    where: { demo: true },
    order: [["createdAt", "ASC"]],
  });
  return akun ? { status: "ok", accountId: akun.getDataValue("id") } : { status: "belum_siap" };
}
