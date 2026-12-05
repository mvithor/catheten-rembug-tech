// Kartu "selesai" dari WhatsApp: program mencari sasaran, AI hanya mengisi nama dan tanggal (Spek 12 aturan 5).
import type { Draf, EkstraksiV1 } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { ambilSasaranDraf, HARI_MUNDUR_SELESAI, tanggalMundur } from "@/lib/layanan/konteks-draf";
import {
  bedaSapaan, namaCocok, namaDalamBukti, rapikan, saranSasaran, type PesananAktif,
} from "@/lib/periksa/sasaran";
import { baris, bersih, judulPesan, miring, poin, susunBlok, tebal } from "@/lib/wa/format-wa";
import { tidakDiproses } from "@/lib/wa/teks-hasil";
import { ringkasSasaranWa, teksSaranSasaranWa } from "@/lib/wa/teks-sasaran";
import { hariDari, hariDisebut, tanggalAngkaDisebut, tanggalCocok, tanggalJakarta } from "@/lib/periksa/tanggal";

const CONTOH = "misalnya “pesanan Bu Rina sudah diantar”";
export const TEKS_SELESAI_TANPA_NAMA = susunBlok(
  judulPesan("PERLU JAWABAN", "Nama"), "Pesanan siapa yang sudah selesai?", miring(`Kirim dengan nama pelanggan, ${CONTOH}.`),
);
export const TEKS_SELESAI_SATU_PER_SATU = `Tandai satu per satu dengan nama pelanggan, ${CONTOH}.`;
export const TEKS_SELESAI_NAMA_BELUM_JELAS = susunBlok(
  judulPesan("PERLU JAWABAN", "Nama"), "Pesanan itu atas nama siapa?", miring("Kirim ulang dengan nama pelanggan."),
);
export const TEKS_SELESAI_MENDATANG = tidakDiproses(
  "Belum waktunya", "Pesanan dengan tanggal kirim yang belum tiba belum bisa ditandai selesai.",
  "Tandai setelah pesanan diantar atau diambil.",
);
export const TEKS_SELESAI_TIDAK_JELAS = susunBlok(
  judulPesan("PERLU JAWABAN", "Selesai"), "Maksudnya pesanan sudah diantar atau diambil?", miring("Tulis misalnya: pesanan Bu Rina sudah diantar."),
);

// Isyarat serah terima. Tanpa isyarat ini (mis. "selesai dimasak", "sudah transfer") tidak ada kartu selesai.
const ISYARAT_SERAH = /\b(?:di)?(?:antar|anter|kirim|ambil|jemput)(?:kan|nya)?\b|\b(?:terkirim|diterima)\b|\b(?:sampai|sampe|nyampe|tekan)\b/i;
// "nanti dikirim", "mau diambil", "belum diantar": belum terjadi.
const BELUM_TERJADI = /\b(?:nanti|akan|mau|arep|ajeng|belum|durung|dereng)\s+(?:\S+\s+)?(?:di)?(?:antar|anter|kirim|ambil|jemput)/i;
// Tanggal mendatang yang ditulis dengan kata, termasuk bila AI tidak mengisi tanggal.
const KATA_MENDATANG = /\b(?:besok|sesuk|sesok|mbenjing|benjing|lusa|sesuke)\b|\b(?:minggu|pekan|bulan)\s+(?:depan|ngarep|ngajeng)\b/i;

/** Pagar program: pesan harus mengabarkan serah terima dan tidak memuat pesanan atau pembayaran. */
export function kabarSerahTerima(data: EkstraksiV1, teks: string) {
  const isi = [teks, data.transkrip].filter(Boolean).join("\n");
  const adaIsian = data.item.length > 0 || data.bayar.status !== null || data.bayar.nominal !== null;
  return !adaIsian && ISYARAT_SERAH.test(isi) && !BELUM_TERJADI.test(isi);
}
const MAKS_DAFTAR = 5;

type Pemeriksaan = Draf["pemeriksaan"][number];
export type HasilSelesai =
  | { pesan: string }
  | { data: EkstraksiV1; pemeriksaan: Pemeriksaan[]; pertanyaan: string[]; orderId: string; sasaran: PesananAktif };

