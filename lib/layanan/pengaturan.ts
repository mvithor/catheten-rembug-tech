// Profil usaha dan status sambungan (Spek 05).
import type { ModelDb } from "@/db/models";
import type { Pengaturan, UbahPengaturan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { whatsappTerpasang } from "@/lib/wa/penyedia";
import { KAPASITAS_MAKS, KAPASITAS_MIN } from "@/db/models/kolom-kapasitas";
import { GalatLayanan, periksaPanjang } from "./pembayaran";

function samarkanNomorPemilik(nomor: string | null | undefined): string | null {
  const lokal = nomor?.trim().replace(/^\+?62/, "0");
  if (!lokal || !/^0\d{7,}$/.test(lokal)) return null;

  const tengah = "x".repeat(Math.max(lokal.length - 7, 5));
  const awal = lokal.slice(0, 4);
  const akhir = lokal.slice(-3);
  return `${awal}-${tengah.slice(0, 4)}-${tengah.slice(4)}${akhir}`;
}

const PESAN_KAPASITAS = `Kapasitas masak per hari diisi bilangan bulat ${KAPASITAS_MIN} sampai ${KAPASITAS_MAKS} (box atau porsi), atau dikosongkan.`;

/** Layanan juga dipanggil tanpa route; nilai di luar batas ditolak di sini, bukan hanya di zod. */
function periksaKapasitas(nilai: number | null): number | null {
  if (nilai === null) return null;
  if (!Number.isInteger(nilai) || nilai < KAPASITAS_MIN || nilai > KAPASITAS_MAKS) {
    throw new GalatLayanan(400, "kapasitas_salah", PESAN_KAPASITAS);
  }
  return nilai;
}

export async function ambilPengaturan(accountId: string, model?: ModelDb): Promise<Pengaturan> {
  const akun = await kueriAkun(accountId, model).akun.findOne({
    attributes: ["namaUsaha", "namaPemilik", "kota", "demo", "nomorWa", "kapasitasBoxHarian"],
  });
  if (!akun) throw new GalatLayanan(404, "akun_tidak_ada", "Akun tidak ditemukan.");
  const { namaUsaha, namaPemilik, kota, demo, nomorWa, kapasitasBoxHarian } = akun.get({ plain: true });
  return {
    namaUsaha,
    namaPemilik,
    kota,
    kapasitasBoxHarian: kapasitasBoxHarian ?? null,
    demo,
    akunDemo: demo,
    nomorCatheten: process.env.CATHETEN_WA_NUMBER?.trim() || null,
    nomorPemilik: samarkanNomorPemilik(nomorWa),
    sambungan: { whatsapp: whatsappTerpasang() },
  };
}

export async function ubahPengaturan(
  accountId: string,
  { namaUsaha, namaPemilik, kota, kapasitasBoxHarian }: UbahPengaturan,
  model?: ModelDb,
): Promise<Pengaturan> {
  await kueriAkun(accountId, model).akun.update({
    namaUsaha: periksaPanjang("Nama usaha", namaUsaha),
    namaPemilik: periksaPanjang("Nama pemilik", namaPemilik),
    kota: periksaPanjang("Kota", kota?.trim() ?? "") || null,
    // Tidak dikirim: kapasitas tetap. Null: kapasitas tidak dipakai.
    ...(kapasitasBoxHarian !== undefined && { kapasitasBoxHarian: periksaKapasitas(kapasitasBoxHarian) }),
  }, {});
  return ambilPengaturan(accountId, model);
}
