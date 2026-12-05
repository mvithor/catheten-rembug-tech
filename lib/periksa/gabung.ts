// Menggabungkan jawaban pemilik (menjawab_draf) ke data draf. Hanya kolom terisi yang menimpa.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { cariMenu, samakan, sebutanMenu, type MenuAktif } from "./perubahan";
import { cariSasaran, namaCocok, namaDalamBukti, type PesananAktif } from "./sasaran";
import { hariDari, hariDisebut, tanggalAngkaDisebut, tanggalCocok, tanggalJakarta } from "./tanggal";

type Item = EkstraksiV1["item"][number];

function timpa<T extends object>(lama: T, baru: T): T {
  const hasil = { ...lama };
  for (const kunci of Object.keys(baru) as (keyof T)[]) {
    const nilai = baru[kunci];
    if (nilai !== null && nilai !== undefined && nilai !== "") hasil[kunci] = nilai;
  }
  return hasil;
}

const namaItem = (item: Item) => [sebutanMenu(item), sebutanMenu({ menu: item.teks, teks: null })]
  .filter((n): n is string => Boolean(n)).map(samakan);

function gabungItem(lama: Item[], jawaban: Item[], menu: MenuAktif[]): Item[] {
  const hasil = lama.map((item) => ({ ...item }));
  for (const j of jawaban) {
    const cocok = cariMenu(j.menu, menu) ?? cariMenu(j.teks, menu);
    const nama = namaItem(cocok ? { ...j, menu: cocok.nama } : j);
    let posisi = hasil.findIndex((h) => namaItem(h).some((n) => nama.includes(n)));
    if (posisi < 0) {
      // Jawaban tanpa nama menu ("25") atau nama baru untuk menu yang tadinya tidak dikenal.
      const kurang = hasil
        .map((h, i) => ({ h, i }))
        .filter(({ h }) => (nama.length ? h.menu === null : h.jumlah === null && h.selisih === null));
      if (kurang.length === 1) posisi = kurang[0].i;
      else if (!nama.length && hasil.length === 1) posisi = 0;
    }
    if (posisi < 0) hasil.push({ ...j });
    else {
      const awal = hasil[posisi];
      const akhir = timpa(awal, nama.length ? j : { ...j, menu: null, teks: null });
      if (j.jumlah !== null) akhir.selisih = null;
      else if (j.selisih !== null && awal.jumlah !== null) {
        akhir.jumlah = awal.jumlah + j.selisih;
        akhir.selisih = null;
      }
      // Kutipan harga lama tetap dipakai meski kutipan jumlah diganti.
      if (j.harga_satuan != null) akhir.bukti_harga = j.bukti_harga ?? j.bukti;
      else if (awal.harga_satuan != null) akhir.bukti_harga = awal.bukti_harga ?? awal.bukti;
      hasil[posisi] = akhir;
    }
  }
  return hasil;
}

/** Hasilnya perlu diperiksa ulang dengan `periksa`, memakai gabungan teks lama dan baru. */
export function gabungJawaban(lama: EkstraksiV1, jawaban: EkstraksiV1, menu: MenuAktif[] = []): EkstraksiV1 {
  const kirim = timpa(lama.kirim, jawaban.kirim);
  // Frasa tanggal lama tidak berlaku untuk tanggal baru.
  if (jawaban.kirim.tanggal !== null) kirim.frasa_tanggal = jawaban.kirim.frasa_tanggal;

  const { status, nominal, bukti } = jawaban.bayar;
  const bayar = timpa(lama.bayar, { status, nominal, bukti });
  if (nominal !== null || status !== null) delete bayar.tambahan;
  if (jawaban.bayar.status === "belum_bayar") bayar.nominal = null;

  const terjawab = new Set<string>();
  if (jawaban.pelanggan.nama) terjawab.add("pelanggan.nama");
  for (const kunci of ["tanggal", "jam", "cara", "alamat"] as const) {
    if (jawaban.kirim[kunci] !== null) terjawab.add(`kirim.${kunci}`);
  }
  if (jawaban.bayar.status !== null) terjawab.add("bayar.status");
  if (jawaban.bayar.nominal !== null) terjawab.add("bayar.nominal");
  jawaban.item.forEach((_, i) => {
    terjawab.add(`item.${i}.menu`);
    terjawab.add(`item.${i}.jumlah`);
  });

  return {
    versi: "1",
    transkrip: [lama.transkrip, jawaban.transkrip].filter(Boolean).join("\n") || null,
    intent: lama.intent,
    menjawab_draf: false,
    pelanggan: timpa(lama.pelanggan, jawaban.pelanggan),
    item: gabungItem(lama.item, jawaban.item, menu),
    kirim,
    bayar,
    ragu: [...lama.ragu.filter((r) => !terjawab.has(r.kolom)), ...jawaban.ragu],
    pertanyaan: [],
  };
}

