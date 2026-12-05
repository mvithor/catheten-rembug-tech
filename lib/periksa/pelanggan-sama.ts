// Nama sama, orang berbeda: pesanan baru yang namanya cocok pelanggan lama tetapi alamat atau
// teleponnya berbeda dari yang tersimpan diberi saran pembeda. Peringatan saja, tidak memblokir.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { samakan } from "./perubahan";

export type PelangganTersimpan = {
  id: string;
  nama: string;
  namaLain: string[];
  alamat: string | null;
  telepon: string | null;
};

export const KOLOM_SARAN_PELANGGAN = "saran.pelanggan";

/** Aturan cocok sama dengan Setujui: nama dulu, lalu nama lain, tanpa beda huruf besar. */
export function cocokPelanggan<T extends Pick<PelangganTersimpan, "nama" | "namaLain">>(nama: string, daftar: T[]): T | undefined {
  const kunci = samakan(nama);
  return daftar.find((satu) => samakan(satu.nama) === kunci)
    ?? daftar.find((satu) => satu.namaLain.some((lain) => samakan(lain) === kunci));
}

/** Nomor dirapikan ke awalan 62. */
export function rapikanTelepon(teks: string | null | undefined): string | null {
  const angka = (teks ?? "").replace(/\D/g, "");
  if (angka.length < 9) return null;
  return angka.startsWith("0") ? `62${angka.slice(1)}` : angka;
}

/** Nomor HP Indonesia pertama yang tertulis di pesan. */
export function teleponDiPesan(teks: string | null | undefined): string | null {
  const cocok = (teks ?? "").match(/(?:\+?62|\b0)8\d(?:[\s-]?\d){6,11}\b/);
  return cocok ? rapikanTelepon(cocok[0]) : null;
}

const rapikanAlamat = (alamat: string) => samakan(alamat).replace(/[.,]/g, " ").replace(/\b(?:jl|jln|jalan)\b/g, "").replace(/\s+/g, " ").trim();

function alamatBeda(baru: string | null, lama: string | null) {
  if (!baru?.trim() || !lama?.trim()) return false;
  const a = rapikanAlamat(baru);
  const b = rapikanAlamat(lama);
  return Boolean(a && b && !a.includes(b) && !b.includes(a));
}

const KATA_UMUM = new Set(["jl", "jln", "jalan", "gg", "gang", "no", "nomor", "rt", "rw", "km", "blok", "perum", "perumahan", "dusun", "dsn", "desa", "ds", "kel", "kec", "dekat", "depan", "belakang", "samping", "sebelah", "di"]);

/** Pembeda dari alamat pesan: kata pertama yang bukan kata umum atau angka. */
function pembedaDariAlamat(alamat: string | null): string | null {
  const kata = (alamat ?? "").split(/[\s.,/]+/).find((satu) => /^[a-z]{3,}$/i.test(satu) && !KATA_UMUM.has(satu.toLowerCase()));
  return kata ? kata.charAt(0).toUpperCase() + kata.slice(1).toLowerCase() : null;
}

export function teksSaranPelanggan(nama: string, lama: Pick<PelangganTersimpan, "nama" | "alamat" | "telepon">, alamatBaru: string | null) {
  const keterangan = lama.alamat?.trim() || lama.telepon?.trim();
  const contoh = `${nama} ${pembedaDariAlamat(alamatBaru) ?? "2"}`;
  return `Sudah ada ${lama.nama}${keterangan ? ` (${keterangan})` : ""}. Pelanggan yang sama? Bila beda orang, beri pembeda, misalnya '${contoh}'.`;
}

/** Saran pembeda, atau null bila nama tidak cocok, pemilik sudah memilih, atau alamat/telepon sama atau kosong. */
export function saranPelangganSama(masukan: {
  data: Pick<EkstraksiV1, "pelanggan" | "kirim">;
  teks?: string | null;
  pelanggan?: PelangganTersimpan[];
}): { kolom: string; pesan: string } | null {
  const { data, teks, pelanggan } = masukan;
  const nama = data.pelanggan.nama?.trim();
  if (!nama || !pelanggan?.length || data.pelanggan.pilihan) return null;
  const lama = cocokPelanggan(nama, pelanggan);
  if (!lama) return null;
  const teleponBaru = teleponDiPesan(teks);
  const teleponLama = rapikanTelepon(lama.telepon);
  const beda = alamatBeda(data.kirim.alamat, lama.alamat)
    || Boolean(teleponBaru && teleponLama && teleponBaru !== teleponLama);
  return beda ? { kolom: KOLOM_SARAN_PELANGGAN, pesan: teksSaranPelanggan(nama, lama, data.kirim.alamat) } : null;
}
