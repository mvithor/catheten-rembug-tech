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

/** Semua pelanggan senama: nama dulu, lalu nama lain, tanpa beda huruf besar. */
export function pelangganSenama<T extends Pick<PelangganTersimpan, "nama" | "namaLain">>(nama: string, daftar: T[]): T[] {
  const kunci = samakan(nama);
  const tepat = daftar.filter((satu) => samakan(satu.nama) === kunci);
  return tepat.length ? tepat : daftar.filter((satu) => satu.namaLain.some((lain) => samakan(lain) === kunci));
}

/** Aturan cocok sama dengan Setujui: dari yang senama, yang alamatnya sama lebih dulu. */
export function cocokPelanggan<T extends Pick<PelangganTersimpan, "nama" | "namaLain"> & { alamat?: string | null }>(
  nama: string, daftar: T[], alamat?: string | null,
): T | undefined {
  const senama = pelangganSenama(nama, daftar);
  return senama.find((satu) => alamatSama(alamat ?? null, satu.alamat ?? null)) ?? senama[0];
}

/** Nomor dirapikan ke awalan 62. */
export function rapikanTelepon(teks: string | null | undefined): string | null {
  const angka = (teks ?? "").replace(/\D/g, "");
  if (angka.length < 9) return null;
  return angka.startsWith("0") ? `62${angka.slice(1)}` : angka;
}

/** Nomor HP Indonesia pertama yang tertulis di pesan, boleh dipisah spasi, titik, atau strip. */
export function teleponDiPesan(teks: string | null | undefined): string | null {
  const cocok = (teks ?? "").match(/(?:\+62[\s.-]?|\b62[\s.-]?|\b0)8\d(?:[\s.-]?\d){6,11}\b/);
  return cocok ? rapikanTelepon(cocok[0]) : null;
}

const SINGKATAN: Record<string, string> = { jalan: "jl", jln: "jl", gang: "gg", nomor: "no", nmr: "no", nomer: "no" };

/** Kata alamat yang dirapikan: huruf kecil, tanpa tanda baca, singkatan disamakan ("Jalan" = "Jl"). */
export function kataAlamat(alamat: string | null | undefined): string[] {
  return (alamat ?? "").toLowerCase()
    .replace(/(\p{L})(\d)|(\d)(\p{L})/gu, (_, a, b, c, d) => a ? `${a} ${b}` : `${c} ${d}`)
    .split(/[^\p{L}\p{N}]+/u).filter(Boolean)
    .map((kata) => SINGKATAN[kata] ?? kata);
}

/** Satu alamat memuat alamat lain utuh per kata: "Melati 1" tidak sama dengan "Melati 12". */
function memuat(panjang: string[], pendek: string[]) {
  for (let i = 0; i + pendek.length <= panjang.length; i++) {
    if (pendek.every((kata, j) => panjang[i + j] === kata)) return true;
  }
  return false;
}

// "Jl." dan "No." tidak membedakan alamat: "Melati 12" sama dengan "Jl. Melati No. 12".
const kataPembanding = (alamat: string | null) => kataAlamat(alamat).filter((kata) => kata !== "jl" && kata !== "no");

export function alamatSama(a: string | null, b: string | null) {
  const x = kataPembanding(a);
  const y = kataPembanding(b);
  if (!x.length || !y.length) return false;
  return x.length >= y.length ? memuat(x, y) : memuat(y, x);
}

const alamatBeda = (baru: string | null, lama: string | null) =>
  kataPembanding(baru).length > 0 && kataPembanding(lama).length > 0 && !alamatSama(baru, lama);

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

/**
 * Saran pembeda, atau null bila nama tidak cocok, pemilik sudah memilih, atau ada pelanggan senama
 * yang alamat/teleponnya sama (itu orangnya). Semua pelanggan senama dibandingkan.
 */
export function saranPelangganSama(masukan: {
  data: Pick<EkstraksiV1, "pelanggan" | "kirim">;
  teks?: string | null;
  pelanggan?: PelangganTersimpan[];
}): { kolom: string; pesan: string } | null {
  const { data, teks, pelanggan } = masukan;
  const nama = data.pelanggan.nama?.trim();
  if (!nama || !pelanggan?.length || data.pelanggan.pilihan) return null;
  const senama = pelangganSenama(nama, pelanggan);
  if (!senama.length) return null;
  const teleponBaru = teleponDiPesan(teks);
  const alamatBaru = data.kirim.alamat;
  const sama = senama.some((satu) => alamatSama(alamatBaru, satu.alamat)
    || Boolean(teleponBaru && teleponBaru === rapikanTelepon(satu.telepon)));
  if (sama) return null;
  const lama = senama.find((satu) => alamatBeda(alamatBaru, satu.alamat)
    || Boolean(teleponBaru && rapikanTelepon(satu.telepon) && teleponBaru !== rapikanTelepon(satu.telepon)));
  return lama ? { kolom: KOLOM_SARAN_PELANGGAN, pesan: teksSaranPelanggan(nama, lama, alamatBaru) } : null;
}
