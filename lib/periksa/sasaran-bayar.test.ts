import { describe, expect, it } from "vitest";
import { ekstraksi } from "./contoh";
import { cariSasaran, type PesananAktif } from "./sasaran";

const sekarang = new Date("2026-12-06T02:00:00Z");
const pesanan = (id: string, tanggalKirim: string, total: number, dibayar: number, status: "aktif" | "selesai" = "aktif"): PesananAktif => ({
  id, namaTampil: "Mbak Dewi", tanggalKirim, jamKirim: "10:00", total, dibayar, status,
  item: [{ namaMenu: "Snack Box", jumlah: 15, hargaSatuan: 12000 }],
});
const bayar = (intent: "info_bayar" | "batal" = "info_bayar") =>
  ekstraksi({ intent, pelanggan: { nama: "mbak dewi", bukti: "mbak dewi" } });

describe("sasaran kabar bayar", () => {
  it("pesanan lama yang sudah lunas tidak ikut jadi pilihan bila ada yang belum lunas", () => {
    const daftar = [pesanan("lama", "2026-11-22", 2_700_000, 2_700_000, "selesai"), pesanan("baru", "2026-12-06", 180_000, 0)];
    expect(cariSasaran({ ekstraksi: bayar(), pesananAktif: daftar, sekarang }).map((p) => p.id)).toEqual(["baru"]);
  });

  it("dua pesanan yang sama-sama belum lunas tetap ditanyakan", () => {
    const daftar = [pesanan("a", "2026-12-06", 180_000, 0), pesanan("b", "2026-12-08", 500_000, 100_000)];
    expect(cariSasaran({ ekstraksi: bayar(), pesananAktif: daftar, sekarang })).toHaveLength(2);
  });

  it("semua lunas: yang masih berjalan didahulukan dari riwayat", () => {
    const daftar = [pesanan("lama", "2026-11-22", 2_700_000, 2_700_000, "selesai"), pesanan("baru", "2026-12-06", 180_000, 180_000)];
    expect(cariSasaran({ ekstraksi: bayar(), pesananAktif: daftar, sekarang }).map((p) => p.id)).toEqual(["baru"]);
  });

  it("aturan lunas tidak berlaku untuk intent lain", () => {
    const daftar = [pesanan("a", "2026-12-06", 180_000, 180_000), pesanan("b", "2026-12-08", 500_000, 0)];
    expect(cariSasaran({ ekstraksi: bayar("batal"), pesananAktif: daftar, sekarang })).toHaveLength(2);
  });
});
