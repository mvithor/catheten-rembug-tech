// Profil usaha dan status sambungan (Spek 05). Nilai lingkungan tidak pernah ikut dikirim.
import type { ModelDb } from "@/db/models";
import type { Pengaturan, UbahPengaturan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { GalatLayanan, periksaPanjang } from "./pembayaran";

// "Tersambung" berarti kunci Kirimdev terpasang di server, bukan hasil uji kirim.
function whatsappTerpasang(env: Record<string, string | undefined> = process.env) {
  return Boolean(env.KIRIMDEV_API_KEY && env.KIRIMDEV_PHONE_NUMBER_ID && env.KIRIMDEV_WEBHOOK_SECRET);
}

export async function ambilPengaturan(accountId: string, model?: ModelDb): Promise<Pengaturan> {
  const akun = await kueriAkun(accountId, model).akun.findOne({
    attributes: ["namaUsaha", "namaPemilik", "kota", "demo"],
  });
  if (!akun) throw new GalatLayanan(404, "akun_tidak_ada", "Akun tidak ditemukan.");
  const { namaUsaha, namaPemilik, kota, demo } = akun.get({ plain: true });
  return { namaUsaha, namaPemilik, kota, demo, sambungan: { whatsapp: whatsappTerpasang() } };
}

export async function ubahPengaturan(
  accountId: string,
  { namaUsaha, namaPemilik, kota }: UbahPengaturan,
  model?: ModelDb,
): Promise<Pengaturan> {
  await kueriAkun(accountId, model).akun.update({
    namaUsaha: periksaPanjang("Nama usaha", namaUsaha),
    namaPemilik: periksaPanjang("Nama pemilik", namaPemilik),
    kota: periksaPanjang("Kota", kota?.trim() ?? "") || null,
  }, {});
  return ambilPengaturan(accountId, model);
}
