// Unduhan Excel (Spek 05). Satu lembar per isi; pesanan batal tidak ikut, sama dengan Penjualan.
import ExcelJS from "exceljs";
import { Op } from "sequelize";
import type { ModelDb } from "@/db/models";
import type { CaraKirim, IsiEkspor, PesananRingkas, QueryEkspor, StatusBayar, SumberPesanan } from "@/lib/kontrak";
import { formatJam } from "@/lib/format";
import { kunciRekapMenu } from "@/lib/periksa/perubahan";
import { saringTanggalKirim } from "./pesanan";
import { ambilPesananRingkas } from "./pesanan-ringkas";

// Istilah K6.
const STATUS_BAYAR: Record<StatusBayar, string> = { belum_bayar: "Belum bayar", dp: "DP", lunas: "Lunas" };
const CARA: Record<CaraKirim, string> = { diantar: "Kirim", diambil: "Ambil sendiri" };
const SUMBER: Record<SumberPesanan, string> = { chat: "Chat", suara: "Voice note", foto: "Foto nota", web: "Web" };

// Tanggal dan uang disimpan sebagai nilai (bukan teks) agar bisa diurutkan dan dijumlahkan di Excel.
type Jenis = "teks" | "tanggal" | "uang" | "angka";
type Kolom = { judul: string; lebar: number; jenis: Jenis };
type Sel = string | number | Date | null;
const FORMAT_SEL: Partial<Record<Jenis, string>> = { tanggal: "yyyy-mm-dd", uang: '"Rp"#,##0' };

const kolom = (judul: string, lebar: number, jenis: Jenis = "teks"): Kolom => ({ judul, lebar, jenis });
const tanggalSel = (tanggal: string) => new Date(`${tanggal}T00:00:00Z`);

/** Teks yang diawali = + - @ (juga tab atau baris baru) bisa dibaca sebagai rumus. */
export function amankanTeks(teks: string): string {
  return /^[=+\-@\t\r\n]/.test(teks) ? `'${teks}` : teks;
}

function lembarPesanan(pesanan: PesananRingkas[]) {
  return {
    nama: "Daftar pesanan",
    kolom: [
      kolom("Tanggal kirim", 14, "tanggal"), kolom("Jam", 8), kolom("Pelanggan", 22), kolom("Pesanan", 40),
      kolom("Jumlah", 9, "angka"), kolom("Total", 14, "uang"), kolom("Dibayar", 14, "uang"), kolom("Sisa", 14, "uang"),
      kolom("Status bayar", 14), kolom("Cara", 14), kolom("Alamat", 32), kolom("Asal", 12),
    ],
    baris: pesanan.map((baris): Sel[] => [
      tanggalSel(baris.tanggalKirim),
      baris.jamKirim && formatJam(baris.jamKirim),
      baris.namaTampil,
      baris.item.map((item) => `${item.namaMenu} x ${item.jumlah}`).join(", "),
      baris.totalBox,
      baris.total,
      baris.dibayar,
      baris.sisa,
      STATUS_BAYAR[baris.statusBayar],
      baris.cara && CARA[baris.cara],
      baris.alamat,
      SUMBER[baris.sumber],
    ]),
  };
}

function lembarMasak(pesanan: PesananRingkas[]) {
  const masak = new Map<string, { tanggal: string; namaMenu: string; jumlah: number }>();
  for (const { tanggalKirim, item } of pesanan) {
    for (const { namaMenu, jumlah } of item) {
      const kunci = JSON.stringify([tanggalKirim, kunciRekapMenu(namaMenu)]);
      const ada = masak.get(kunci);
      if (ada) ada.jumlah += jumlah;
      else masak.set(kunci, { tanggal: tanggalKirim, namaMenu, jumlah });
    }
  }
  return {
    nama: "Daftar masak",
    kolom: [kolom("Tanggal kirim", 14, "tanggal"), kolom("Menu", 28), kolom("Jumlah", 9, "angka")],
    baris: [...masak.values()]
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.namaMenu.localeCompare(b.namaMenu))
      .map((baris): Sel[] => [tanggalSel(baris.tanggal), baris.namaMenu, baris.jumlah]),
  };
}

function lembarBayar(pesanan: PesananRingkas[]) {
  return {
    nama: "Pembayaran dan sisa",
    kolom: [
      kolom("Tanggal kirim", 14, "tanggal"), kolom("Pelanggan", 22), kolom("Total", 14, "uang"),
      kolom("Dibayar", 14, "uang"), kolom("Sisa", 14, "uang"), kolom("Status bayar", 14),
    ],
    baris: pesanan.map((baris): Sel[] => [
      tanggalSel(baris.tanggalKirim), baris.namaTampil, baris.total, baris.dibayar, baris.sisa,
      STATUS_BAYAR[baris.statusBayar],
    ]),
  };
}

const LEMBAR: Record<IsiEkspor, typeof lembarPesanan> = {
  pesanan: lembarPesanan,
  masak: lembarMasak,
  bayar: lembarBayar,
};

export async function susunEkspor(pesanan: PesananRingkas[], isi: IsiEkspor[]) {
  const buku = new ExcelJS.Workbook();
  for (const pilihan of isi) {
    const { nama, kolom: daftarKolom, baris } = LEMBAR[pilihan](pesanan);
    const lembar = buku.addWorksheet(nama, { views: [{ state: "frozen", ySplit: 1 }] });
    lembar.columns = daftarKolom.map(({ judul, lebar, jenis }) => ({
      header: judul,
      width: lebar,
      style: FORMAT_SEL[jenis] ? { numFmt: FORMAT_SEL[jenis] } : {},
    }));
    lembar.getRow(1).font = { bold: true };
    lembar.addRows(baris.map((satu) => satu.map((sel) => (typeof sel === "string" ? amankanTeks(sel) : sel))));
  }
  return new Uint8Array(await buku.xlsx.writeBuffer());
}

export async function eksporPesanan(accountId: string, { dari, sampai, isi }: QueryEkspor, model?: ModelDb) {
  const pesanan = await ambilPesananRingkas(accountId, {
    ...saringTanggalKirim(dari, sampai),
    status: { [Op.ne]: "batal" },
  }, model);
  return susunEkspor(pesanan, isi);
}
