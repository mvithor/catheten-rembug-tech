import mockDraf from "../../mock/draf.json";
import mockMenu from "../../mock/menu.json";
import mockHariIni from "../../mock/hari-ini.json";
import mockPesanan from "../../mock/pesanan.json";
import mockPenjualan from "../../mock/penjualan.json";
import {
  DaftarDrafSchema, DaftarMenuSchema, DaftarPesananSchema, EkstraksiV1Schema, TanggalSchema,
  type Draf, type PesananRingkas,
} from "../../lib/kontrak";

// Kapasitas 200 box per hari. Data contoh paling banyak 85 box sehari, jadi tanda kapasitas baru muncul saat demo menambah pesanan besar.
export const profilDemo = { namaUsaha: "Dapur Bu Sari", namaPemilik: "Bu Sari", kota: "Sleman", demo: true, kapasitasBoxHarian: 200 };

type PesananDemo = Omit<PesananRingkas, "id" | "sisa" | "statusBayar" | "totalBox">;
const MS_SEHARI = 24 * 60 * 60 * 1000;
const MS_SELISIH_WIB = 7 * 60 * 60 * 1000;

export function hariIniWib(waktu: Date) {
  return tanggalIso(new Date(waktu.getTime() + MS_SELISIH_WIB));
}

function tanggalUtc(tanggal: string) {
  return new Date(`${tanggal}T00:00:00.000Z`);
}

function tanggalIso(tanggal: Date) {
  return tanggal.toISOString().slice(0, 10);
}

function geserTanggal(asal: string, tanggalDasar: Date) {
  const selisih = tanggalUtc(asal).getTime() - tanggalUtc(mockHariIni.tanggal).getTime();
  return tanggalIso(new Date(tanggalDasar.getTime() + selisih));
}

function jumlahNilai(item: PesananDemo["item"]) {
  return item.reduce((nilai, baris) => nilai + baris.jumlah * baris.hargaSatuan, 0);
}

function geserDraf(draf: Draf, tanggalDasar: Date, frasaRelatif: string): Draf {
  const { tanggal, frasa_tanggal } = draf.data.kirim;
  if (!tanggal || !frasa_tanggal) throw new Error("Draf demo wajib punya tanggal dan frasa tanggal.");

  const tujuan = geserTanggal(tanggal, tanggalDasar);
  const frasaBaru = tanggal === tujuan ? frasa_tanggal : frasaRelatif;
  const ubahFrasa = (teks: string | null) => teks?.replace(frasa_tanggal, frasaBaru) ?? null;
  return {
    ...draf,
    dibuatPada: `${tanggalIso(tanggalDasar)}${draf.dibuatPada.slice(10)}`,
    teksAsli: ubahFrasa(draf.teksAsli),
    data: EkstraksiV1Schema.parse({
      ...draf.data,
      transkrip: ubahFrasa(draf.data.transkrip),
      kirim: { ...draf.data.kirim, tanggal: tujuan, frasa_tanggal: frasaBaru, bukti: ubahFrasa(draf.data.kirim.bukti) },
    }),
  };
}

export function bangunDataDemo(dasar: string) {
  const tanggalDasar = tanggalUtc(TanggalSchema.parse(dasar));
  const menu = DaftarMenuSchema.parse(mockMenu).baris;
  const harga = new Map(menu.map(({ nama, harga }) => [nama, harga]));
  const pesanan: PesananDemo[] = DaftarPesananSchema.parse(mockPesanan).baris.map((row) => {
    const item = row.item.map((baris) => {
      const hargaSatuan = harga.get(baris.namaMenu);
      if (hargaSatuan === undefined) throw new Error("Item pesanan demo tidak ada di menu.");
      return { ...baris, hargaSatuan };
    });
    return {
      namaTampil: row.namaTampil,
      tanggalKirim: geserTanggal(row.tanggalKirim, tanggalDasar),
      jamKirim: row.jamKirim,
      cara: row.cara,
      alamat: row.alamat,
      status: row.status,
      sumber: row.sumber,
      item,
      total: jumlahNilai(item),
      dibayar: row.dibayar,
    };
  });
  const draf = DaftarDrafSchema.parse(mockDraf).draf.map((row) =>
    geserDraf(row, tanggalDasar, row.sumber === "suara" ? "tujuh hari lagi" : "enam hari lagi"));
  const pelanggan = pesanan.map(({ namaTampil, alamat }) => ({ nama: namaTampil, alamat }));
  const hargaNasi = harga.get("Nasi Ayam Bakar");
  if (!hargaNasi) throw new Error("Harga menu untuk riwayat demo belum ada.");

  const riwayat: PesananDemo[] = mockPenjualan.grafik.slice(0, 5).flatMap(({ nilai }, indeks) => {
    const awalBulan = new Date(tanggalDasar);
    awalBulan.setUTCDate(1);
    awalBulan.setUTCMonth(awalBulan.getUTCMonth() - (5 - indeks));
    const bulan = tanggalIso(awalBulan).slice(0, 7);
    const totalJadwal = pesanan.filter((row) => row.tanggalKirim.startsWith(bulan)).reduce((total, row) => total + row.total, 0);
    const jumlahPorsi = (nilai - totalJadwal) / hargaNasi;
    if (!Number.isInteger(jumlahPorsi) || jumlahPorsi < 10) throw new Error("Nilai riwayat demo tidak cocok dengan harga menu.");

    return Array.from({ length: 10 }, (_, urutan) => {
      const jumlah = Math.floor(jumlahPorsi / 10) + Number(urutan < jumlahPorsi % 10);
      const item = [{ namaMenu: "Nasi Ayam Bakar", hargaSatuan: hargaNasi, jumlah }];
      const tanggalKirim = tanggalIso(new Date(awalBulan.getTime() + (urutan * 3) * MS_SEHARI));
      const total = jumlahNilai(item);
      return {
        namaTampil: pelanggan[(urutan + indeks) % pelanggan.length].nama,
        tanggalKirim,
        jamKirim: "10:00",
        cara: "diambil",
        alamat: null,
        status: "selesai",
        sumber: "chat",
        item,
        total,
        dibayar: total,
      };
    });
  });

  return { menu, pelanggan, pesanan, draf, riwayat };
}