/** Tolak penggabungan pesanan baru meskipun AI mengisi menjawab_draf. */
export function jawabanUntukDraf(lama: EkstraksiV1, jawaban: EkstraksiV1, teks: string, konteks: {
  pesananAktif: PesananAktif[]; orderId: string | null; sekarang: Date;
}) {
  const isi = [teks, jawaban.transkrip].filter(Boolean).join("\n");
  const nama = jawaban.pelanggan.nama;
  const namaLama = lama.pelanggan.nama && (namaDalamBukti(lama.pelanggan.nama, lama.pelanggan.bukti ?? "") ?? lama.pelanggan.nama);
  const namaJawaban = nama && (namaDalamBukti(nama, jawaban.pelanggan.bukti ?? "", isi) ?? nama);
  if (namaJawaban && (!namaLama || !namaCocok(namaJawaban, [namaLama]))) return false;
  const namaDiPesan = konteks.pesananAktif.flatMap((p) => [p.namaTampil, ...(p.namaLain ?? [])])
    .map((n) => namaDalamBukti(n, isi)).filter((n): n is string => Boolean(n));
  if (jawaban.intent === "ubah" && !namaJawaban && namaDiPesan.some((n) => !namaLama || !namaCocok(n, [namaLama]))) return false;
  const tanggal = lama.kirim.tanggal ?? konteks.pesananAktif.find((p) => p.id === konteks.orderId)?.tanggalKirim;
  if (!tanggal && tanggalAngkaDisebut(isi, true).length) return false;
  if (tanggal) {
    if (jawaban.kirim.tanggal && jawaban.kirim.tanggal !== tanggal) return false;
    if (tanggalAngkaDisebut(isi).some((rujukan) => !tanggalCocok(tanggal, rujukan))) return false;
    if (hariDisebut(isi).some((hari) => hari !== hariDari(tanggal))) return false;
    const acuan = new Date(`${tanggalJakarta(konteks.sekarang)}T00:00:00Z`);
    const selisihHari = (Date.parse(`${tanggal}T00:00:00Z`) - acuan.getTime()) / 86_400_000;
    if ([/\b(?:hari ini|dina iki)\b/i, /\b(?:besok|sesuk|sesok)\b/i, /\b(?:lusa|sesuke)\b/i]
      .some((pola, jarak) => pola.test(isi) && jarak !== selisihHari)) return false;
  }
  if (jawaban.intent === "ubah" && (namaJawaban || namaDiPesan.length || /\b(?:ubah|revisi|koreksi)\s+pesanan\b/i.test(isi))) {
    const namaSasaran = namaJawaban ?? namaDiPesan[0];
    if (!namaSasaran) return false;
    const calon = cariSasaran({ ekstraksi: { ...jawaban, pelanggan: { ...jawaban.pelanggan, nama: namaSasaran } },
      teks, pesananAktif: konteks.pesananAktif, sekarang: konteks.sekarang });
    if (calon.some(({ id }) => id !== konteks.orderId)) return false;
  }
  const tandaKoreksi = /\b(?:bukan|ganti|ubah|revisi|koreksi|ralat|seharusnya|harusnya|maksudnya|jadi)\b/i.test(isi);
  const berisiPesanan = jawaban.item.some((i) => sebutanMenu(i) && i.jumlah !== null);
  const pesanLengkap = berisiPesanan && (!tandaKoreksi && Boolean(nama || jawaban.kirim.tanggal
    || (jawaban.bayar.status && (jawaban.kirim.cara || jawaban.kirim.jam)))
    || /\b(?:pesan|pesanan baru|order)\b/i.test(isi));
  if (pesanLengkap) return false;
  const koreksi = lama.intent === "pesanan_baru" && tandaKoreksi
    && (jawaban.item.length > 0 || Boolean(jawaban.kirim.jam || jawaban.kirim.tanggal));
  return (jawaban.intent === lama.intent && jawaban.menjawab_draf)
    || (koreksi && (jawaban.intent === "ubah" || jawaban.intent === "pesanan_baru"));
}

export function menuKoreksiAmbigu(lama: EkstraksiV1, jawaban: EkstraksiV1) {
  const tanpaMenu = jawaban.item.some((i) => !sebutanMenu(i) && (i.jumlah !== null || i.selisih !== null));
  return tanpaMenu && lama.item.length > 1 && lama.item.filter((i) => i.jumlah === null && i.selisih === null).length !== 1;
}
