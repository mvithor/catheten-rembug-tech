// Mencari pesanan sasaran untuk ubah, batal, dan info bayar (Spek 02). Program, bukan AI.
import type { EkstraksiV1, PesananRingkas } from "@/lib/kontrak";
import { formatJam, formatTanggal } from "@/lib/format";
import { hariDari, hariDisebut, pisahTanggalPerubahan, tanggalAngkaDisebut, tanggalCocok, tanggalJakarta } from "./tanggal";

export type PesananAktif = Pick<
  PesananRingkas,
  "id" | "namaTampil" | "tanggalKirim" | "jamKirim" | "item" | "total"
> & Partial<Pick<PesananRingkas, "cara" | "alamat" | "dibayar" | "statusBayar" | "status">> & { namaLain?: string[] };

const SAPAAN = new Set([
  "bu", "ibu", "pak", "pa", "bapak", "mbak", "mba", "mb", "mas", "kak", "kakak",
  "bude", "budhe", "bulik", "bulek", "pakde", "pakdhe", "om", "tante", "mbah", "dik", "dek", "bun", "bunda",
]);

export const rapikan = (nama: string) => nama.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
export const tanpaSapaan = (nama: string) =>
  rapikan(nama).split(" ").filter((kata) => !SAPAAN.has(kata)).join(" ");

const SAPAAN_PEREMPUAN = new Set(["bu", "ibu", "mbak", "mba", "mb", "bude", "budhe", "bulik", "bulek", "tante", "bun", "bunda"]);
const SAPAAN_LAKI_LAKI = new Set(["pak", "pa", "bapak", "mas", "pakde", "pakdhe", "om"]);
function jenisSapaan(nama: string) {
  const [awal] = rapikan(nama).split(" ");
  return SAPAAN_PEREMPUAN.has(awal) ? "perempuan" : SAPAAN_LAKI_LAKI.has(awal) ? "laki-laki" : null;
}

export function bedaSapaan(nama: string, pembanding: string, utama = pembanding) {
  const a = jenisSapaan(nama);
  const b = jenisSapaan(pembanding) ?? jenisSapaan(utama);
  return Boolean(a && b && a !== b);
}

export function namaCocok(nama: string, daftar: string[]) {
  const inti = tanpaSapaan(nama);
  return Boolean(inti && daftar.some((n) => tanpaSapaan(n) === inti && !bedaSapaan(nama, n, daftar[0])));
}

/** Kunci pencarian memakai sapaan yang benar-benar tertulis, termasuk bila AI menghilangkannya. */
export function namaDalamBukti(nama: string, bukti: string, pesan = "") {
  const inti = tanpaSapaan(nama);
  if (!inti) return null;
  const cari = (teks: string) => {
    const panjang = inti.split(" ").length;
    return teks.split(/[,.!?;:\r\n]+/).flatMap((potongan) => {
      const kata = rapikan(potongan).split(" ");
      return kata.flatMap((_, indeks) => kata.slice(indeks, indeks + panjang).join(" ") === inti ? [kata[indeks - 1] ?? ""] : []);
    });
  };
  const kutipan = cari(bukti);
  if (!kutipan.length) return null;
  const sapaan = kutipan.filter((kata) => SAPAAN.has(kata));
  const tertulis = sapaan.length ? sapaan : cari(pesan).filter((kata) => SAPAAN.has(kata));
  const jenis = new Set(tertulis.map(jenisSapaan).filter(Boolean));
  if (jenis.size > 1) return null;
  return tertulis[0] ? `${tertulis[0]} ${inti}` : inti;
}

const namaPesanan = (p: PesananAktif) => [p.namaTampil, ...(p.namaLain ?? [])];

export function sasaranPesananLengkap(nama: string, tanggal: string | null, daftar: PesananAktif[], sekarang: Date) {
  const inti = tanpaSapaan(nama);
  const hariIni = tanggalJakarta(sekarang);
  return inti ? daftar.filter((p) => (!p.tanggalKirim || p.tanggalKirim >= hariIni)
    && (!tanggal || !p.tanggalKirim || tanggal === p.tanggalKirim)
    && namaCocok(nama, namaPesanan(p))) : [];
}

function bedaSatuHuruf(a: string, b: string) {
  if (a.length > b.length) return bedaSatuHuruf(b, a);
  if (a.length < 3 || b.length - a.length > 1 || a === b) return false;
  let i = 0;
  while (a[i] === b[i]) i++;
  return a.slice(i + Number(a.length === b.length)) === b.slice(i + 1);
}

export function saranSasaran(nama: string, tanggal: string | null, daftar: PesananAktif[], sekarang: Date) {
  const inti = tanpaSapaan(nama);
  const hariIni = tanggalJakarta(sekarang);
  return daftar.filter((p) => p.tanggalKirim >= hariIni && (!tanggal || p.tanggalKirim === tanggal)
    && namaPesanan(p).some((n) => (inti === tanpaSapaan(n) && bedaSapaan(nama, n, p.namaTampil))
      || bedaSatuHuruf(inti, tanpaSapaan(n))));
}

export function ringkasSasaran(p: PesananAktif, pakaiJam = false) {
  const tanggal = p.tanggalKirim ? formatTanggal(p.tanggalKirim) : "tanggal belum dicatat";
  return `${p.namaTampil} (${[
    pakaiJam ? tanggal : tanggal.split(",")[0],
    pakaiJam && p.jamKirim ? `jam ${formatJam(p.jamKirim)}` : null,
    p.item.map((i) => `${i.namaMenu} ${i.jumlah}`).join(" + "),
  ].filter(Boolean).join(", ")})`;
}

