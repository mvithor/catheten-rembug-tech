// Profil usaha dan status sambungan (Spek 05).
import type { ModelDb } from "@/db/models";
import type { Pengaturan, UbahPengaturan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { GalatLayanan, periksaPanjang } from "./pembayaran";

// "Tersambung" berarti kunci Kirimdev dan nomor CATHETEN terpasang di server, bukan hasil uji kirim.
function whatsappTerpasang(env: Record<string, string | undefined> = process.env) {
  return [env.KIRIMDEV_API_KEY, env.KIRIMDEV_PHONE_NUMBER_ID, env.KIRIMDEV_WEBHOOK_SECRET, env.CATHETEN_WA_NUMBER]
    .every((nilai) => Boolean(nilai?.trim()));
}

function samarkanNomorPemilik(nomor: string | null | undefined): string | null {
  const lokal = nomor?.trim().replace(/^\+?62/, "0");
  if (!lokal || !/^0\d{7,}$/.test(lokal)) return null;

  const tengah = "x".repeat(Math.max(lokal.length - 7, 5));
  const awal = lokal.slice(0, 4);
  const akhir = lokal.slice(-3);
  return `${awal}-${tengah.slice(0, 4)}-${tengah.slice(4)}${akhir}`;
}

export async function ambilPengaturan(accountId: string, model?: ModelDb): Promise<Pengaturan> {
  const akun = await kueriAkun(accountId, model).akun.findOne({
    attributes: ["namaUsaha", "namaPemilik", "kota", "demo", "nomorWa"],
  });
  if (!akun) throw new GalatLayanan(404, "akun_tidak_ada", "Akun tidak ditemukan.");
  const { namaUsaha, namaPemilik, kota, demo, nomorWa } = akun.get({ plain: true });
  return {
    namaUsaha,
    namaPemilik,
    kota,
    demo,
    akunDemo: demo,
    nomorCatheten: process.env.CATHETEN_WA_NUMBER?.trim() || null,
    nomorPemilik: samarkanNomorPemilik(nomorWa),
    sambungan: { whatsapp: whatsappTerpasang() },
  };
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
