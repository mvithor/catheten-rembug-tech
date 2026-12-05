// Audit: pesanan selesai tetap dihitung di semua rekap seperti pesanan aktif. Hanya batal yang keluar.
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { DaftarPesananSchema, QueryDaftarPesananSchema, type PesananRingkas } from "@/lib/kontrak";
import mockPesanan from "@/mock/pesanan.json";
import { teksHariIni } from "@/lib/wa/teks";
import { susunEkspor } from "./ekspor";
import { susunHariIni } from "./hari-ini";
import { susunPenjualan } from "./penjualan";
import { susunDaftarPesanan, teksTagihan } from "./pesanan";

const semua = DaftarPesananSchema.parse(mockPesanan).baris.filter(({ status }) => status !== "batal");
// Semua pesanan dengan tanggal 6 Des ditandai selesai: hasil rekap harus sama persis.
const selesai = semua.map((baris): PesananRingkas => baris.tanggalKirim === "2026-12-06" ? { ...baris, status: "selesai" } : baris);
const tanpaStatus = <T>(nilai: T) => JSON.parse(JSON.stringify(nilai, (kunci, isi) => kunci === "status" ? undefined : isi)) as T;

describe("audit pesanan selesai", () => {
  it("contoh memuat pesanan selesai yang belum lunas", () => {
    expect(selesai.some(({ status, sisa }) => status === "selesai" && sisa > 0)).toBe(true);
  });

  it("daftar pesanan: belum bayar, DP, dan lunas tetap menghitung pesanan selesai", () => {
    const saring = QueryDaftarPesananSchema.parse({ per: "50" });
    expect(susunDaftarPesanan(selesai, saring).jumlahPerStatus).toEqual(susunDaftarPesanan(semua, saring).jumlahPerStatus);
  });

  it("Hari ini: jadwal, daftar masak, pembayaran, dan tagihan menyertakan pesanan selesai", () => {
    const aktif = susunHariIni("2026-12-06", semua, [], []);
    const hasil = susunHariIni("2026-12-06", selesai, [], []);
    expect(hasil.daftarMasak).toEqual(aktif.daftarMasak);
    expect(hasil.pembayaran).toEqual(aktif.pembayaran);
    expect(hasil.perluTindakan).toEqual(aktif.perluTindakan);
    expect(hasil.jadwal.map(({ id }) => id)).toEqual(aktif.jadwal.map(({ id }) => id));
    expect(hasil.jadwal.some(({ status }) => status === "selesai")).toBe(true);
  });

  it("penjualan, uang masuk, dan belum dibayar sama", () => {
    // Tagihan terbesar membawa baris pesanan; hanya kolom status yang boleh berbeda.
    expect(tanpaStatus(susunPenjualan("2026-12", selesai))).toEqual(tanpaStatus(susunPenjualan("2026-12", semua)));
  });

  it("teks tagihan dan jadwal bot tetap memuat pesanan selesai yang belum lunas", () => {
    const belumLunas = selesai.find(({ status, sisa }) => status === "selesai" && sisa > 0)!;
    expect(teksTagihan(belumLunas)).toContain("sisa pembayaran");
    const hari = (daftar: PesananRingkas[]) => daftar.filter(({ tanggalKirim }) => tanggalKirim === "2026-12-06");
    expect(teksHariIni("2026-12-06", hari(selesai))).toBe(teksHariIni("2026-12-06", hari(semua)));
  });

  it("ekspor Excel menyertakan pesanan selesai", async () => {
    const isi = ["pesanan", "masak", "bayar"] as const;
    const baris = async (pesanan: PesananRingkas[]) => {
      const buku = new ExcelJS.Workbook();
      await buku.xlsx.load((await susunEkspor(pesanan, [...isi])).buffer as ArrayBuffer);
      return buku.worksheets.map((lembar) => lembar.getSheetValues().filter(Boolean).length);
    };
    const hasil = await baris(selesai);
    expect(hasil[0]).toBe(semua.length + 1);
    expect(hasil).toEqual(await baris(semua));
  });
});
