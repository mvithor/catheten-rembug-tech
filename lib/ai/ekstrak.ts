// Adapter ekstraksi (K2). Tidak pernah melempar; pencatatan ai_calls dilakukan pemanggil.
import { EkstraksiV1Schema, type EkstraksiV1 } from "@/lib/kontrak";
import { buatKlien, panggilGemini, type KlienGemini } from "./gemini";
import { jenisMime, susunPrompt, type KonteksAI, type MasukanAI } from "./prompt";

export type OpsiEkstrak = {
  /** Bawaan: klien resmi dengan GEMINI_API_KEY. */
  klien?: KlienGemini;
  /** Bawaan: GEMINI_MODEL. */
  model?: string;
  /** Batas waktu per percobaan. */
  batasWaktuMs?: number;
};

export type HasilEkstrak = {
  model: string;
  /** Total semua percobaan. */
  latensiMs: number;
  tokenMasuk: number | null;
  tokenKeluar: number | null;
  /** 0 bila model tidak dipanggil. */
  percobaan: number;
} & (
  | { berhasil: true; data: EkstraksiV1; galat: null }
  /** `galat` berupa kode singkat, tanpa isi pesan. */
  | { berhasil: false; data: null; galat: string }
);

const BATAS_WAKTU_MS = 30_000;

function kodeGalat(galat: unknown): string {
  const { name, status } = (galat ?? {}) as { name?: unknown; status?: unknown };
  if (name === "TimeoutError" || name === "AbortError") return "batas_waktu";
  return typeof status === "number" ? `api_${status}` : "api_gagal";
}

function baca(teks: string | undefined): { data: EkstraksiV1 } | { galat: string } {
  let mentah: unknown;
  try {
    mentah = JSON.parse(teks ?? "");
  } catch {
    return { galat: "bukan_json" };
  }
  const hasil = EkstraksiV1Schema.safeParse(mentah);
  if (hasil.success) return { data: hasil.data };
  // Hanya nama kolom; nilai dari model tidak ikut.
  const kolom = [...new Set(hasil.error.issues.map((i) => i.path.join(".") || "akar"))];
  return { galat: `skema_tidak_sesuai: ${kolom.join(", ")}`.slice(0, 200) };
}

export async function ekstrak(
  masukan: MasukanAI,
  konteks: KonteksAI,
  opsi: OpsiEkstrak = {},
): Promise<HasilEkstrak> {
  const model = opsi.model ?? process.env.GEMINI_MODEL ?? "";
  const mulai = Date.now();
  let tokenMasuk: number | null = null;
  let tokenKeluar: number | null = null;
  let percobaan = 0;
  const catatan = () => ({ model, latensiMs: Date.now() - mulai, tokenMasuk, tokenKeluar, percobaan });
  const gagal = (galat: string): HasilEkstrak => ({ ...catatan(), berhasil: false, data: null, galat });

  const berkas = masukan.berkas ?? [];
  if (!masukan.teks?.trim() && berkas.length === 0) return gagal("masukan_kosong");
  if (berkas.some((b) => b.data.length === 0)) return gagal("masukan_kosong");
  if (berkas.some((b) => !/^(audio|image)\//.test(jenisMime(b.mimeType)))) {
    return gagal("jenis_berkas_tidak_didukung");
  }

  let galat = "api_gagal";
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!model || (!opsi.klien && !apiKey)) return gagal("konfigurasi_kurang");
    const klien = opsi.klien ?? buatKlien(apiKey!);
    const prompt = susunPrompt(masukan, konteks);

    while (percobaan < 2) {
      percobaan += 1;
      try {
        const jawaban = await panggilGemini(klien, {
          model,
          ...prompt,
          batasWaktuMs: opsi.batasWaktuMs ?? BATAS_WAKTU_MS,
        });
        const pakai = jawaban.usageMetadata;
        if (pakai) {
          tokenMasuk = (tokenMasuk ?? 0) + (pakai.promptTokenCount ?? 0);
          tokenKeluar = (tokenKeluar ?? 0) + (pakai.candidatesTokenCount ?? 0) + (pakai.thoughtsTokenCount ?? 0);
        }
        const hasil = baca(jawaban.text);
        if ("data" in hasil) {
          const data = konteks.drafAktif ? hasil.data : { ...hasil.data, menjawab_draf: false };
          return { ...catatan(), berhasil: true, data, galat: null };
        }
        galat = hasil.galat;
      } catch (e) {
        galat = kodeGalat(e);
      }
    }
  } catch (e) {
    galat = kodeGalat(e);
  }
  return gagal(galat);
}
