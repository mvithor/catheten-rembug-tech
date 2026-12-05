// Masuk (Spek 05, K5): tautan dari bot dan kode akun demo.
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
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

// Tujuan tautan hanya jalur internal yang dikenal, agar tautan tidak bisa dipakai mengalihkan ke situs lain.
const POLA_TUJUAN = /^\/(?:(?:cek|pesanan)(?:\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})?|penjualan|pelanggan|menu)?$/;

/** Tujuan aman setelah masuk. Nilai di luar daftar diabaikan menjadi "/". */
export function tujuanMasuk(nilai: string | null | undefined): string {
  const tujuan = nilai?.toLowerCase() ?? "";
  return POLA_TUJUAN.test(tujuan) ? tujuan : "/";
}

// Tujuan ikut di-hash bersama token, jadi tujuan di tautan tidak bisa diganti tanpa membatalkan token.
// Tujuan "/" memakai hash lama agar tautan yang sudah terkirim tetap berlaku.
const hashToken = (token: string, tujuan: string) =>
  sha256(tujuan === "/" ? token : `${token}\n${tujuan}`).toString("hex");

// Token yang diturunkan dari kunci (mis. ID pesan WhatsApp) sama pada percobaan ulang, jadi isi
// balasan tetap sama dan kunci idempoten penyedia WhatsApp tidak bentrok. Hanya hash yang disimpan,
// jadi token lama tidak bisa dibaca kembali dari tabel; tanpa SESSION_SECRET token ini tidak bisa ditebak.
function tokenDariKunci(accountId: string, tujuan: string, kunci: string) {
  const rahasia = process.env.SESSION_SECRET;
  if (!rahasia) throw new Error("SESSION_SECRET wajib diisi.");
  return createHmac("sha256", rahasia).update(`masuk\n${accountId}\n${tujuan}\n${kunci}`).digest("base64url");
}

/**
 * Kembalikan tautan masuk untuk dikirim bot. Yang disimpan hanya hash token. Dengan `kunci`, token
 * diturunkan dari kunci itu dan dipakai ulang bila barisnya masih berlaku, tanpa baris baru.
 */
export async function buatTautanMasuk(
  accountId: string,
  opsi: { tujuan?: string; sekarang?: Date; kunci?: string } = {},
): Promise<string> {
  const asal = process.env.APP_URL;
  if (!asal) throw new Error("APP_URL wajib diisi.");
  const { sekarang = new Date() } = opsi;
  const tujuan = tujuanMasuk(opsi.tujuan);

  const token = opsi.kunci ? tokenDariKunci(accountId, tujuan, opsi.kunci) : randomBytes(32).toString("base64url");
  const tautan = new URL("/masuk", asal);
  tautan.searchParams.set("t", token);
  if (tujuan !== "/") tautan.searchParams.set("ke", tujuan);
  const tokenHash = hashToken(token, tujuan);
  const berlakuSampai = new Date(sekarang.getTime() + UMUR_TAUTAN_MENIT * 60_000);
  const kueri = kueriAkun(accountId);
  const ada = opsi.kunci ? await kueri.token.findOne({ where: { tokenHash }, attributes: ["berlakuSampai"] }) : null;
  if (!ada) await kueri.token.create({ tokenHash, berlakuSampai });
  else if (ada.getDataValue("berlakuSampai") < berlakuSampai) await kueri.token.update({ berlakuSampai }, { where: { tokenHash } });
  return tautan.toString();
}

// Token unik dicari sebelum accountId diketahui. Tujuan dinormalkan di sini, bukan oleh pemanggil.
export async function akunDariTautan(token: string, tujuan = "/", sekarang = new Date()): Promise<string | null> {
  const baris = await getDb().model.LoginToken.findOne({
    attributes: ["accountId"],
    where: { tokenHash: hashToken(token, tujuanMasuk(tujuan)), berlakuSampai: { [Op.gt]: sekarang } },
  });
  return baris?.getDataValue("accountId") ?? null;
}

/**
 * Pemilik tautan tanpa memeriksa masa berlaku. Hanya untuk mengarahkan pengguna yang sesinya
 * masih berlaku ke tujuan tautan lama miliknya sendiri; tidak pernah dipakai untuk membuat sesi.
 */
export async function pemilikTautan(token: string, tujuan = "/"): Promise<string | null> {
  const baris = await getDb().model.LoginToken.findOne({
    attributes: ["accountId"],
    where: { tokenHash: hashToken(token, tujuanMasuk(tujuan)) },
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
