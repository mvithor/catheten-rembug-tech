import { addDays, endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import {
  BatalPesananSchema,
  BerkasEksporSchema,
  CatatPembayaranSchema,
  DaftarPesananSchema,
  DrafDitambahSchema,
  PesananDetailSchema,
  PesananDibatalkanSchema,
  PesananRingkasSchema,
  QueryDaftarPesananSchema,
  QueryEksporSchema,
  TambahSchema,
  TipeMediaEkspor,
  UbahPesananSchema,
  type CaraKirim,
  type CatatPembayaran,
  type DaftarPesanan,
  type DrafDitambah,
  type IsiEkspor,
  type PesananDetail,
  type PesananDibatalkan,
  type PesananRingkas,
  type StatusBayar,
  type UbahPesanan,
} from "@/lib/kontrak";
import { apiWeb, ApiWebError, berkasApiWeb } from "../api";
import { namaBerkas, periksaBerkas, PESAN_JENIS_DITOLAK, PESAN_TERLALU_BESAR } from "../media/berkas";

export type SaringPesanan = {
  status?: StatusBayar;
  cari?: string;
  dari?: string;
  sampai?: string;
  cara?: CaraKirim;
  hal: number;
  per: number;
};

/** Tanggal WIB untuk pilihan rentang cepat. */
export function tanggalAcuanPesanan(): string {
  return waktuWib(new Date().toISOString()).tanggal;
}

export async function muatDaftarPesanan(saring: SaringPesanan, signal?: AbortSignal): Promise<DaftarPesanan> {
  const parameter = QueryDaftarPesananSchema.safeParse(saring);
  if (!parameter.success) throw new Error("Periksa saringan pesanan.");
  const query = new URLSearchParams();
  for (const [nama, nilai] of Object.entries(parameter.data)) {
    if (nilai !== undefined && nilai !== "") query.set(nama, String(nilai));
  }
  const hasil = DaftarPesananSchema.safeParse(await apiWeb(`pesanan?${query}`, { signal }));
  if (!hasil.success) throw new Error("Balasan server tidak bisa dibaca.");
  return hasil.data;
}

/** null berarti pesanan tidak ditemukan. */
export async function muatDetailPesanan(id: string, signal?: AbortSignal): Promise<PesananDetail | null> {
  try {
    const hasil = PesananDetailSchema.safeParse(await apiWeb(`pesanan/${encodeURIComponent(id)}`, { signal }));
    if (!hasil.success) throw new Error("Balasan server tidak bisa dibaca.");
    return hasil.data;
  } catch (galat) {
    if (galat instanceof ApiWebError && galat.status === 404) return null;
    throw galat;
  }
}

export async function catatPembayaran(id: string, pembayaran: CatatPembayaran) {
  const isi = CatatPembayaranSchema.safeParse(pembayaran);
  if (!isi.success) throw new Error("Periksa nominal dan tanggal pembayaran.");
  const hasil = PesananRingkasSchema.safeParse(await apiWeb(`pesanan/${encodeURIComponent(id)}/pembayaran`, {
    metode: "POST", isi: isi.data,
  }));
  if (!hasil.success) throw new Error("Balasan pembayaran tidak bisa dibaca. Periksa riwayat sebelum mencatat ulang.");
  return hasil.data;
}

export async function ubahPesanan(id: string, perubahan: UbahPesanan) {
  if (!perubahan.alasan.trim()) throw new Error("Alasan perubahan wajib diisi.");
  const isi = UbahPesananSchema.safeParse(perubahan);
  if (!isi.success) throw new Error("Periksa isian perubahan pesanan.");
  const hasil = PesananRingkasSchema.safeParse(await apiWeb(`pesanan/${encodeURIComponent(id)}`, {
    metode: "PATCH", isi: isi.data,
  }));
  if (!hasil.success) throw new Error("Balasan perubahan pesanan tidak bisa dibaca. Periksa riwayat pesanan.");
  return hasil.data;
}

export async function batalkanPesanan(id: string, alasan: string): Promise<PesananDibatalkan> {
  const isi = BatalPesananSchema.safeParse(alasan.trim() ? { alasan } : {});
  if (!isi.success) throw new Error("Alasan paling panjang 200 karakter.");
  const hasil = PesananDibatalkanSchema.safeParse(await apiWeb(`pesanan/${encodeURIComponent(id)}/batal`, {
    metode: "POST", isi: isi.data,
  }));
  if (!hasil.success) throw new Error("Balasan pembatalan tidak bisa dibaca. Muat ulang untuk melihat status pesanan.");
  return hasil.data;
}

export async function tandaiSelesai(id: string): Promise<PesananRingkas> {
  const hasil = PesananRingkasSchema.safeParse(await apiWeb(`pesanan/${encodeURIComponent(id)}/selesai`, { metode: "POST" }));
  if (!hasil.success) throw new Error("Balasan belum bisa dibaca. Muat ulang untuk melihat status pesanan.");
  return hasil.data;
}

export async function tambahPesanan(teks: string, signal?: AbortSignal): Promise<DrafDitambah> {
  const isi = TambahSchema.safeParse({ teks });
  if (!isi.success) throw new Error("Isi teks pesanan dulu.");
  const hasil = DrafDitambahSchema.safeParse(await apiWeb("tambah", { metode: "POST", isi: isi.data, signal }));
  if (!hasil.success) throw new Error("Balasan pembacaan pesanan tidak bisa dibaca. Periksa antrean Perlu dicek.");
  return hasil.data;
}

/** Kirim rekaman WAV atau foto nota sebagai multipart, field "berkas". Balasan sama dengan jalur teks. */
export async function tambahPesananBerkas(berkas: Blob, signal?: AbortSignal): Promise<DrafDitambah> {
  const galat = periksaBerkas(berkas);
  if (galat) throw new Error(galat); // diperiksa di klien, tidak dikirim
  const isi = new FormData();
  isi.append("berkas", berkas, namaBerkas(berkas));

  let balasan: unknown;
  try {
    balasan = await apiWeb("tambah", { metode: "POST", isi, signal });
  } catch (sebab) {
    // 413 bisa datang dari nginx tanpa badan JSON, jadi pesan dipetakan dari status.
    if (sebab instanceof ApiWebError && sebab.status === 413) {
      throw new ApiWebError(PESAN_TERLALU_BESAR, 413, "berkas_terlalu_besar");
    }
    if (sebab instanceof ApiWebError && sebab.status === 415) {
      throw new ApiWebError(PESAN_JENIS_DITOLAK, 415, "jenis_berkas_tidak_didukung");
    }
    throw sebab;
  }
  const hasil = DrafDitambahSchema.safeParse(balasan);
  if (!hasil.success) throw new Error("Balasan pembacaan pesanan tidak bisa dibaca. Periksa antrean Perlu dicek.");
  return hasil.data;
}

type PilihanEkspor = { dari?: string; sampai?: string; isi: IsiEkspor[] };

function queryEkspor({ dari, sampai, isi }: PilihanEkspor) {
  const query = new URLSearchParams();
  if (dari) query.set("dari", dari);
  if (sampai) query.set("sampai", sampai);
  query.set("isi", isi.join(","));
  return query;
}

export function urlEkspor(pilihan: PilihanEkspor) {
  return `/api/web/ekspor.xlsx?${queryEkspor(pilihan)}`;
}

export async function unduhEkspor(pilihan: PilihanEkspor, signal?: AbortSignal) {
  const query = queryEkspor(pilihan);
  if (!QueryEksporSchema.safeParse(Object.fromEntries(query)).success) {
    throw new Error("Periksa rentang tanggal dan isi unduhan.");
  }
  const { berkas, disposisi } = await berkasApiWeb(`ekspor.xlsx?${query}`, TipeMediaEkspor, signal);
  if (!BerkasEksporSchema.safeParse(berkas).success || berkas.size === 0) {
    throw new Error("Berkas Excel tidak bisa dibaca. Coba lagi.");
  }
  const nama = disposisi?.match(/filename="([a-z0-9-]+\.xlsx)"/i)?.[1] ?? "catheten.xlsx";
  return { berkas, nama };
}

// Nilai kalender (bukan teks tampilan): "YYYY-MM-DD" ke Date lokal dan sebaliknya.
export const keDate = (tanggal: string): Date => parseISO(tanggal);
export const keTanggal = (date: Date): string => format(date, "yyyy-MM-dd");

export type Rentang = { dari: string; sampai: string };

export const RENTANG_CEPAT = [
  { kunci: "hari_ini", label: "Hari ini" },
  { kunci: "besok", label: "Besok" },
  { kunci: "tujuh_hari", label: "7 hari ke depan" },
  { kunci: "bulan_ini", label: "Bulan ini" },
  { kunci: "bulan_lalu", label: "Bulan lalu" },
] as const;

export function rentangCepat(kunci: (typeof RENTANG_CEPAT)[number]["kunci"], acuan: string): Rentang {
  const hari = keDate(acuan);
  const rentang = (dari: Date, sampai: Date) => ({ dari: keTanggal(dari), sampai: keTanggal(sampai) });
  switch (kunci) {
    case "hari_ini":
      return rentang(hari, hari);
    case "besok":
      return rentang(addDays(hari, 1), addDays(hari, 1));
    case "tujuh_hari":
      return rentang(hari, addDays(hari, 6));
    case "bulan_ini":
      return rentang(startOfMonth(hari), endOfMonth(hari));
    case "bulan_lalu":
      return rentang(startOfMonth(subMonths(hari, 1)), endOfMonth(subMonths(hari, 1)));
  }
}

/** Waktu ISO dari API menjadi tanggal dan jam WIB, siap diberikan ke lib/format. */
export function waktuWib(waktu: string): { tanggal: string; jam: string } {
  const wib = new Date(Date.parse(waktu) + 7 * 60 * 60 * 1000).toISOString();
  return { tanggal: wib.slice(0, 10), jam: wib.slice(11, 16) };
}
