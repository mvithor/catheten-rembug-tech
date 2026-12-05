// Masuk (Spek 05, K5): tautan dari bot dan kode akun demo.
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { Op } from "sequelize";
import { getDb, kueriAkun } from "@/lib/db";

export const UMUR_TAUTAN_MENIT = 30;
const BATAS_KODE = 10;
const JENDELA_KODE_MS = 5 * 60_000;
const percobaanKode = new Map<string, { jumlah: number; sampai: number }>();
let bersihkanPada = 0;

export function cobaKodeDemo(header: Headers, sekarang = Date.now()): number | null {
  // nginx menambahkan alamat koneksi pada ujung X-Forwarded-For.
  const diteruskan = header.get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? "";
  const langsung = header.get("x-real-ip")?.trim() ?? "";
  const ip = isIP(diteruskan) ? diteruskan : isIP(langsung) ? langsung : "tidak-diketahui";
  if (sekarang >= bersihkanPada) {
    for (const [alamat, catatan] of percobaanKode) {
      if (sekarang >= catatan.sampai) percobaanKode.delete(alamat);
    }
    bersihkanPada = sekarang + JENDELA_KODE_MS;
  }
  let catatan = percobaanKode.get(ip);
  if (!catatan || sekarang >= catatan.sampai) {
    catatan = { jumlah: 0, sampai: sekarang + JENDELA_KODE_MS };
    percobaanKode.set(ip, catatan);
  }
  if (catatan.jumlah >= BATAS_KODE) return Math.ceil((catatan.sampai - sekarang) / 1000);
  catatan.jumlah += 1;
  return null;
}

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
