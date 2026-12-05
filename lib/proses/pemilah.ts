import type { TipePesanMasuk } from "@/lib/kontrak";
import { kenaliKataAksi } from "./kata-aksi";

export type DrafAktif = { id: string; dibuatPada: Date; pertanyaan: string[] };
type AksiDraf = "setujui" | "ubah" | "tolak";

type DataRute = {
  aksi_draf: { aksi: AksiDraf; draftId: string };
  hari_ini: unknown;
  tautan_masuk: unknown;
  jawaban_draf: { draftId: string };
  /** Ditentukan penyapu: "ya"/"tolak" yang didahului pesan baru dalam kelompok yang sama. */
  putusan_ditunda: unknown;
  draf_baru: unknown;
  jenis_tidak_didukung: unknown;
};

export type JenisRute = keyof DataRute;
export type RutePesan<Jenis extends JenisRute = JenisRute> = {
  [Kunci in Jenis]: { jenis: Kunci } & DataRute[Kunci];
}[Jenis];

export function drafMasihBaru(dibuatPada: Date, sekarang: Date) {
  const umur = sekarang.getTime() - new Date(dibuatPada).getTime();
  return umur >= 0 && umur <= 30 * 60_000;
}

export function pilahPesan(
  pesan: { tipe: TipePesanMasuk; isi: string | null; draftId?: string | null },
  drafAktif: DrafAktif | null,
  sekarang: Date,
): RutePesan {
  if (pesan.tipe === "tombol") {
    const [, aksi, draftId] = /^(setujui|ubah|tolak):([^:\s]+)$/.exec(pesan.isi ?? "") ?? [];
    if (aksi === "setujui" || aksi === "ubah" || aksi === "tolak") return { jenis: "aksi_draf", aksi, draftId };
    return { jenis: "jenis_tidak_didukung" };
  }

  if (pesan.tipe === "teks") {
    const teks = pesan.isi?.trim().toLowerCase();
    if (teks === "hari ini") return { jenis: "hari_ini" };
    if (teks === "web" || teks === "rekap") return { jenis: "tautan_masuk" };
    const draftId = pesan.draftId ?? drafAktif?.id;
    // Transkrip suara baru ada setelah AI; suara satu kata dikenali di buat-draf.ts.
    const aksi = kenaliKataAksi(teks);
    if (draftId && aksi) return { jenis: "aksi_draf", aksi, draftId };
  }

  if (drafAktif && drafMasihBaru(drafAktif.dibuatPada, sekarang)) {
    return { jenis: "jawaban_draf", draftId: drafAktif.id };
  }
  return { jenis: "draf_baru" };
}
