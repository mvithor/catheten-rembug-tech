// Menggabungkan jawaban pemilik (menjawab_draf) ke data draf. Hanya kolom terisi yang menimpa.
import type { EkstraksiV1 } from "@/lib/kontrak";
import { menuMirip, namaMenuLain } from "./menu-lain";
import { cariMenu, samakan, sebutanMenu, type MenuAktif } from "./perubahan";
import { cariSasaran, namaCocok, namaDalamBukti, tanpaSapaan, type PesananAktif } from "./sasaran";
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

/** Item di luar daftar menu yang sah namanya: tidak ditimpa nama menu lain dari balasan. */
const itemMenuLain = (item: Item, menu: MenuAktif[]) => item.menu === null && !cariMenu(item.teks, menu)
  && !menuMirip(sebutanMenu(item), menu) && Boolean(namaMenuLain(item));

function gabungItem(lama: Item[], jawabanAi: Item[], menu: MenuAktif[], baru = false): Item[] {
  const hasil = lama.map((item) => ({ ...item }));
  // Tanda harga isian web hanya disetel program, tidak dari keluaran AI.
  const jawaban = jawabanAi.map((item) => {
    const salinan: Item = { ...item };
    delete salinan.harga_manual;
    return salinan;
  });
  for (const j of jawaban) {
    const cocok = cariMenu(j.menu, menu) ?? cariMenu(j.teks, menu);
    const nama = namaItem(cocok ? { ...j, menu: cocok.nama } : j);
    const tanpaJumlah = j.jumlah === null && j.selisih === null;
    let posisi = hasil.findIndex((h) => namaItem(h).some((n) => nama.includes(n)));
    if (posisi < 0) {
      // Jawaban tanpa nama menu ("25") atau nama baru untuk menu yang tadinya tidak dikenal.
      // Menu di luar daftar tidak diganti nama menu lain ("tambah Snack Box 5").
      const kurang = hasil
        .map((h, i) => ({ h, i }))
        .filter(({ h }) => (nama.length ? h.menu === null && !itemMenuLain(h, menu) : h.jumlah === null && h.selisih === null));
      // Jawaban harga tanpa nama ("30000") untuk menu di luar daftar yang belum berharga.
      const tanpaHarga = !nama.length && j.harga_satuan != null
        ? hasil.flatMap((h, i) => itemMenuLain(h, menu) && h.harga_satuan == null ? [i] : []) : [];
      if (tanpaHarga.length === 1 && tanpaJumlah) posisi = tanpaHarga[0];
      else if (kurang.length === 1) posisi = kurang[0].i;
      else if (!nama.length && hasil.length === 1) posisi = 0;
    }
    if (posisi < 0) {
      // Jawaban tanpa nama menu dan tanpa jumlah tidak menjadi item kosong.
      // Pada pesanan baru, "tambah Snack Box 5" untuk menu yang belum ada berarti 5.
      if (baru && j.jumlah === null && j.selisih !== null && j.selisih > 0) hasil.push({ ...j, jumlah: j.selisih, selisih: null });
      else if (nama.length || !tanpaJumlah) hasil.push({ ...j });
    } else {
      const awal = hasil[posisi];
      // Nama menu berganti: harga milik sebutan lama tidak diwarisi.
      const gantiMenu = nama.length > 0 && !namaItem(awal).some((n) => nama.includes(n));
      const dasar = gantiMenu ? { ...awal, harga_satuan: null, bukti_harga: null } : awal;
      if (gantiMenu) delete dasar.harga_manual;
      const akhir = timpa(dasar, nama.length ? j : { ...j, menu: null, teks: null });
      // Jawaban tanpa angka jumlah tidak mengganti kutipan jumlah.
      if (j.jumlah === null && j.selisih === null && (awal.jumlah !== null || awal.selisih !== null)) akhir.bukti = awal.bukti ?? j.bukti;
      if (j.jumlah !== null) akhir.selisih = null;
      else if (j.selisih !== null && awal.jumlah !== null) {
        akhir.jumlah = awal.jumlah + j.selisih;
        akhir.selisih = null;
      }
      // Kutipan harga lama tetap dipakai meski kutipan jumlah diganti. Harga baru dari balasan
      // menggantikan harga isian web.
      if (j.harga_satuan != null) {
        akhir.bukti_harga = j.bukti_harga ?? j.bukti;
        delete akhir.harga_manual;
      } else if (dasar.harga_satuan != null) akhir.bukti_harga = dasar.bukti_harga ?? dasar.bukti;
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
  // Berubah jadi lunas: nominal dan arti kumulatif milik DP lama tidak berlaku lagi.
  if (status === "lunas") {
    bayar.nominal = nominal;
    delete bayar.kumulatif;
  }

  const pelanggan = timpa(lama.pelanggan, jawaban.pelanggan);
  // Pilihan "sama/baru" milik nama lama; nama baru dibandingkan ulang.
  if (jawaban.pelanggan.nama && samakan(jawaban.pelanggan.nama) !== samakan(lama.pelanggan.nama ?? "")) delete pelanggan.pilihan;

  const terjawab = new Set<string>();
  if (jawaban.pelanggan.nama) terjawab.add("pelanggan.nama");
  for (const kunci of ["tanggal", "jam", "cara", "alamat"] as const) {
    if (jawaban.kirim[kunci] !== null) terjawab.add(`kirim.${kunci}`);
  }
  if (jawaban.bayar.status !== null) terjawab.add("bayar.status");
  if (jawaban.bayar.status === "lunas") terjawab.add("bayar.nominal");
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
    pelanggan,
    item: gabungItem(lama.item, jawaban.item, menu, lama.intent === "pesanan_baru"),
    kirim,
    bayar,
    ragu: [...lama.ragu.filter((r) => !terjawab.has(r.kolom)), ...jawaban.ragu],
    pertanyaan: [],
  };
}

const HARI_RELATIF = [/\b(?:hari ini|dina iki)\b/i, /\b(?:besok|sesuk|sesok)\b/i, /\b(?:lusa|sesuke)\b/i];

const jarakHari = (tanggal: string, sekarang: Date) =>
  (Date.parse(`${tanggal}T00:00:00Z`) - Date.parse(`${tanggalJakarta(sekarang)}T00:00:00Z`)) / 86_400_000;

/** Koreksi tanggal: tanggal baru tertulis, dan semua rujukan waktu hanya menunjuk tanggal lama atau baru. */
function gantiTanggal(isi: string, lama: string, baru: string, sekarang: Date) {
  const keduanya = [lama, baru];
  const angka = tanggalAngkaDisebut(isi);
  const hari = hariDisebut(isi);
  const relatif = HARI_RELATIF.flatMap((pola, jarak) => pola.test(isi) ? [jarak] : []);
  const menyebutBaru = angka.some((r) => tanggalCocok(baru, r)) || hari.includes(hariDari(baru))
    || relatif.includes(jarakHari(baru, sekarang))
    || new RegExp(`\\b(?:tanggal|tgl)\\s*0?${Number(baru.slice(8))}\\b`, "i").test(isi);
  return menyebutBaru && angka.every((r) => keduanya.some((t) => tanggalCocok(t, r)))
    && hari.every((h) => keduanya.some((t) => hariDari(t) === h))
    && relatif.every((jarak) => keduanya.some((t) => jarakHari(t, sekarang) === jarak));
}

/** Tolak penggabungan pesanan baru meskipun AI mengisi menjawab_draf. */
export function jawabanUntukDraf(lama: EkstraksiV1, jawaban: EkstraksiV1, teks: string, konteks: {
  pesananAktif: PesananAktif[]; orderId: string | null; sekarang: Date;
}) {
  const isi = [teks, jawaban.transkrip].filter(Boolean).join("\n");
  const nama = jawaban.pelanggan.nama;
  const namaLama = lama.pelanggan.nama && (namaDalamBukti(lama.pelanggan.nama, lama.pelanggan.bukti ?? "") ?? lama.pelanggan.nama);
  const namaJawaban = nama && (namaDalamBukti(nama, jawaban.pelanggan.bukti ?? "", isi) ?? nama);
  const tandaKoreksi = /\b(?:bukan|ganti|ubah|revisi|koreksi|ralat|seharusnya|harusnya|maksudnya|jadi(?:nya)?)\b/i.test(isi);
  const berisiPesanan = jawaban.item.some((i) => sebutanMenu(i) && i.jumlah !== null);
  // Nama berbeda hanya diterima sebagai koreksi nama yang terang. Draf tanpa nama boleh dijawab dengan nama.
  const namaBeda = Boolean(namaJawaban && namaLama && !namaCocok(namaJawaban, [namaLama]));
  const koreksiNama = namaBeda && !berisiPesanan && (/\bnamanya\b|\b(?:ganti|ubah|revisi|koreksi|ralat)\s+nama\b/i.test(isi)
    || new RegExp(`\\bbukan\\s+(?:(?:bu|ibu|pak|mbak|mas|kak)\\s+)?${tanpaSapaan(namaLama!)}\\b`, "i").test(isi)
    // Pembeda untuk nama yang sama dengan pelanggan lama: "Bu Rina Kaliurang" untuk draf "Bu Rina".
    || (jawaban.menjawab_draf && tanpaSapaan(namaJawaban!).startsWith(`${tanpaSapaan(namaLama!)} `)));
  if (namaBeda && !koreksiNama) return false;
  const namaDiPesan = konteks.pesananAktif.flatMap((p) => [p.namaTampil, ...(p.namaLain ?? [])])
    .map((n) => namaDalamBukti(n, isi)).filter((n): n is string => Boolean(n));
  if (jawaban.intent === "ubah" && !namaJawaban && namaDiPesan.some((n) => !namaLama || !namaCocok(n, [namaLama]))) return false;
  const tanggal = lama.kirim.tanggal ?? konteks.pesananAktif.find((p) => p.id === konteks.orderId)?.tanggalKirim;
  if (!tanggal && tanggalAngkaDisebut(isi, true).length) return false;
  const tanggalBaru = jawaban.kirim.tanggal;
  const koreksiTanggal = Boolean(tandaKoreksi && (lama.intent === "pesanan_baru" || lama.intent === "ubah")
    && tanggal && tanggalBaru && tanggalBaru !== tanggal && gantiTanggal(isi, tanggal, tanggalBaru, konteks.sekarang));
  if (tanggal && !koreksiTanggal) {
    if (jawaban.kirim.tanggal && jawaban.kirim.tanggal !== tanggal) return false;
    if (tanggalAngkaDisebut(isi).some((rujukan) => !tanggalCocok(tanggal, rujukan))) return false;
    if (hariDisebut(isi).some((hari) => hari !== hariDari(tanggal))) return false;
    const selisihHari = jarakHari(tanggal, konteks.sekarang);
    if (HARI_RELATIF.some((pola, jarak) => pola.test(isi) && jarak !== selisihHari)) return false;
  }
  if (jawaban.intent === "ubah" && (namaJawaban || namaDiPesan.length || /\b(?:ubah|revisi|koreksi)\s+pesanan\b/i.test(isi))) {
    const namaSasaran = namaJawaban ?? namaDiPesan[0];
    if (!namaSasaran) return false;
    const calon = cariSasaran({ ekstraksi: { ...jawaban, pelanggan: { ...jawaban.pelanggan, nama: namaSasaran } },
      teks, pesananAktif: konteks.pesananAktif, sekarang: konteks.sekarang });
    if (calon.some(({ id }) => id !== konteks.orderId)) return false;
  }
  const pesanLengkap = berisiPesanan && (!tandaKoreksi && Boolean(nama || jawaban.kirim.tanggal
    || (jawaban.bayar.status && (jawaban.kirim.cara || jawaban.kirim.jam)))
    || /\b(?:pesan|pesanan baru|order)\b/i.test(isi));
  if (pesanLengkap) return false;
  const koreksi = lama.intent === "pesanan_baru" && (koreksiNama || (tandaKoreksi
    && (jawaban.item.length > 0 || Boolean(jawaban.kirim.jam || jawaban.kirim.tanggal))));
  return (jawaban.intent === lama.intent && jawaban.menjawab_draf)
    || (koreksi && (jawaban.intent === "ubah" || jawaban.intent === "pesanan_baru"));
}

export function menuKoreksiAmbigu(lama: EkstraksiV1, jawaban: EkstraksiV1) {
  const tanpaMenu = jawaban.item.some((i) => !sebutanMenu(i) && (i.jumlah !== null || i.selisih !== null));
  return tanpaMenu && lama.item.length > 1 && lama.item.filter((i) => i.jumlah === null && i.selisih === null).length !== 1;
}
