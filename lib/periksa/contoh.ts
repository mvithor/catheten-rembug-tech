// Pembantu data uji.
import type { EkstraksiV1 } from "@/lib/kontrak";
import type { MenuAktif } from "./perubahan";
import type { PesananAktif } from "./sasaran";

// Sabtu, 5 Des 2026, 10.00 WIB.
export const SEKARANG = new Date("2026-12-05T10:00:00+07:00");

export const MENU: MenuAktif[] = [
  { id: "m1", nama: "Paket A", alias: ["pkt a"], harga: 35000, satuan: "box" },
  { id: "m2", nama: "Snack Box", alias: ["snek", "kotak snack"], harga: 12000, satuan: "box" },
];

export function ekstraksi(ubahan: Partial<EkstraksiV1> = {}): EkstraksiV1 {
  return {
    versi: "1",
    transkrip: null,
    intent: "pesanan_baru",
    menjawab_draf: false,
    pelanggan: { nama: null, bukti: null },
    item: [],
    kirim: { tanggal: null, frasa_tanggal: null, jam: null, bagian_hari: null, cara: null, alamat: null, bukti: null },
    bayar: { status: null, nominal: null, bukti: null },
    ragu: [],
    pertanyaan: [],
    ...ubahan,
  };
}

export const item = (ubahan: Partial<EkstraksiV1["item"][number]> = {}): EkstraksiV1["item"][number] => ({
  menu: null,
  teks: null,
  jumlah: null,
  selisih: null,
  bukti: null,
  ...ubahan,
});

export const kirim = (ubahan: Partial<EkstraksiV1["kirim"]> = {}): EkstraksiV1["kirim"] => ({
  ...ekstraksi().kirim,
  ...ubahan,
});

export function pesanan(id: string, namaTampil: string, tanggalKirim: string, jumlah = 20): PesananAktif {
  return {
    id,
    namaTampil,
    tanggalKirim,
    jamKirim: "11:00",
    item: [{ namaMenu: "Snack Box", jumlah, hargaSatuan: 12000 }],
    total: jumlah * 12000,
  };
}