const namaPesanan = (p: PesananAktif) => [p.namaTampil, ...(p.namaLain ?? [])];

function daftarPilihan(judul: string, calon: PesananAktif[], penutup: string) {
  const tampil = calon.slice(0, MAKS_DAFTAR).map((p) => poin(ringkasSasaranWa(p, true)));
  if (calon.length > tampil.length) tampil.push(`dan ${calon.length - tampil.length} lainnya`);
  return susunBlok(baris(judulPesan("PERLU JAWABAN", "Pesanan yang mana"), judul), baris(...tampil), miring(penutup));
}

/** Tanggal pesanan yang ditunjuk. Nama hari berarti hari itu yang terakhir, sampai hari ini. */
function saringTanggal(calon: PesananAktif[], data: EkstraksiV1, isi: string, hariIni: string) {
  const { tanggal } = data.kirim;
  // Tanggal yang disebut tidak pernah diganti tanggal lain; yang mendatang ditolak di pemanggil.
  if (tanggal) return { calon: calon.filter((p) => p.tanggalKirim === tanggal), tanggal, disebut: true };
  const rujukan = tanggalAngkaDisebut(isi);
  if (rujukan.length) {
    return { calon: calon.filter((p) => rujukan.some((satu) => tanggalCocok(p.tanggalKirim, satu))), tanggal: null, disebut: true };
  }
  const hari = hariDisebut(isi);
  if (hari.length) {
    const terakhir = hari.map((satu) => {
      const selisih = (hariDari(hariIni) - satu + 7) % 7;
      return tanggalMundur(hariIni, selisih);
    });
    return {
      calon: calon.filter((p) => terakhir.includes(p.tanggalKirim)),
      tanggal: terakhir.length === 1 ? terakhir[0] : null,
      disebut: true,
    };
  }
  return { calon, tanggal: null, disebut: false };
}

/**
 * Murni. Sasaran: pesanan aktif dengan tanggal kirim dari 14 hari lalu sampai hari ini (yang
 * mendatang belum bisa diantar). Tepat satu: kartu. Nol: dijawab tidak ada. Banyak: daftar pilihan,
 * tidak pernah menandai banyak pesanan sekaligus.
 */
