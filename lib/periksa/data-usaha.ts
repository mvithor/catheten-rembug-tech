import type { Transaction } from "sequelize";
import {
  jenisIsianUsaha, type EkstraksiV1, type IsianDataUsaha, type PerubahanDataUsaha,
} from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { pilihNama } from "@/lib/layanan/tanya/nama";
import { bacaAngkaPesan, hargaPesanSah } from "./angka";
import { kunciCariMenu, samakan } from "./perubahan";
import { bedaSapaan, namaDalamBukti, tanpaSapaan } from "./sasaran";

type Kueri = ReturnType<typeof kueriAkun>;
type Hasil = { perubahan: PerubahanDataUsaha } | { pesan: string };

const gagal = (pesan: string): Hasil => ({ pesan });
const tanpaPerubahan = () => gagal("Nilainya masih sama. Tidak ada perubahan.");
const hargaTidakSah = () => gagal("Tulis harga baru minimal Rp1.000, misalnya Rp37.000 atau 37rb.");
const isyaratNonaktif = /\b(?:tidak dijual(?: lagi)?|tidak bisa dipesan|(?:nggak|gak|tak|ora) dijual|berhenti (?:jual|menjual)|stop jual|(?:di)?nonaktif(?:kan)?)\b/i;
const sapaanDalamPesan = /\b(?:bu|ibu|pak|bapak|mas|mbak|mba|kak|bunda|om|tante)\s+\p{L}+/iu;
const angkaBersatuanJumlah = /\d(?:\s*(?:rb|ribu|ewu|jt|juta|k|rupiah))?\s*(?:box|boks|kotak|porsi|dus|pcs|bungkus|pax)\b/i;

// Boleh menghilangkan sapaan bila nama utuhnya sama. Jangan cocokkan potongan nama.
function namaPelangganSama(nama: string, sebutan: string, utama: string) {
  const inti = tanpaSapaan(nama);
  return Boolean(inti && inti === tanpaSapaan(sebutan)
    && !bedaSapaan(nama, sebutan, utama) && !bedaSapaan(nama, utama));
}

