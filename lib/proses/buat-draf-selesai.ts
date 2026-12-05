// Kartu "selesai" dari WhatsApp: program mencari sasaran, AI hanya mengisi nama dan tanggal (Spek 12 aturan 5).
import type { Draf, EkstraksiV1 } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { formatTanggal } from "@/lib/format";
import { ambilSasaranDraf, HARI_MUNDUR_SELESAI, tanggalMundur } from "@/lib/layanan/konteks-draf";
import {
  bedaSapaan, namaCocok, namaDalamBukti, rapikan, ringkasSasaran, saranSasaran, teksSaranSasaran, type PesananAktif,
} from "@/lib/periksa/sasaran";
import { hariDari, hariDisebut, tanggalAngkaDisebut, tanggalCocok, tanggalJakarta } from "@/lib/periksa/tanggal";

const CONTOH = "misalnya “pesanan Bu Rina sudah diantar”";
export const TEKS_SELESAI_TANPA_NAMA = `Pesanan siapa yang sudah selesai? Kirim dengan nama pelanggan, ${CONTOH}.`;
export const TEKS_SELESAI_SATU_PER_SATU = `Tandai satu per satu dengan nama pelanggan, ${CONTOH}.`;
export const TEKS_SELESAI_NAMA_BELUM_JELAS = "Pesanan itu atas nama siapa? Kirim ulang dengan nama pelanggan.";
const MAKS_DAFTAR = 5;

type Pemeriksaan = Draf["pemeriksaan"][number];
export type HasilSelesai =
  | { pesan: string }
  | { data: EkstraksiV1; pemeriksaan: Pemeriksaan[]; pertanyaan: string[]; orderId: string; sasaran: PesananAktif };

const namaPesanan = (p: PesananAktif) => [p.namaTampil, ...(p.namaLain ?? [])];

function daftarPilihan(judul: string, calon: PesananAktif[], penutup: string) {
  const tampil = calon.slice(0, MAKS_DAFTAR).map((p) => `• ${ringkasSasaran(p, true).slice(0, 135)}`);
  if (calon.length > tampil.length) tampil.push(`dan ${calon.length - tampil.length} lainnya`);
  return [judul, ...tampil, penutup].join("\n");
}

/** Tanggal pesanan yang ditunjuk. Nama hari berarti hari itu yang terakhir, sampai hari ini. */
function saringTanggal(calon: PesananAktif[], data: EkstraksiV1, isi: string, hariIni: string) {
  const { tanggal } = data.kirim;
  if (tanggal && tanggal <= hariIni) return { calon: calon.filter((p) => p.tanggalKirim === tanggal), tanggal, disebut: true };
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
  const saring = saringTanggal(aktif, data, isi, hariIni);
  const labelTanggal = saring.tanggal ? `untuk ${formatTanggal(saring.tanggal)}` : "pada tanggal itu";

  const namaAi = data.pelanggan.nama?.trim() || null;
  if (!namaAi) {
    if (!saring.disebut) return { pesan: TEKS_SELESAI_TANPA_NAMA };
    if (!saring.calon.length) return { pesan: `Tidak ada pesanan aktif ${labelTanggal}.` };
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
    return { pesan: daftarPilihan("Pesanan yang mana?", calon, "Kirim ulang dengan tanggal pesanan atau sebut “yang jam …”.") };
  }
  const selesai = saringTanggal(dalamRentang.filter((p) => p.status === "selesai"), data, isi, hariIni).calon;
  if (cocokNama(selesai).length) return { pesan: `Pesanan ${namaAi} sudah ditandai selesai.` };
  const pesan = [`Tidak ada pesanan aktif atas nama ${namaAi} sampai hari ini.`];
  // saranSasaran membatasi tanggal mulai "sekarang"; di sini batasnya awal rentang selesai.
  const saran = saranSasaran(nama, null, aktif, new Date(`${dari}T00:00:00+07:00`));
  if (saran.length) pesan.push(teksSaranSasaran(saran));
  return { pesan: pesan.join("\n") };
}

function kartu(data: EkstraksiV1, sasaran: PesananAktif): HasilSelesai {
  return {
    data: {
      ...data,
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
