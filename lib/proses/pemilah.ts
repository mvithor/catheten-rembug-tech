import type { TipePesanMasuk } from "@/lib/kontrak";
import { pesanDiteruskan } from "@/lib/layanan/penanda-pesan";
import { kenaliKataAksi } from "./kata-aksi";

/** `jumlahMenunggu`: semua kartu berstatus menunggu untuk nomor pengirim, bukan hanya yang terbaru. */
export type DrafAktif = { id: string; dibuatPada: Date; pertanyaan: string[]; jumlahMenunggu?: number };
type AksiDraf = "setujui" | "ubah" | "tolak";

type DataRute = {
  aksi_draf: { aksi: AksiDraf; draftId: string };
  /** Teks/suara "ya"/"tolak" saat lebih dari satu kartu menunggu: tidak ada yang diputus. */
  aksi_ambigu: { jumlah: number };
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
  pesan: {
    tipe: TipePesanMasuk; isi: string | null; draftId?: string | null; mediaUrl?: string | null;
    drafKonteks?: { id: string; status: string } | null;
  },
  drafAktif: DrafAktif | null,
  sekarang: Date,
): RutePesan {
  if (pesan.tipe === "tombol") {
    const [, aksi, draftId] = /^(setujui|ubah|tolak):([^:\s]+)$/.exec(pesan.isi ?? "") ?? [];
    if (aksi === "setujui" || aksi === "ubah" || aksi === "tolak") return { jenis: "aksi_draf", aksi, draftId };
    return { jenis: "jenis_tidak_didukung" };
  }

  // Balasan (geser) pada kartu yang masih menunggu menunjuk kartu itu, berapa pun kartu lain dan umurnya.
  const rujuk = pesan.drafKonteks?.status === "menunggu" ? pesan.drafKonteks.id : null;
  // Kartu yang dibalas sudah diputus: pesan ini tidak boleh mengenai kartu lain yang kebetulan menunggu.
  const rujukDiputus = pesan.drafKonteks && !rujuk ? pesan.drafKonteks.id : null;

  if (pesan.tipe === "teks") {
    const teks = pesan.isi?.trim().toLowerCase();
    if (teks === "hari ini") return { jenis: "hari_ini" };
    if (teks === "web" || teks === "rekap") return { jenis: "tautan_masuk" };
    // Percobaan ulang memakai draf yang sudah tertaut; pesan baru hanya untuk kartu yang masih baru.
    const draftId = pesan.draftId ?? rujuk ?? (drafAktif && drafMasihBaru(drafAktif.dibuatPada, sekarang) ? drafAktif.id : null);
    // Transkrip suara baru ada setelah AI; suara satu kata dikenali di buat-draf.ts.
    // Pesan terusan ("Ya" dari pelanggan) bukan keputusan pemilik.
    const aksi = pesanDiteruskan({ tipe: pesan.tipe, mediaUrl: pesan.mediaUrl ?? null }) ? null : kenaliKataAksi(teks);
    // Dengan lebih dari satu kartu menunggu, kata aksi tidak menunjuk kartu mana. Percobaan ulang
    // yang sudah tertaut ke draf tetap memutus kartu itu.
    // "ya"/"tolak" pada kartu yang sudah diputus dijawab dengan keadaan kartu itu.
    if (rujukDiputus && aksi && !pesan.draftId) return { jenis: "aksi_draf", aksi, draftId: rujukDiputus };
    const jumlah = drafAktif?.jumlahMenunggu ?? 1;
    if (draftId && aksi && jumlah > 1 && !pesan.draftId && !rujuk) return { jenis: "aksi_ambigu", jumlah };
    if (draftId && aksi) return { jenis: "aksi_draf", aksi, draftId };
  }

  if (rujuk) return { jenis: "jawaban_draf", draftId: rujuk };
  // Diproses sebagai pesan baru; koreksi pada kartu yang sudah disetujui ditujukan ke pesanannya (buat-draf).
  if (rujukDiputus) return { jenis: "draf_baru" };
  if (drafAktif && drafMasihBaru(drafAktif.dibuatPada, sekarang)) {
    return { jenis: "jawaban_draf", draftId: drafAktif.id };
  }
  return { jenis: "draf_baru" };
}
