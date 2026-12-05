// Pengurai payload webhook berformat Meta. Jenis lain diabaikan, payload rusak menghasilkan null.
import { z } from "zod";

export type PesanWa = {
  from: string;
  wamid: string;
  /** Detik epoch. */
  timestamp: number;
  tipe: "teks" | "suara" | "foto" | "tombol";
  /** Teks pesan, caption media, atau id tombol. */
  isi: string | null;
  mediaId: string | null;
  mediaUrl: string | null;
  mimeType: string | null;
  diteruskan: boolean;
  phoneNumberId: string | null;
  /** wamid pesan yang dibalas (context.id), misalnya kartu tempat tombol ditekan. */
  konteksWamid?: string | null;
};

const teks = z.string().min(1).optional().catch(undefined);
const Kirim = z.object({ media_url: teks }).optional().catch(undefined);
const Media = z.object({ id: teks, mime_type: teks, caption: teks }).optional().catch(undefined);

const Pesan = z.object({
  from: z.string().regex(/^\d+$/),
  id: z.string().min(1),
  timestamp: z.union([z.string().regex(/^\d+$/), z.int().positive()]).transform(Number),
  type: z.string(),
  text: z.object({ body: z.string() }).optional().catch(undefined),
  audio: Media,
  image: Media,
  interactive: z.object({ button_reply: z.object({ id: z.string().min(1) }) }).optional().catch(undefined),
  context: z.object({
    id: z.string().min(1).optional().catch(undefined),
    forwarded: z.boolean().optional(),
    frequently_forwarded: z.boolean().optional(),
  })
    .optional().catch(undefined),
  kirim: Kirim,
});

const Payload = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({
      value: z.object({
        metadata: z.object({ phone_number_id: teks }).optional().catch(undefined),
        messages: z.array(z.unknown()).min(1),
        kirim: Kirim,
      }),
    })).min(1),
  })).min(1),
  kirim: Kirim,
});

const Nilai = z.object({
  metadata: z.object({ phone_number_id: teks }).optional().catch(undefined),
  messages: z.array(z.unknown()).optional().catch(undefined),
  kirim: Kirim,
});

const PayloadLonggar = z.object({
  entry: z.array(z.object({
    changes: z.array(z.object({ value: z.unknown() })).optional().catch(undefined),
  })),
  kirim: Kirim,
});

type Kirim = z.infer<typeof Kirim>;

function bacaJson(masukan: unknown): unknown {
  if (typeof masukan !== "string") return masukan;
  try {
    return JSON.parse(masukan);
  } catch {
    return undefined;
  }
}

function uraiPesan(
  mentah: unknown, metadata: { phone_number_id?: string } | undefined, kirimLuar: Kirim[], tangkapJenisLain: boolean,
): PesanWa | null {
  const hasil = Pesan.safeParse(mentah);
  if (!hasil.success) return null;
  const p = hasil.data;

  const dasar = {
    from: p.from,
    wamid: p.id,
    timestamp: p.timestamp,
    mediaId: null,
    mediaUrl: null,
    mimeType: null,
    diteruskan: Boolean(p.context?.forwarded || p.context?.frequently_forwarded),
    phoneNumberId: metadata?.phone_number_id ?? null,
    konteksWamid: p.context?.id ?? null,
  };
  // Untuk penyapu, simpan identitas pesan saja memakai jalur tombol tanpa ID aksi.
  // Penyapu memberi petunjuk format tanpa membuka lampiran, menyimpan isi, atau memanggil AI.
  const jenisLain = (): PesanWa | null => tangkapJenisLain ? { ...dasar, tipe: "tombol", isi: null, konteksWamid: null } : null;

  if (p.type === "text") {
    return p.text?.body.trim() ? { ...dasar, tipe: "teks", isi: p.text.body } : jenisLain();
  }
  if (p.type === "interactive") {
    return p.interactive ? { ...dasar, tipe: "tombol", isi: p.interactive.button_reply.id } : jenisLain();
  }
  if (p.type !== "audio" && p.type !== "image") return jenisLain();

  const media = p[p.type];
  const mediaUrl = [p.kirim, ...kirimLuar].find((k) => k?.media_url)?.media_url ?? null;
  if (!media?.id && !mediaUrl) return jenisLain();
  return {
    ...dasar,
    tipe: p.type === "audio" ? "suara" : "foto",
    isi: media?.caption ?? null,
    mediaId: media?.id ?? null,
    mediaUrl,
    mimeType: media?.mime_type ?? null,
  };
}

/** Mengambil `entry[0].changes[0].value.messages[0]`. Menerima objek atau string JSON. */
export function uraiPayload(masukan: unknown, { tangkapJenisLain = false } = {}): PesanWa | null {
  const payload = Payload.safeParse(bacaJson(masukan));
  if (!payload.success) return null;
  const { value } = payload.data.entry[0].changes[0];
  return uraiPesan(value.messages[0], value.metadata, [value.kirim, payload.data.kirim], tangkapJenisLain);
}

/**
 * Semua pesan yang dikenali dari satu POST (Meta dapat menggabungkan beberapa entry, change,
 * dan pesan). Change tanpa `messages`, misalnya `statuses` kirim/terbaca, dilewati.
 */
export function uraiSemuaPesan(masukan: unknown, { tangkapJenisLain = false } = {}): PesanWa[] {
  const payload = PayloadLonggar.safeParse(bacaJson(masukan));
  if (!payload.success) return [];
  const hasil: PesanWa[] = [];
  for (const entry of payload.data.entry) {
    for (const change of entry.changes ?? []) {
      const nilai = Nilai.safeParse(change.value);
      if (!nilai.success) continue;
      for (const mentah of nilai.data.messages ?? []) {
        const pesan = uraiPesan(mentah, nilai.data.metadata, [nilai.data.kirim, payload.data.kirim], tangkapJenisLain);
        if (pesan) hasil.push(pesan);
      }
    }
  }
  return hasil;
}