export const teksSaranSasaran = (daftar: PesananAktif[]) =>
  `Maksudnya ${daftar.slice(0, 3).map((p) => ringkasSasaran(p).slice(0, 135)).join(" atau ")}?`;

type MasukanSasaran = {
  ekstraksi: EkstraksiV1;
  teks?: string | null;
  pesananAktif: PesananAktif[];
  sekarang: Date;
};

/**
 * Kabar bayar tidak ditujukan ke pesanan yang sudah lunas selama masih ada calon yang punya sisa.
 * Tanpa ini, pesanan lama yang sudah lunas ikut jadi pilihan dan pemilik ditanya "pesanan yang mana?".
 */
export function cariSasaran(masukan: MasukanSasaran): PesananAktif[] {
  const calon = cariSasaranMentah(masukan);
  if (masukan.ekstraksi.intent !== "info_bayar" || calon.length < 2) return calon;
  const belumLunas = calon.filter((p) => p.dibayar == null ? p.statusBayar !== "lunas" : p.dibayar < p.total);
  if (belumLunas.length) return belumLunas;
  // Semua sudah lunas: yang dimaksud pesanan yang masih berjalan, bukan riwayat.
  const hariIni = tanggalJakarta(masukan.sekarang);
  const berjalan = calon.filter((p) => p.tanggalKirim >= hariIni);
  return berjalan.length ? berjalan : calon;
}

function cariSasaranMentah(masukan: MasukanSasaran): PesananAktif[] {
  const { ekstraksi, teks, pesananAktif, sekarang } = masukan;
  const nama = ekstraksi.pelanggan.nama;
  if (!nama || !rapikan(nama)) return [];

  const hariIni = tanggalJakarta(sekarang);
  // Info bayar boleh menunjuk pesanan selesai yang sudah lewat (daftar dari ambilSasaranKartu, 14 hari).
  const mendatang = pesananAktif.filter((p) => p.tanggalKirim >= hariIni
    || (ekstraksi.intent === "info_bayar" && p.status === "selesai"));

  // Nama lengkap didahulukan, supaya "Bu Sari" tidak tertukar dengan "Pak Sari".
  let calon = mendatang.filter((p) => namaPesanan(p).some((n) => rapikan(n) === rapikan(nama) && !bedaSapaan(nama, n, p.namaTampil)));
  if (!calon.length) {
    calon = mendatang.filter((p) => namaCocok(nama, namaPesanan(p)));
  }

  // Tanggal lama. Untuk batal dan info bayar, kirim.tanggal menunjuk pesanan yang ada.
  // Untuk ubah, kirim.tanggal adalah nilai baru, jadi harinya dikeluarkan dari petunjuk.
  const { tanggal, frasa_tanggal } = ekstraksi.kirim;
  const isi = [teks, ekstraksi.transkrip].filter(Boolean).join("\n");
  const [, jam, menit] = /\byang\s+(?:jam|pukul)\s+(\d{1,2})(?:[.:](\d{2}))?\b/i.exec(isi) ?? [];
  if (jam && Number(jam) <= 23 && Number(menit ?? 0) <= 59) {
    const waktu = `${jam.padStart(2, "0")}:${menit ?? "00"}`;
    calon = calon.filter((p) => p.jamKirim === waktu);
  }
  if (ekstraksi.intent !== "ubah" && tanggal) return calon.filter((p) => p.tanggalKirim === tanggal);

  const perubahan = ekstraksi.intent === "ubah" ? pisahTanggalPerubahan(isi) : null;
  const rujukan = tanggalAngkaDisebut(perubahan?.lama ?? isi, ekstraksi.intent === "ubah" && !perubahan);
  if (rujukan.length) return calon.filter((p) => rujukan.some((satu) => tanggalCocok(p.tanggalKirim, satu)));

  let hari = hariDisebut(perubahan?.lama ?? isi);
  if (ekstraksi.intent === "ubah" && !perubahan) {
    // "sing Selasa mundur Rebo": frasa bisa memuat keduanya, jadi tanggal baru yang dipakai bila ada.
    const hariBaru = tanggal ? [hariDari(tanggal)] : hariDisebut(frasa_tanggal ?? "");
    hari = hari.filter((h) => !hariBaru.includes(h));
  }
  if (hari.length === 0) return calon;
  return calon.filter((p) => hari.includes(hariDari(p.tanggalKirim)));
}

/**
 * Pesanan SELESAI yang cocok dengan nama (dan tanggal, bila disebut) pesan ubah atau batal. Hanya dipakai untuk
 * menjawab "sudah selesai"; tidak pernah menjadi sasaran kartu. Aturan sasaran di atas tidak berubah.
 */
export function cariSasaranSelesai(masukan: {
  ekstraksi: EkstraksiV1;
  teks?: string | null;
  selesai: PesananAktif[];
  sekarang: Date;
}): PesananAktif[] {
  const { ekstraksi, teks, selesai, sekarang } = masukan;
  // Untuk "ubah", kirim.tanggal adalah nilai baru, jadi bukan petunjuk pesanan lama.
  const kirim = ekstraksi.intent === "batal" ? ekstraksi.kirim : { ...ekstraksi.kirim, tanggal: null };
  return cariSasaran({
    ekstraksi: { ...ekstraksi, intent: "info_bayar", kirim },
    teks,
    pesananAktif: selesai.filter((p) => p.status === "selesai"),
    sekarang,
  });
}
