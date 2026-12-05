// Mencari pesanan sasaran untuk ubah, batal, dan info bayar (Spek 02). Program, bukan AI.
import type { EkstraksiV1, PesananRingkas } from "@/lib/kontrak";
import { hariDari, hariDisebut, tanggalJakarta } from "./tanggal";

export type PesananAktif = Pick<
  PesananRingkas,
  "id" | "namaTampil" | "tanggalKirim" | "jamKirim" | "item" | "total"
> & { namaLain?: string[] };

const SAPAAN = new Set([
  "bu", "ibu", "pak", "pa", "bapak", "mbak", "mba", "mb", "mas", "kak", "kakak",
  "bude", "budhe", "bulik", "bulek", "pakde", "pakdhe", "om", "tante", "mbah", "dik", "dek", "bun", "bunda",
]);

export const rapikan = (nama: string) => nama.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const tanpaSapaan = (nama: string) =>
  rapikan(nama).split(" ").filter((kata) => !SAPAAN.has(kata)).join(" ");

export function cariSasaran(masukan: {
  ekstraksi: EkstraksiV1;
  teks?: string | null;
  pesananAktif: PesananAktif[];
  sekarang: Date;
}): PesananAktif[] {
  const { ekstraksi, teks, pesananAktif, sekarang } = masukan;
  const nama = ekstraksi.pelanggan.nama;
  if (!nama || !rapikan(nama)) return [];

  const hariIni = tanggalJakarta(sekarang);
  const mendatang = pesananAktif.filter((p) => p.tanggalKirim >= hariIni);
  const namaPesanan = (p: PesananAktif) => [p.namaTampil, ...(p.namaLain ?? [])];

  // Nama lengkap didahulukan, supaya "Bu Sari" tidak tertukar dengan "Pak Sari".
  let calon = mendatang.filter((p) => namaPesanan(p).some((n) => rapikan(n) === rapikan(nama)));
  const inti = tanpaSapaan(nama);
  if (calon.length === 0 && inti) {
    calon = mendatang.filter((p) => namaPesanan(p).some((n) => tanpaSapaan(n) === inti));
  }

  // Tanggal lama. Untuk batal dan info bayar, kirim.tanggal menunjuk pesanan yang ada.
  // Untuk ubah, kirim.tanggal adalah nilai baru, jadi harinya dikeluarkan dari petunjuk.
  const { tanggal, frasa_tanggal } = ekstraksi.kirim;
  if (ekstraksi.intent !== "ubah" && tanggal) return calon.filter((p) => p.tanggalKirim === tanggal);

  let hari = hariDisebut([teks, ekstraksi.transkrip].filter(Boolean).join("\n"));
  if (ekstraksi.intent === "ubah") {
    // "sing Selasa mundur Rebo": frasa bisa memuat keduanya, jadi tanggal baru yang dipakai bila ada.
    const hariBaru = tanggal ? [hariDari(tanggal)] : hariDisebut(frasa_tanggal ?? "");
    hari = hari.filter((h) => !hariBaru.includes(h));
  }
  if (hari.length === 0) return calon;
  return calon.filter((p) => hari.includes(hariDari(p.tanggalKirim)));
}
