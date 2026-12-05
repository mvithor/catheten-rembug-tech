// Pemilih penyedia WhatsApp lewat WA_PENYEDIA. Pemanggil cukup memakai buatKlienWa().
import { buatKlienKirimdev, konfigurasiDariLingkungan, type HasilKirim, type HasilMedia, type OpsiKartuWa } from "./klien";
import { buatKlienMeta, konfigurasiMetaDariLingkungan } from "./meta";

export type PenyediaWa = "kirimdev" | "meta";

export type KlienWa = {
  kirimTeks(ke: string, teks: string, kunciIdempoten: string): Promise<HasilKirim>;
  kirimKartu(ke: string, teks: string, draftId: string, kunciIdempoten: string, opsi?: OpsiKartuWa): Promise<HasilKirim & { cadangan: boolean }>;
  tandaiDibaca(wamid: string): Promise<HasilKirim>;
  unduhMedia(media: { mediaUrl?: string | null; wamid: string }): Promise<HasilMedia>;
};

export function penyediaWa(env: Record<string, string | undefined> = process.env): PenyediaWa {
  return env.WA_PENYEDIA?.trim().toLowerCase() === "meta" ? "meta" : "kirimdev";
}

export function buatKlienWa(env: Record<string, string | undefined> = process.env): KlienWa {
  return penyediaWa(env) === "meta"
    ? buatKlienMeta(konfigurasiMetaDariLingkungan(env))
    : buatKlienKirimdev(konfigurasiDariLingkungan(env));
}

/** "Tersambung" berarti semua kunci penyedia aktif dan nomor CATHETEN terpasang, bukan hasil uji kirim. */
export function whatsappTerpasang(env: Record<string, string | undefined> = process.env) {
  const kunci = penyediaWa(env) === "meta"
    ? [env.META_WA_TOKEN, env.META_WA_PHONE_NUMBER_ID, env.META_APP_SECRET, env.META_VERIFY_TOKEN]
    : [env.KIRIMDEV_API_KEY, env.KIRIMDEV_PHONE_NUMBER_ID, env.KIRIMDEV_WEBHOOK_SECRET];
  return [...kunci, env.CATHETEN_WA_NUMBER].every((nilai) => Boolean(nilai?.trim()));
}
