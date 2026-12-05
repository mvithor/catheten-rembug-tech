// Klien Kirimdev. Tidak menulis log apa pun, supaya isi pesan dan nomor tidak tercatat.

const ASAL = "https://api.kirimdev.com";

export type KonfigurasiKirimdev = {
  apiKey: string;
  phoneNumberId: string;
  fetch?: typeof fetch;
  batasWaktuMs?: number;
};

export type HasilKirim =
  | { ok: true; wamid: string | null }
  | { ok: false; status: number | null; galat: string };

export type HasilMedia =
  | { ok: true; data: Uint8Array; mimeType: string | null }
  | { ok: false; status: number | null; galat: string };

export function konfigurasiDariLingkungan(
  env: Record<string, string | undefined> = process.env,
): Pick<KonfigurasiKirimdev, "apiKey" | "phoneNumberId"> {
  const apiKey = env.KIRIMDEV_API_KEY;
  const phoneNumberId = env.KIRIMDEV_PHONE_NUMBER_ID;
  if (!apiKey || !phoneNumberId) {
    throw new Error("KIRIMDEV_API_KEY dan KIRIMDEV_PHONE_NUMBER_ID harus diisi.");
  }
  return { apiKey, phoneNumberId };
}

export type OpsiKartuWa = { bolehUbah: boolean };

/** Tombol kartu draf, dipakai bersama oleh semua penyedia. */
export function tombolKartu(draftId: string, { bolehUbah = true }: Partial<OpsiKartuWa> = {}) {
  const aksiKartu = [["setujui", "Setujui"], ...(bolehUbah ? [["ubah", "Ubah"]] : []), ["tolak", "Tolak"]];
  return aksiKartu.map(([aksi, judul]) => ({
    type: "reply" as const,
    reply: { id: `${aksi}:${draftId}`, title: judul },
  }));
}

export const TEKS_CADANGAN_KARTU = "_Tombol tidak tampil? Balas ya untuk Setujui, atau tolak._";

export const alasanGagalSambung = (galat: unknown) =>
  galat instanceof Error && galat.name === "TimeoutError" ? "Batas waktu habis." : "Sambungan gagal.";

export function buatKlienKirimdev(konfig: KonfigurasiKirimdev) {
  const { apiKey, phoneNumberId, batasWaktuMs = 10_000 } = konfig;
  const ambil = konfig.fetch ?? fetch;
  const dasar = `${ASAL}/v1/${encodeURIComponent(phoneNumberId)}`;
  const otorisasi = { Authorization: `Bearer ${apiKey}` };

  async function kirim(isi: Record<string, unknown>, kunciIdempoten: string): Promise<HasilKirim> {
    try {
      const respons = await ambil(`${dasar}/messages`, {
        method: "POST",
        headers: { ...otorisasi, "Content-Type": "application/json", "Idempotency-Key": kunciIdempoten },
        body: JSON.stringify({ messaging_product: "whatsapp", ...isi }),
        signal: AbortSignal.timeout(batasWaktuMs),
      });
      if (!respons.ok) return { ok: false, status: respons.status, galat: "Kirimdev menolak permintaan." };
      const badan = await respons.json().catch(() => null);
      return { ok: true, wamid: badan?.messages?.[0]?.id ?? badan?.data?.messages?.[0]?.id ?? null };
    } catch (galat) {
      return { ok: false, status: null, galat: alasanGagalSambung(galat) };
    }
  }

  const tujuan = (nomor: string) => `+${nomor.replace(/\D/g, "")}`;

  const kirimTeks = (ke: string, teks: string, kunciIdempoten: string) =>
    kirim({ to: tujuan(ke), type: "text", text: { body: teks } }, kunciIdempoten);

  async function kirimKartu(
    ke: string,
    teks: string,
    draftId: string,
    kunciIdempoten: string,
    opsi?: OpsiKartuWa,
  ): Promise<HasilKirim & { cadangan: boolean }> {
    const tombol = tombolKartu(draftId, opsi);
    const hasil = await kirim(
      {
        to: tujuan(ke),
        type: "interactive",
        interactive: { type: "reply_buttons", body: { text: teks.slice(0, 1024) }, action: { buttons: tombol } },
      },
      kunciIdempoten,
    );
    if (hasil.ok) return { ...hasil, cadangan: false };
    const teksCadangan = await kirimTeks(ke, `${teks}\n${TEKS_CADANGAN_KARTU}`, `${kunciIdempoten}:teks`);
    return { ...teksCadangan, cadangan: true };
  }

  const tandaiDibaca = (wamid: string) =>
    kirim({ status: "read", message_id: wamid, typing_indicator: { type: "text" } }, `baca:${wamid}`);

  async function unduh(url: string): Promise<HasilMedia> {
    try {
      const alamat = new URL(url);
      if (alamat.protocol !== "https:") return { ok: false, status: null, galat: "Alamat media bukan https." };
      const respons = await ambil(alamat.href, {
        // Kunci hanya dikirim ke Kirimdev. Saat alihan lintas asal, fetch membuang header ini.
        headers: alamat.origin === ASAL ? otorisasi : {},
        signal: AbortSignal.timeout(batasWaktuMs),
      });
      if (!respons.ok) return { ok: false, status: respons.status, galat: "Media gagal diunduh." };
      return {
        ok: true,
        data: new Uint8Array(await respons.arrayBuffer()),
        mimeType: respons.headers.get("content-type"),
      };
    } catch (galat) {
      return { ok: false, status: null, galat: alasanGagalSambung(galat) };
    }
  }

  async function unduhMedia(media: { mediaUrl?: string | null; wamid: string }): Promise<HasilMedia> {
    if (media.mediaUrl) {
      const hasil = await unduh(media.mediaUrl);
      if (hasil.ok) return hasil;
    }
    return unduh(`${dasar}/messages/${encodeURIComponent(media.wamid)}/media`);
  }

  return { kirimTeks, kirimKartu, tandaiDibaca, unduhMedia };
}

export type KlienKirimdev = ReturnType<typeof buatKlienKirimdev>;
