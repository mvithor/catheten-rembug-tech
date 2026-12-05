// Webhook WhatsApp Cloud API langsung dari Meta. Urutan sama dengan webhook Kirimdev (Spek 04).
import { cariAkunDenganNomor } from "@/lib/db";
import { simpanPesanWhatsApp } from "@/lib/layanan/pesan-masuk";
import { buatKlienMeta, konfigurasiMetaDariLingkungan, rujukanMediaMeta } from "@/lib/wa/meta";
import { uraiSemuaPesan, type PesanWa } from "@/lib/wa/payload";
import { samaWaktuKonstan, verifikasiTandaTanganMeta } from "@/lib/wa/tanda-tangan";

async function tandaiDibaca(wamid: string) {
  return buatKlienMeta(konfigurasiMetaDariLingkungan()).tandaiDibaca(wamid);
}

/** GET verifikasi langganan: balas hub.challenge bila token cocok, selain itu null (403). */
export function verifikasiLanggananMeta(parameter: URLSearchParams): string | null {
  const tantangan = parameter.get("hub.challenge");
  if (parameter.get("hub.mode") !== "subscribe" || !tantangan) return null;
  return samaWaktuKonstan(parameter.get("hub.verify_token"), process.env.META_VERIFY_TOKEN?.trim())
    ? tantangan
    : null;
}

// URL unduhan Meta cepat kedaluwarsa; id media disimpan sebagai rujukan untuk diunduh penyapu.
const denganRujukanMedia = (pesan: PesanWa): PesanWa =>
  pesan.mediaId && !pesan.mediaUrl ? { ...pesan, mediaUrl: rujukanMediaMeta(pesan.mediaId) } : pesan;

export async function terimaWebhookMeta(bodyMentah: string, header: Headers) {
  const sah = verifikasiTandaTanganMeta({
    bodyMentah,
    header: header.get("X-Hub-Signature-256"),
    secret: process.env.META_APP_SECRET?.trim(),
  });
  if (!sah) return 401;

  // Change tanpa pesan (statuses kirim/terbaca) tidak menghasilkan apa pun. Pesan untuk nomor
  // bisnis lain (phone_number_id berbeda) diabaikan tanpa disimpan, sebelum mencari akun.
  const nomorBisnis = process.env.META_WA_PHONE_NUMBER_ID?.trim();
  const semua = uraiSemuaPesan(bodyMentah.replace(/^﻿/, ""), { tangkapJenisLain: true })
    .filter((pesan) => Boolean(nomorBisnis) && pesan.phoneNumberId === nomorBisnis);
  if (!semua.length) return 200;

  try {
    // Satu POST bisa memuat beberapa pesan dari pengirim yang sama: cari akun sekali per nomor.
    const akunPerNomor = new Map<string, Awaited<ReturnType<typeof cariAkunDenganNomor>>>();
    for (const nomor of new Set(semua.map((pesan) => pesan.from))) {
      akunPerNomor.set(nomor, await cariAkunDenganNomor(nomor));
    }

    for (const pesan of semua) {
      const akun = akunPerNomor.get(pesan.from);
      if (!akun) continue;
      const diterimaPada = new Date(pesan.timestamp * 1000);
      if (Number.isNaN(diterimaPada.getTime())) continue;
      // Meta tidak mengirim id event; wamid unik per pesan dan stabil saat dikirim ulang.
      const tersimpan = await simpanPesanWhatsApp(
        akun.getDataValue("id"), pesan.wamid, denganRujukanMedia(pesan), diterimaPada,
      );
      if (tersimpan) void tandaiDibaca(pesan.wamid).catch(() => {});
    }
    return 200;
  } catch {
    // Galat kueri dapat memuat nomor atau isi pesan. Meta akan mencoba ulang; event_id mencegah ganda.
    return 503;
  }
}
