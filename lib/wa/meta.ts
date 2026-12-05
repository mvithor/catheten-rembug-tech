// Klien WhatsApp Cloud API langsung dari Meta. Tidak menulis log apa pun, supaya isi pesan dan nomor tidak tercatat.
import {
  alasanGagalSambung, TEKS_CADANGAN_KARTU, tombolKartu, type HasilKirim, type HasilMedia,
} from "./klien";

export const VERSI_GRAPH = "v23.0";
const ASAL_GRAPH = "https://graph.facebook.com";
/** Awalan kolom media_url untuk media Meta: URL unduhan Meta kedaluwarsa, jadi yang disimpan id media. */
const AWALAN_RUJUKAN = "meta-media:";
// Token hanya dikirim ke host media Meta.
const HOST_MEDIA = /(^|\.)(fbsbx|facebook|whatsapp)\.(com|net)$/;
const MAKS_LOMPATAN = 2;

export type KonfigurasiMeta = {
  token: string;
  phoneNumberId: string;
  fetch?: typeof fetch;
  batasWaktuMs?: number;
};

export function konfigurasiMetaDariLingkungan(
  env: Record<string, string | undefined> = process.env,
): Pick<KonfigurasiMeta, "token" | "phoneNumberId"> {
  const token = env.META_WA_TOKEN?.trim();
  const phoneNumberId = env.META_WA_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    throw new Error("META_WA_TOKEN dan META_WA_PHONE_NUMBER_ID harus diisi.");
  }
  return { token, phoneNumberId };
}

export const rujukanMediaMeta = (mediaId: string) => `${AWALAN_RUJUKAN}${mediaId}`;

function idDariRujukan(mediaUrl: string | null | undefined) {
  return mediaUrl?.startsWith(AWALAN_RUJUKAN) ? mediaUrl.slice(AWALAN_RUJUKAN.length) || null : null;
}

// Meta tidak mengenal Idempotency-Key. Kiriman yang sudah berhasil diingat per proses
// (penyapu berjalan di satu proses), jadi percobaan ulang dengan kunci sama tidak mengirim dua kali.
const MAKS_INGATAN = 2000;
const UMUR_INGATAN_MS = 24 * 60 * 60 * 1000;

function buatIngatan() {
  const isi = new Map<string, { wamid: string | null; pada: number }>();
  return {
    ambil(kunci: string, sekarang: number) {
      const catatan = isi.get(kunci);
      if (!catatan) return null;
      if (sekarang - catatan.pada > UMUR_INGATAN_MS) {
        isi.delete(kunci);
        return null;
      }
      return catatan;
    },
    simpan(kunci: string, wamid: string | null, sekarang: number) {
      isi.set(kunci, { wamid, pada: sekarang });
      if (isi.size > MAKS_INGATAN) isi.delete(isi.keys().next().value!);
    },
  };
}

const ingatanBersama = buatIngatan();

