import { addDays, endOfMonth, format, parseISO, startOfMonth, subMonths } from "date-fns";
import type {
  CaraKirim,
  DaftarPesanan,
  DrafDitambah,
  IsiEkspor,
  PesananDetail,
  PesananRingkas,
  StatusBayar,
} from "@/lib/kontrak";
import { formatTanggal, formatUang } from "@/lib/format";
import daftarDraf from "@/mock/draf.json";
import hariIni from "@/mock/hari-ini.json";
import detailContoh from "@/mock/pesanan-detail.json";
import daftarContoh from "@/mock/pesanan.json";

// Selama /api/web belum ada, semua fungsi di sini membaca mock/*.json.
// Penggantinya memakai apiWeb dari lib/ui/api.ts, hanya di berkas ini.

/** Unduhan GET /api/web/ekspor.xlsx belum ada. Ubah ke true setelah rutenya jadi. */
export const EKSPOR_TERSEDIA: boolean = false;

/** POST /api/web/tambah belum ada: "Baca pesanan" membuka kartu contoh. */
export const TAMBAH_MEMAKAI_CONTOH: boolean = true;

export type SaringPesanan = {
  status?: StatusBayar;
  cari?: string;
  dari?: string;
  sampai?: string;
  cara?: CaraKirim;
  hal: number;
  per: number;
};

const semuaPesanan = daftarContoh.baris as PesananRingkas[];

/** Tanggal acuan "hari ini" untuk rentang cepat. Mock memakai tanggal data contoh. */
export function tanggalAcuanPesanan(): string {
  return hariIni.tanggal;
}

function urutanKirim(pesanan: PesananRingkas) {
  return `${pesanan.tanggalKirim} ${pesanan.jamKirim ?? "99:99"}`;
}

export function saringPesanan(baris: PesananRingkas[], saring: SaringPesanan): DaftarPesanan {
  const cari = saring.cari?.trim().toLocaleLowerCase("id") ?? "";
  const tanpaStatus = baris.filter((p) =>
    (cari === "" || [p.namaTampil, ...p.item.map((i) => i.namaMenu)].some((teks) => teks.toLocaleLowerCase("id").includes(cari)))
    && (!saring.dari || p.tanggalKirim >= saring.dari)
    && (!saring.sampai || p.tanggalKirim <= saring.sampai)
    && (!saring.cara || p.cara === saring.cara),
  );
  const hitung = (status: StatusBayar) => tanpaStatus.filter((p) => p.statusBayar === status).length;
  const cocok = tanpaStatus
    .filter((p) => !saring.status || p.statusBayar === saring.status)
    .sort((a, b) => urutanKirim(a).localeCompare(urutanKirim(b)));
  const awal = (saring.hal - 1) * saring.per;

  return {
    baris: cocok.slice(awal, awal + saring.per),
    total: cocok.length,
    jumlahPerStatus: {
      semua: tanpaStatus.length,
      belumBayar: hitung("belum_bayar"),
      dp: hitung("dp"),
      lunas: hitung("lunas"),
    },
  };
}

export async function muatDaftarPesanan(saring: SaringPesanan, signal?: AbortSignal): Promise<DaftarPesanan> {
  signal?.throwIfAborted();
  return saringPesanan(semuaPesanan, saring);
}

// Contoh detail lengkap hanya satu. Pesanan lain tidak diberi pesan asli atau riwayat karangan.
function detailDariRingkas(pesanan: PesananRingkas): PesananDetail {
  const isi = pesanan.item.map((i) => `${i.jumlah} box ${i.namaMenu}`).join(", ");
  return {
    ...pesanan,
    kutipan: null,
    riwayat: [],
    pembayaran: [],
    teksTagihan: pesanan.sisa > 0
      ? `Halo ${pesanan.namaTampil}, sisa pembayaran ${isi} untuk ${formatTanggal(pesanan.tanggalKirim)} sebesar ${formatUang(pesanan.sisa)}. Terima kasih.`
      : null,
  };
}

/** null berarti pesanan tidak ditemukan. */
export async function muatDetailPesanan(id: string, signal?: AbortSignal): Promise<PesananDetail | null> {
  signal?.throwIfAborted();
  if (id === detailContoh.id) return detailContoh as PesananDetail;
  const pesanan = semuaPesanan.find((p) => p.id === id);
  return pesanan ? detailDariRingkas(pesanan) : null;
}

/** Mock tidak membaca teks: selalu mengembalikan kartu contoh dari chat. */
export async function tambahPesanan(teks: string, signal?: AbortSignal): Promise<DrafDitambah> {
  signal?.throwIfAborted();
  if (!teks.trim()) throw new Error("Isi teks pesanan dulu.");
  const contoh = daftarDraf.draf.find((d) => d.sumber === "chat") ?? daftarDraf.draf[0];
  return { draftId: contoh.id };
}

export function urlEkspor({ dari, sampai, isi }: { dari?: string; sampai?: string; isi: IsiEkspor[] }) {
  const query = new URLSearchParams();
  if (dari) query.set("dari", dari);
  if (sampai) query.set("sampai", sampai);
  query.set("isi", isi.join(","));
  return `/api/web/ekspor.xlsx?${query}`;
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
