// Merapikan formulir dari AI sebelum dipakai mencari. Fungsi murni.
import type { JenisTanya, StatusBayarTanya, TanyaPesanan, TopikTanya } from "@/lib/kontrak";

/** Nama yang diulang di jawaban dibatasi sepanjang ini (pagar luar topik). */
const MAKS_NAMA = 60;

export type SaringTanya = {
  nama: string | null;
  dari: string | null;
  sampai: string | null;
  statusBayar: StatusBayarTanya | null;
  topik: TopikTanya | null;
  menu: string | null;
};

export type Formulir = SaringTanya & { jenis: JenisTanya };

/** Satu baris tanpa tanda format WhatsApp; null bila tidak ada huruf atau angka. */
function rapikanSebutan(teks: string | null | undefined): string | null {
  const bersih = (teks ?? "").replace(/[*_~`]/g, "").replace(/\s+/g, " ").trim().slice(0, MAKS_NAMA).trim();
  return /[\p{L}\p{N}]/u.test(bersih) ? bersih : null;
}

/** Nama kosong jadi null, rentang terbalik ditukar. */
export function rapikanTanya(tanya: TanyaPesanan | null | undefined): Formulir {
  let dari = tanya?.tanggal_dari ?? null;
  let sampai = tanya?.tanggal_sampai ?? null;
  if (dari && sampai && dari > sampai) [dari, sampai] = [sampai, dari];
  return {
    jenis: tanya?.jenis ?? "pesanan",
    nama: rapikanSebutan(tanya?.nama),
    dari,
    sampai,
    statusBayar: tanya?.status_bayar ?? null,
    topik: tanya?.topik ?? null,
    menu: rapikanSebutan(tanya?.menu),
  };
}