export function buatKlienMeta(konfig: KonfigurasiMeta & { ingatan?: ReturnType<typeof buatIngatan> }) {
  const { token, phoneNumberId, batasWaktuMs = 10_000 } = konfig;
  const ambil = konfig.fetch ?? fetch;
  const ingatan = konfig.ingatan ?? ingatanBersama;
  const otorisasi = { Authorization: `Bearer ${token}` };
  const alamatPesan = `${ASAL_GRAPH}/${VERSI_GRAPH}/${encodeURIComponent(phoneNumberId)}/messages`;

  async function kirim(isi: Record<string, unknown>, kunciIdempoten: string | null): Promise<HasilKirim> {
    if (kunciIdempoten) {
      const lama = ingatan.ambil(kunciIdempoten, Date.now());
      if (lama) return { ok: true, wamid: lama.wamid };
    }
    try {
      const respons = await ambil(alamatPesan, {
        method: "POST",
        headers: { ...otorisasi, "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", ...isi }),
        signal: AbortSignal.timeout(batasWaktuMs),
      });
      if (!respons.ok) return { ok: false, status: respons.status, galat: "Meta menolak permintaan." };
      const badan = await respons.json().catch(() => null);
      const wamid: string | null = badan?.messages?.[0]?.id ?? null;
      if (kunciIdempoten) ingatan.simpan(kunciIdempoten, wamid, Date.now());
      return { ok: true, wamid };
    } catch (galat) {
      return { ok: false, status: null, galat: alasanGagalSambung(galat) };
    }
  }

  const tujuan = (nomor: string) => nomor.replace(/\D/g, "");

  const kirimTeks = (ke: string, teks: string, kunciIdempoten: string) =>
    kirim({ recipient_type: "individual", to: tujuan(ke), type: "text", text: { body: teks } }, kunciIdempoten);

  async function kirimKartu(
    ke: string,
    teks: string,
    draftId: string,
    kunciIdempoten: string,
    opsi?: Parameters<typeof tombolKartu>[1],
  ): Promise<HasilKirim & { cadangan: boolean }> {
    const hasil = await kirim(
      {
        recipient_type: "individual",
        to: tujuan(ke),
        type: "interactive",
        interactive: { type: "button", body: { text: teks.slice(0, 1024) }, action: { buttons: tombolKartu(draftId, opsi) } },
      },
      kunciIdempoten,
    );
    if (hasil.ok) return { ...hasil, cadangan: false };
    const teksCadangan = await kirimTeks(ke, `${teks}\n${TEKS_CADANGAN_KARTU}`, `${kunciIdempoten}:teks`);
    return { ...teksCadangan, cadangan: true };
  }

  const tandaiDibaca = (wamid: string) =>
    kirim({ status: "read", message_id: wamid, typing_indicator: { type: "text" } }, null);

  async function ambilDenganBatas(url: string, redirect?: RequestRedirect) {
    return ambil(url, { headers: otorisasi, signal: AbortSignal.timeout(batasWaktuMs), ...(redirect && { redirect }) });
  }

  const alamatMeta = (alamat: URL) => alamat.protocol === "https:" && HOST_MEDIA.test(alamat.hostname);

  /** Redirect diikuti manual (maks 2 lompatan) dan hanya ke host Meta, supaya token tidak bocor. */
  async function ambilMedia(alamat: URL): Promise<Response | null> {
    for (let lompatan = 0; lompatan <= MAKS_LOMPATAN; lompatan++) {
      const respons = await ambilDenganBatas(alamat.href, "manual");
      if (respons.status < 300 || respons.status >= 400) return respons;
      const lokasi = respons.headers.get("location");
      if (lompatan === MAKS_LOMPATAN || !lokasi) return null;
      try {
        alamat = new URL(lokasi, alamat);
      } catch {
        return null;
      }
      if (!alamatMeta(alamat)) return null;
    }
    return null;
  }

  async function unduhMedia(media: { mediaUrl?: string | null; mediaId?: string | null; wamid: string }): Promise<HasilMedia> {
    const mediaId = media.mediaId ?? idDariRujukan(media.mediaUrl);
    if (!mediaId) return { ok: false, status: null, galat: "Id media tidak ada." };
    try {
      const info = await ambilDenganBatas(`${ASAL_GRAPH}/${VERSI_GRAPH}/${encodeURIComponent(mediaId)}`);
      if (!info.ok) return { ok: false, status: info.status, galat: "Info media gagal diambil." };
      const badan = await info.json().catch(() => null);
      let alamat: URL;
      try {
        alamat = new URL(String(badan?.url ?? ""));
      } catch {
        return { ok: false, status: null, galat: "Alamat media tidak sah." };
      }
      if (!alamatMeta(alamat)) {
        return { ok: false, status: null, galat: "Alamat media bukan milik Meta." };
      }
      const respons = await ambilMedia(alamat);
      if (!respons) return { ok: false, status: null, galat: "Pengalihan media tidak sah." };
      if (!respons.ok) return { ok: false, status: respons.status, galat: "Media gagal diunduh." };
      return {
        ok: true,
        data: new Uint8Array(await respons.arrayBuffer()),
        mimeType: respons.headers.get("content-type") ?? badan?.mime_type ?? null,
      };
    } catch (galat) {
      return { ok: false, status: null, galat: alasanGagalSambung(galat) };
    }
  }

  return { kirimTeks, kirimKartu, tandaiDibaca, unduhMedia };
}

export { buatIngatan as buatIngatanKiriman };
export type KlienMeta = ReturnType<typeof buatKlienMeta>;
