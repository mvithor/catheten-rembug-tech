import { cariAkunDenganNomor } from "@/lib/db";
import { simpanPesanWhatsApp } from "@/lib/layanan/pesan-masuk";
import { buatKlienKirimdev, konfigurasiDariLingkungan } from "@/lib/wa/klien";
import { uraiPayload } from "@/lib/wa/payload";
import { verifikasiTandaTangan } from "@/lib/wa/tanda-tangan";

async function tandaiDibaca(wamid: string) {
  return buatKlienKirimdev(konfigurasiDariLingkungan()).tandaiDibaca(wamid);
}

export async function terimaWebhookKirimdev(bodyMentah: string, header: Headers) {
  const sah = verifikasiTandaTangan({
    bodyMentah,
    header: header.get("X-Kirim-Signature"),
    secret: process.env.KIRIMDEV_WEBHOOK_SECRET,
    sekarang: new Date(),
  });
  if (!sah) return 401;
  if (header.get("X-Kirim-Event") !== "message.received") return 200;

  const pesan = uraiPayload(bodyMentah.replace(/^\uFEFF/, ""), { tangkapJenisLain: true });
  if (!pesan) return 200;

  try {
    const akun = await cariAkunDenganNomor(pesan.from);
    if (!akun) return 200;

    const eventId = header.get("X-Kirim-Event-Id");
    const diterimaPada = new Date(pesan.timestamp * 1000);
    if (!eventId || Number.isNaN(diterimaPada.getTime())) return 400;

    const tersimpan = await simpanPesanWhatsApp(akun.getDataValue("id"), eventId, pesan, diterimaPada);
    if (tersimpan) void tandaiDibaca(pesan.wamid).catch(() => {});
    return 200;
  } catch {
    // Galat kueri dapat memuat nomor atau isi pesan. Kirimdev akan mencoba ulang.
    return 503;
  }
}