function cariKutipan(teks: string, kutipan: string) {
  const rapi = samakan(kutipan);
  if (!rapi) return null;
  const harfiah = rapi.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\p{L}\\p{N}])${harfiah}(?![\\p{L}\\p{N}])`, "u").exec(samakan(teks));
}

/** Jika Gemini mengisi pelanggan dan item pesanan, periksa isian itu lewat jalur pesanan biasa. */
export function pulihkanIntentPesanan(data: EkstraksiV1, teks: string): EkstraksiV1 {
  if (data.intent !== "ubah_menu") return data;
  const sumber = [teks, data.transkrip].filter(Boolean).join("\n");
  const nama = data.pelanggan.nama;
  const jumlah = bacaAngkaPesan(sumber).filter(({ jenis }) => jenis === "jumlah").map(({ nilai }) => nilai);
  if (!nama || !cariKutipan(sumber, nama) || !data.item.some((satu) => (satu.menu || satu.teks) && satu.jumlah !== null
    && jumlah.includes(satu.jumlah) && satu.bukti && cariKutipan(sumber, satu.bukti))) return data;
  return { ...data, intent: "pesanan_baru", perubahan_usaha: null };
}

function hargaSah(teks: string, bukti: string, harga: number | null) {
  const rapi = samakan(teks);
  const kutipan = cariKutipan(rapi, bukti);
  if (!kutipan) return false;
  const sebelum = rapi.slice(0, kutipan.index);
  const sesudah = rapi.slice(kutipan.index + kutipan[0].length);
  if (/(?:[-−]\s*|\d[.,])$/.test(sebelum) || /^[.,]\d/.test(sesudah)) return false;
  if (/[-−]\s*(?:rp\.?\s*)?\d/i.test(bukti)) return false;
  // Periksa angka di dalam bukti atau satuan yang langsung menempel sesudahnya.
  const satuan = angkaBersatuanJumlah.exec(kutipan[0] + sesudah);
  if (satuan && satuan.index < kutipan[0].length) return false;
  return hargaPesanSah({ harga_satuan: harga, bukti_harga: bukti });
}

type Opsi = { transaction?: Transaction };

async function periksaPelanggan(
  kueri: Kueri, nama: string, aksi: "alamat" | "telepon" | "nama_lain", baru: string, opsi: Opsi,
): Promise<Hasil> {
  const semua = (await kueri.pelanggan.findAll({ ...opsi, attributes: ["id", "nama", "namaLain"] }))
    .map((baris) => baris.get({ plain: true }));
  const semuaNama = (p: (typeof semua)[number]) => [p.nama, ...p.namaLain];
  const cocok = (p: (typeof semua)[number]) => semuaNama(p).some((sebutan) => namaPelangganSama(nama, sebutan, p.nama));
  const pilihan = semua.filter(cocok);
  if (!pilihan.length) {
    const senama = semua.filter((p) => semuaNama(p).some((sebutan) => tanpaSapaan(nama) === tanpaSapaan(sebutan)));
    const mirip = senama.length ? senama : pilihNama(nama, semua, semuaNama).mirip;
    const pesan = `Tidak ada pelanggan bernama ${nama}.`;
    return gagal(mirip.length === 1 ? `${pesan} Maksudnya ${mirip[0].nama}?` : pesan);
  }
  if (pilihan.length !== 1) return gagal(`Lebih dari satu pelanggan bernama ${nama}. Buka Pelanggan untuk memilih orangnya.`);

  const baris = await kueri.pelanggan.findOne({
    ...opsi, where: { id: pilihan[0].id }, lock: opsi.transaction?.LOCK.UPDATE,
  });
  const pelanggan = baris?.get({ plain: true });
  if (!pelanggan || !cocok(pelanggan)) return gagal(`Tidak ada pelanggan bernama ${nama}.`);
  const { id, nama: namaPelanggan } = pelanggan;
  if (aksi === "nama_lain") {
    const lama = pelanggan.namaLain;
    if ([namaPelanggan, ...lama].some((sebutan) => samakan(sebutan) === samakan(baru))) return tanpaPerubahan();
    if (semua.some((p) => p.id !== id && semuaNama(p).some((sebutan) => namaPelangganSama(baru, sebutan, p.nama)))) {
      return gagal("Nama lain itu sudah dipakai pelanggan lain. Kirim nama lain yang berbeda.");
    }
    return { perubahan: { aksi: "nama_lain", id, nama: namaPelanggan, lama, baru: [...lama, baru] } };
  }
  const lama = pelanggan[aksi];
  if (baru === lama) return tanpaPerubahan();
  return { perubahan: { aksi, id, nama: namaPelanggan, lama, baru } };
}

const satuanDisebut = { box: /\b(?:box|boks|kotak)\b/i, porsi: /\bporsi\b/i, dus: /\bdus\b/i };

async function periksaMenu(kueri: Kueri, nama: string, teks: string, isian: IsianDataUsaha, opsi: Opsi): Promise<Hasil> {
  const aksi = isian.aksi;
  if (aksi !== "harga" && aksi !== "tambah" && aksi !== "nonaktif") return gagal("Kirim ulang perubahan menu yang dimaksud.");
  if (aksi === "harga" && (isian.nilai === null || !hargaSah(teks, isian.bukti ?? "", isian.nilai))) return hargaTidakSah();
  if (aksi === "nonaktif" && (!cariKutipan(teks, isian.bukti ?? "") || !isyaratNonaktif.test(isian.bukti ?? ""))) {
    return gagal("Kirim nama menu beserta perintah untuk menonaktifkannya.");
  }

  // Termasuk menu nonaktif: jangan menebak saat nama atau alias dipakai beberapa menu.
  const kunci = kunciCariMenu(nama);
  if (!kunci) return gagal("Tulis nama menu yang dimaksud.");
  const cocok = (m: { nama: string; alias: string[] }) =>
    [m.nama, ...m.alias].some((sebutan) => kunciCariMenu(sebutan) === kunci);
  const pilihan = (await kueri.menu.findAll({ ...opsi, attributes: ["id", "nama", "alias"] }))
    .map((baris) => baris.get({ plain: true })).filter(cocok);
  if (aksi === "tambah") {
    if (isian.harga === null || !hargaSah(teks, isian.bukti ?? "", isian.harga)) return hargaTidakSah();
    const tanpaNama = kunciCariMenu(teks).replace(kunci, "");
    if (!isian.satuan || !satuanDisebut[isian.satuan].test(tanpaNama)) {
      return gagal("Tulis satuan menu, misalnya per box, per porsi, atau per dus.");
    }
    if (pilihan.length) return gagal(`Nama ${nama} sudah dipakai sebagai nama atau alias menu. Pilih nama lain.`);
    return { perubahan: { aksi, nama, lama: null, baru: { harga: isian.harga, satuan: isian.satuan } } };
  }
  if (!pilihan.length) return gagal(`Tidak ada menu bernama ${nama}.`);
  if (pilihan.length !== 1) return gagal(`Lebih dari satu menu cocok dengan ${nama}. Buka Menu dan harga untuk memilih menunya.`);
  const baris = await kueri.menu.findOne({
    ...opsi, where: { id: pilihan[0].id }, lock: opsi.transaction?.LOCK.UPDATE,
  });
  const menu = baris?.get({ plain: true });
  if (!menu || !cocok(menu)) return gagal(`Tidak ada menu bernama ${nama}.`);
  const { id, nama: namaMenu, harga, satuan, aktif } = menu;
  if (aksi === "nonaktif") {
    if (!aktif) return tanpaPerubahan();
    return { perubahan: { aksi, id, nama: namaMenu, lama: aktif, baru: false } };
  }
  const baru = isian.nilai;
  if (baru === null) return hargaTidakSah();
  if (baru === harga) return tanpaPerubahan();
  return { perubahan: { aksi, id, nama: namaMenu, lama: harga, baru, satuan } };
}

export async function periksaDataUsaha(
  kueri: Kueri, data: EkstraksiV1, teks: string, opsi: Opsi = {},
): Promise<Hasil> {
  const isian = data.perubahan_usaha;
  if (!isian || jenisIsianUsaha(isian) !== data.intent) return gagal("Kirim ulang perubahan data usaha yang dimaksud.");
  if (data.intent === "ubah_menu" && bacaAngkaPesan(teks).some(({ jenis }) => jenis === "jumlah")) {
    const nama = data.pelanggan.nama;
    const adaPelanggan = sapaanDalamPesan.test(teks) || /\b(?:pesan|pesen|order)\b/i.test(teks)
      || Boolean(nama && cariKutipan(teks, nama))
      || (await kueri.pelanggan.findAll({ ...opsi, attributes: ["nama", "namaLain"] }))
        .some((baris) => {
          const { nama, namaLain } = baris.get({ plain: true });
          return [nama, ...namaLain].some((sebutan) => cariKutipan(teks, sebutan));
        });
    if (adaPelanggan) return gagal("Pesan ini memuat jumlah pesanan pelanggan. Kirim ulang sebagai pesanan agar bisa dicek.");
  }
  const nama = isian.nama?.trim();
  const pelanggan = data.intent === "ubah_pelanggan";
  const kutipanNama = nama && (pelanggan ? cariKutipan(teks, nama)
    : cariKutipan(kunciCariMenu(teks), kunciCariMenu(nama)));
  if (!nama || nama.length > 255 || !kutipanNama) {
    return gagal(pelanggan ? "Tulis nama pelanggan yang dimaksud." : "Tulis nama menu yang dimaksud.");
  }
  if (isian.aksi === "alamat" || isian.aksi === "telepon" || isian.aksi === "nama_lain") {
    const nilai = isian.nilai?.trim();
    const bukti = isian.bukti?.trim();
    const batas = isian.aksi === "alamat" ? 450 : 255;
    const teleponSah = (nomor: string) => /^\+?\d[\d ().-]*$/.test(nomor) && /^\+?\d{8,15}$/.test(nomor.replace(/[ ().-]/g, ""));
    const cocok = nilai && bukti && (isian.aksi === "telepon"
      ? teleponSah(nilai) && teleponSah(bukti) && nilai.replace(/[ ().-]/g, "") === bukti.replace(/[ ().-]/g, "")
      : samakan(nilai) === samakan(bukti));
    if (!nilai || nilai.length > batas || !bukti || !cocok || !cariKutipan(teks, bukti)) {
      const kolom = { alamat: "alamat baru", telepon: "nomor telepon lengkap", nama_lain: "nama lain" }[isian.aksi];
      return gagal(`Tulis ${kolom} yang akan disimpan.`);
    }
    const namaAsli = namaDalamBukti(nama, nama, teks);
    if (!namaAsli) return gagal("Tulis satu nama pelanggan beserta sapaannya.");
    return periksaPelanggan(kueri, namaAsli, isian.aksi, nilai, opsi);
  }
  return periksaMenu(kueri, nama, teks, isian, opsi);
}