export function pilihSasaranSelesai(data: EkstraksiV1, teks: string, daftar: PesananAktif[], sekarang: Date): HasilSelesai {
  const hariIni = tanggalJakarta(sekarang);
  const dari = tanggalMundur(hariIni, HARI_MUNDUR_SELESAI);
  const dalamRentang = daftar.filter((p) => p.tanggalKirim >= dari && p.tanggalKirim <= hariIni);
  const aktif = dalamRentang.filter((p) => p.status !== "selesai");
  const isi = [teks, data.transkrip, data.kirim.frasa_tanggal].filter(Boolean).join("\n");
  const rujukanMendatang = tanggalAngkaDisebut(isi).some((satu) => {
    const [tahun] = hariIni.split("-").map(Number);
    const tanggal = `${satu.tahun ?? tahun}-${String(satu.bulan).padStart(2, "0")}-${String(satu.hari).padStart(2, "0")}`;
    return tanggal > hariIni;
  });
  if ((data.kirim.tanggal && data.kirim.tanggal > hariIni) || KATA_MENDATANG.test(isi) || rujukanMendatang) {
    return { pesan: TEKS_SELESAI_MENDATANG };
  }
  if (!kabarSerahTerima(data, teks)) return { pesan: TEKS_SELESAI_TIDAK_JELAS };
  const saring = saringTanggal(aktif, data, isi, hariIni);
  const labelTanggal = saring.tanggal ? `untuk ${formatTanggal(saring.tanggal)}` : "pada tanggal itu";

  const namaAi = data.pelanggan.nama?.trim() || null;
  if (!namaAi) {
    if (!saring.disebut) return { pesan: TEKS_SELESAI_TANPA_NAMA };
    if (!saring.calon.length) return { pesan: tidakDiproses("Pesanan tidak ditemukan", `Tidak ada pesanan aktif ${labelTanggal}.`) };
    if (saring.calon.length > 1) {
      return { pesan: daftarPilihan(`Ada ${saring.calon.length} pesanan aktif ${labelTanggal}:`, saring.calon, TEKS_SELESAI_SATU_PER_SATU) };
    }
    return kartu(data, saring.calon[0]);
  }

  // Nama harus tertulis di pesan; sapaan yang tertulis ikut dipakai agar Bu Sari tidak tertukar Pak Sari.
  const bukti = data.pelanggan.bukti ?? "";
  const buktiTertulis = Boolean(rapikan(bukti)) && rapikan(isi).includes(rapikan(bukti));
  const nama = buktiTertulis ? namaDalamBukti(namaAi, bukti, isi) : null;
  if (!nama) return { pesan: TEKS_SELESAI_NAMA_BELUM_JELAS };
  const cocokNama = (calon: PesananAktif[]) => {
    const persis = calon.filter((p) => namaPesanan(p).some((n) => rapikan(n) === rapikan(nama) && !bedaSapaan(nama, n, p.namaTampil)));
    return persis.length ? persis : calon.filter((p) => namaCocok(nama, namaPesanan(p)));
  };
  let calon = cocokNama(saring.calon);
  const [, jam, menit] = /\byang\s+(?:jam|pukul)\s+(\d{1,2})(?:[.:](\d{2}))?\b/i.exec(isi) ?? [];
  if (jam && Number(jam) <= 23 && Number(menit ?? 0) <= 59) {
    const waktu = `${jam.padStart(2, "0")}:${menit ?? "00"}`;
    calon = calon.filter((p) => p.jamKirim === waktu);
  }

  if (calon.length === 1) return kartu(data, calon[0]);
  if (calon.length > 1) {
    return { pesan: daftarPilihan(`Ada ${calon.length} pesanan atas nama ${bersih(namaAi)}:`, calon, "Kirim ulang dengan tanggal pesanan atau sebut “yang jam …”.") };
  }
  const selesai = saringTanggal(dalamRentang.filter((p) => p.status === "selesai"), data, isi, hariIni).calon;
  if (cocokNama(selesai).length) {
    return { pesan: baris(judulPesan("SUDAH SELESAI", `Pesanan ${bersih(namaAi)}`), "Pesanan ini sudah ditandai selesai.") };
  }
  // saranSasaran membatasi tanggal mulai "sekarang"; di sini batasnya awal rentang selesai.
  const saran = saranSasaran(nama, null, aktif, new Date(`${dari}T00:00:00+07:00`));
  const tidakAda = `Tidak ada pesanan aktif atas nama ${tebal(namaAi)} sampai hari ini.`;
  return {
    pesan: saran.length
      ? susunBlok(judulPesan("PERLU JAWABAN", "Nama"), baris(tidakAda, teksSaranSasaranWa(saran)), miring("Balas dengan nama yang benar."))
      : tidakDiproses("Pesanan tidak ditemukan", tidakAda),
  };
}

function kartu(data: EkstraksiV1, sasaran: PesananAktif): HasilSelesai {
  return {
    data: {
      ...data,
      // Tanpa nama di pesan ("yang minggu ..."): nama dari pesanan sasaran untuk judul kartu dan Perlu dicek.
      pelanggan: data.pelanggan.nama?.trim() ? data.pelanggan : { nama: sasaran.namaTampil, bukti: null },
      intent: "selesai",
      menjawab_draf: false,
      item: [],
      bayar: { status: null, nominal: null, bukti: null },
      ragu: [],
      pertanyaan: [],
      tanya: null,
      perubahan_usaha: null,
    },
    pemeriksaan: [{ kolom: "sasaran", lulus: true, pesan: "Pesanan ditemukan." }],
    pertanyaan: [],
    orderId: sasaran.id,
    sasaran,
  };
}

/** Dua kueri: pesanan aktif dan selesai dalam rentang, lalu pembayarannya. */
export async function siapkanDrafSelesai(
  kueri: ReturnType<typeof kueriAkun>, data: EkstraksiV1, teks: string, sekarang: Date,
): Promise<HasilSelesai> {
  const daftar = await ambilSasaranDraf(kueri, sekarang, undefined, {
    status: ["aktif", "selesai"], dari: tanggalMundur(tanggalJakarta(sekarang), HARI_MUNDUR_SELESAI),
  });
  return pilihSasaranSelesai(data, teks, daftar, sekarang);
}
