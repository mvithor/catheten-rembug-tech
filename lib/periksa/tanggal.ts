// Tanggal kalender "YYYY-MM-DD" dan nama hari. Semua "hari ini" dihitung di Asia/Jakarta.
import { formatTanggal } from "@/lib/format";
import { bacaAngka } from "./angka";

const formatJakarta = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function tanggalJakarta(sekarang: Date): string {
  return formatJakarta.format(sekarang);
}

/** 0 = Minggu sampai 6 = Sabtu. */
export function hariDari(tanggal: string): number {
  return new Date(`${tanggal}T00:00:00Z`).getUTCDay();
}

const BULAN = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus", "september", "oktober", "november", "desember"];
const BULAN_ANGKA = new Map(BULAN.flatMap((bulan, i) => [[bulan, i + 1], [bulan.slice(0, 3), i + 1]] as const));
const NAMA_BULAN = [...BULAN_ANGKA.keys(), "agust", "sept"].join("|");
const TANGGAL_ANGKA = new RegExp(
  `(?<![\\w/])(?:(\\d{4})-(\\d{2})-(\\d{2})|(\\d{1,2})[ \\t]+(${NAMA_BULAN})(?:[ \\t]+(\\d{4}))?|(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?)(?![\\w/])`, "gi",
);
type TanggalDisebut = { hari: number; bulan: number; tahun: number | null };

function bacaTanggalAngka(cocok: RegExpMatchArray): TanggalDisebut {
  const [, tahunIso, bulanIso, hariIso, hari, bulan, tahun, hariGaris, bulanGaris, tahunGaris] = cocok;
  const tahunPenuh = tahunIso ?? tahun ?? tahunGaris;
  return {
    hari: Number(hariIso ?? hari ?? hariGaris),
    bulan: bulan ? BULAN_ANGKA.get(bulan.toLowerCase().slice(0, 3))! : Number(bulanIso ?? bulanGaris),
    tahun: tahunPenuh ? Number(tahunPenuh) : null,
  };
}

export function tanggalAngkaDisebut(teks: string, khususSasaran = false): TanggalDisebut[] {
  return [...teks.matchAll(TANGGAL_ANGKA)].flatMap((cocok) => {
    if (khususSasaran && !/\b(?:yang|sing)\s+(?:(?:tanggal|tgl)\s+)?$/i.test(teks.slice(0, cocok.index))) return [];
    return [bacaTanggalAngka(cocok)];
  });
}

export function tanggalCocok(tanggal: string, rujukan: TanggalDisebut) {
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  return bulan === rujukan.bulan && hari === rujukan.hari && (rujukan.tahun === null || tahun === rujukan.tahun);
}

const NAMA_HARI: Record<string, number> = {
  minggu: 0, ahad: 0, ngahad: 0, mgg: 0, mgu: 0,
  senin: 1, senen: 1, senik: 1, sen: 1,
  selasa: 2, seloso: 2, slasa: 2, sel: 2,
  rabu: 3, rebo: 3, rab: 3,
  kamis: 4, kemis: 4, kam: 4,
  jumat: 5, jemuah: 5, jum: 5,
  sabtu: 6, setu: 6, saptu: 6, sab: 6,
};
const KATA_DEPAN = "depan|ngarep|ngajeng|berikutnya|mendatang|selanjutnya|ke\\s+depan";
const KATA_PEKAN = `${KATA_DEPAN}|ini|iki|lalu|wingi|lagi|kemarin`;
const PEKAN = new RegExp(`\\b(?:minggu|pekan)\\s+(${KATA_PEKAN})\\b`, "gi");
const HARI = new RegExp(`\\b(${Object.keys(NAMA_HARI).join("|")})(?:\\s+(${KATA_DEPAN}|ini))?\\b`, "gi");
const PEKAN_BERJUMLAH = /(?<!\b(?:jam|pukul|pkl|tanggal|tgl)\s*)\b\d+\s*minggu\b|\b(?:se|satu|dua|tiga|empat|lima|beberapa|sekian)\s*minggu\b/gi;
const tutup = (teks: string) => " ".repeat(teks.length);

/**
 * Hari yang disebut di teks. "minggu" berarti pekan, bukan hari, bila diawali bilangan
 * ("2 minggu", "se minggu") atau diikuti penanda waktu ("minggu depan", "minggu lagi").
 */
export function hariDisebut(teks: string): number[] {
  return [...new Set(bacaHari(teks.toLowerCase().replace(/['’]/g, "")).map(({ hari }) => hari))];
}

function bacaHari(teks: string) {
  return [...teks.replace(PEKAN_BERJUMLAH, tutup).replace(PEKAN, tutup).matchAll(HARI)].map((cocok) => ({
    teks: cocok[0], awal: cocok.index, hari: NAMA_HARI[cocok[1]], penanda: cocok[2],
  }));
}

const RELATIF: [RegExp, number][] = [
  [/\b(?:kemarin|wingi)\b/g, -1],
  [/\b(?:hari ini|dina iki|nanti (?:pagi|siang|sore|malam))\b/g, 0],
  [/\b(?:besok|sesuk|sesok|mbenjing|benjing)(?!\s+lusa)\b/g, 1],
  [/\b(?:besok\s+lusa|lusa|sesuke)\b/g, 2],
];
const TANGGAL_BERTANDA = /\b(?:tanggal|tgl)(?:nya)?\.?\s*[:=]?\s*(\d{1,2}(?!\d|[./:-]\d)|[a-z]+(?:[ \t]+(?:puluh|dasa|belas|welas|likur|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan))*)\b/g;
const TANGGAL_BARU = /\b(?:(?:dimajukan|dimundurkan|diundur|digeser|dipindah(?:kan)?|maju|mundur|undur|geser|pindah)(?:\s+(?:jadwal|kirim|pengiriman|ambil|dari|jadi|dadi|ke|menjadi))*|(?:ganti|ubah|revisi|ralat|koreksi)\s+(?:kirim(?:nya)?|tanggal(?:nya)?|tgl(?:nya)?|jadwal|ke|jadi|menjadi|dadi)(?:\s+(?:jadi|dadi|ke|menjadi))?|(?:tanggal|tgl)\s+baru)\s*[:=]?\s*/i;
const KOREKSI_TANGGAL = /\bbukan\s+([^!?.\n]+?)\b(?:tapi|tetapi|ganti|maksudnya|jadi)\b\s*/i;

function diawaliPetunjukTanggal(teks: string) {
  const isi = teks.trimStart().toLowerCase().replace(/^(?:hari|dina|dinten)\s+(?!(?:ini|iki)\b)/, "");
  return /^(?:tanggal|tgl)\b/.test(isi)
    || bacaHari(isi).some(({ awal }) => awal === 0)
    || bacaHariAngka(isi).some(({ awal }) => awal === 0)
    || [...isi.matchAll(PEKAN)].some(({ index }) => index === 0)
    || RELATIF.some(([pola]) => [...isi.matchAll(pola)].some(({ index }) => index === 0));
}

/** Memisahkan jadwal tujuan dari rujukan pesanan lama, mis. "dari Jumat ke Sabtu". */
export function pisahTanggalPerubahan(teks: string): { lama: string; baru: string } | null {
  const koreksi = KOREKSI_TANGGAL.exec(teks);
  const tanda = koreksi && diawaliPetunjukTanggal(koreksi[1]) ? koreksi : TANGGAL_BARU.exec(teks);
  if (!tanda) return null;
  const akhir = tanda.index + tanda[0].length;
  const dariKe = /\bdari\s+[^;.!?\n]+?\s+(?:ke|jadi|menjadi|dadi)\s+/i.exec(teks.slice(tanda.index));
  const batas = dariKe ? tanda.index + dariKe.index + dariKe[0].length : akhir;
  const lama = teks.slice(0, batas);
  // Pertahankan penanda "tanggal" agar angka tanpa bulan tetap terbaca sebagai tanggal.
  const perluTanda = /\b(?:tanggal|tgl)(?:nya)?\b/i.test(tanda[0]) && !dariKe ? "tanggal " : "";
  const baru = perluTanda + teks.slice(batas);
  return diawaliPetunjukTanggal(baru) ? { lama, baru } : null;
}

const MS_HARI = 86_400_000;
const hariMs = (tanggal: string) => Date.parse(`${tanggal}T00:00:00Z`);
const jarak = (asal: string, tujuan: string) => (hariMs(tujuan) - hariMs(asal)) / MS_HARI;
const geser = (tanggal: string, hari: number) => new Date(hariMs(tanggal) + hari * MS_HARI).toISOString().slice(0, 10);
const susun = (tahun: number, bulan: number, hari: number) =>
  `${String(tahun).padStart(4, "0")}-${String(bulan).padStart(2, "0")}-${String(hari).padStart(2, "0")}`;
const sah = (tanggal: string) => Number.isFinite(hariMs(tanggal)) && geser(tanggal, 0) === tanggal;

function hariPekan(tanggal: string, hari: number, ketat = false) {
  const selisih = (hari - hariDari(tanggal) + 7) % 7;
  return geser(tanggal, ketat && selisih === 0 ? 7 : selisih);
}

function hariTerdekat(tanggal: string, hari: number, hariIni: string) {
  if (hariDari(tanggal) === hari) return tanggal;
  const sesudah = hariPekan(tanggal, hari);
  const sebelum = geser(sesudah, -7);
  if (tanggal >= hariIni && sebelum < hariIni) return hariPekan(hariIni, hari);
  return jarak(tanggal, sesudah) <= 3 ? sesudah : sebelum;
}

type Petunjuk = { teks: string; awal: number; tanggal: string; jenis: "angka" | "hari" | "relatif" };
type Pekan = { awal: string; akhir: string; teks: string };
type HariAngka = { hari: number; bulan: number | null; tahun: number | null };
function petunjukTerdekat(awal: number, daftar: Petunjuk[]) {
  return daftar.reduce<Petunjuk | undefined>((dekat, satu) =>
    !dekat || Math.abs(satu.awal - awal) < Math.abs(dekat.awal - awal) ? satu : dekat, undefined);
}

function bacaHariAngka(teks: string) {
  const lengkap = [...teks.matchAll(TANGGAL_ANGKA)].map((cocok) => ({
    teks: cocok[0], awal: cocok.index, angka: bacaTanggalAngka(cocok),
  }));
  const terbaca = [...teks.matchAll(TANGGAL_BERTANDA)].flatMap((cocok) => {
    const awal = cocok.index + cocok[0].lastIndexOf(cocok[1]);
    if (lengkap.some((p) => p.awal === awal)) return [];
    const [angka, ...lain] = bacaAngka(cocok[1]);
    if (!angka || lain.length) return [];
    const [, namaBulan = "", tahun] = new RegExp(`^[ \\t]+(${NAMA_BULAN})(?:[ \\t]+(\\d{4}))?\\b`, "i")
      .exec(teks.slice(cocok.index + cocok[0].length)) ?? [];
    return [{ teks: [cocok[0], namaBulan, tahun].filter(Boolean).join(" "), awal,
      angka: { hari: angka.nilai, bulan: BULAN_ANGKA.get(namaBulan.slice(0, 3)) ?? null, tahun: Number(tahun) || null } }];
  });
  return [...lengkap, ...terbaca];
}

function dariAngka(angka: HariAngka, hariIni: string, jangkar: string | undefined) {
  const [tahunIni, bulanIni] = hariIni.split("-").map(Number);
  const { hari, bulan, tahun } = angka;
  if (bulan !== null) {
    const tahunDekat = tahunIni + (bulanIni === 12 && bulan === 1 ? 1 : bulanIni === 1 && bulan === 12 ? -1 : 0);
    return susun(tahun ?? tahunDekat, bulan, hari);
  }
  if (!jangkar) return susun(tahunIni, bulanIni, hari);
  // Jika "besok tanggal 1" melintasi bulan, pakai tanggal 1 terdekat dari "besok".
  const [th, bl] = jangkar.split("-").map(Number);
  const bulanJangkar = susun(th, bl, 1);
  const awalBulan = [bulanJangkar, geser(bulanJangkar, -1), geser(bulanJangkar, 31)];
  const pilihan = awalBulan.map((awal) => `${awal.slice(0, 8)}${String(hari).padStart(2, "0")}`).filter(sah);
  return pilihan.sort((a, b) => Math.abs(jarak(jangkar, a)) - Math.abs(jarak(jangkar, b)))[0] ?? susun(th, bl, hari);
}

function petunjukTanggal(isi: string, hariIni: string) {
  const teks = isi.toLowerCase();
  const senin = geser(hariIni, -((hariDari(hariIni) + 6) % 7));
  const pekan: Pekan[] = [...teks.replace(PEKAN_BERJUMLAH, tutup).matchAll(PEKAN)].flatMap(([frasa, penanda]) => {
    if (penanda === "lagi") return [];
    const awal = geser(senin, /^(?:ini|iki)$/.test(penanda) ? 0 : /^(?:lalu|wingi|kemarin)$/.test(penanda) ? -7 : 7);
    return [{ awal, akhir: geser(awal, 6), teks: frasa }];
  });
  const relatif: Petunjuk[] = RELATIF.flatMap(([pola, hari]) => [...teks.replace(PEKAN, tutup).matchAll(pola)]
    .map((m) => ({ teks: m[0], awal: m.index, tanggal: geser(hariIni, hari), jenis: "relatif" })));
  const namaHari = bacaHari(teks);
  const hariAngka = bacaHariAngka(teks);
  // "Besok 7" atau "Senin (7)" menyebut hari kalender. Satuan pesanan, jam, dan uang tetap diabaikan.
  for (const p of [...relatif, ...namaHari]) {
    const akhir = p.awal + p.teks.length;
    const tambahan = /^[ \t]+\(?([0-9]{1,2})(?![\d.:/]|\s*(?:box|boks|kotak|porsi|pcs|dus|pax|rb|ribu|k|km)\b)\b/.exec(teks.slice(akhir));
    if (!tambahan) continue;
    const awal = akhir + tambahan[0].lastIndexOf(tambahan[1]);
    if (hariAngka.some((n) => n.awal === awal)) continue;
    hariAngka.push({ teks: tambahan[1], awal, angka: { hari: Number(tambahan[1]), bulan: null, tahun: null } });
  }
  const angka: Petunjuk[] = hariAngka.map((p) => {
    const jangkar = petunjukTerdekat(p.awal, relatif)?.tanggal ?? pekan[0]?.awal;
    return { ...p, jenis: "angka", tanggal: dariAngka(p.angka, hariIni, jangkar) };
  });
  const tanggalPasti = [...angka.filter((p) => sah(p.tanggal)), ...relatif];
  const hari: Petunjuk[] = namaHari.map((p) => {
    const cocokPekan = pekan.length === 1 ? hariPekan(pekan[0].awal, p.hari) : null;
    const tanggalJangkarHari = petunjukTerdekat(p.awal, tanggalPasti)?.tanggal;
    const tanggal = p.penanda === "ini" ? hariPekan(senin, p.hari)
      : p.penanda ? hariPekan(hariIni, p.hari, true)
      : cocokPekan ?? (tanggalJangkarHari ? hariTerdekat(tanggalJangkarHari, p.hari, hariIni) : hariPekan(hariIni, p.hari));
    return { ...p, tanggal, jenis: "hari" };
  });
  return { pekan, semua: [...relatif, ...angka, ...hari].sort((a, b) => a.awal - b.awal) };
}

const tanpaHari = (tanggal: string) => formatTanggal(tanggal).split(", ")[1];
const namaHari = (tanggal: string) => formatTanggal(tanggal).split(", ")[0];
const hurufBesar = (teks: string) => teks[0].toUpperCase() + teks.slice(1);
const termasuk = (tanggal: string, pekan: Pekan) => tanggal >= pekan.awal && tanggal <= pekan.akhir;
const formatPilihan = (pilihan: string[]) => {
  const lintasTahun = new Set(pilihan.map((tanggal) => tanggal.slice(0, 4))).size > 1;
  return pilihan.map((tanggal) => lintasTahun ? `${formatTanggal(tanggal)} ${tanggal.slice(0, 4)}` : formatTanggal(tanggal));
};

type HasilTanggal = {
  tanggal: string | null;
  masalah?: { pesan: string; tanya: string };
};

/** Angka, nama hari dan waktu relatif dibandingkan sebagai petunjuk terpisah. */
export function periksaPetunjukTanggal(teks: string, sekarang: Date): HasilTanggal {
  const hariIni = tanggalJakarta(sekarang);
  const { pekan, semua } = petunjukTanggal(teks, hariIni);
  const tidakSah = semua.find((p) => !sah(p.tanggal));
  if (tidakSah) return { tanggal: null, masalah: {
    pesan: `Tanggal “${tidakSah.teks}” tidak ada di kalender.`, tanya: "Tanggal kirim yang benar kapan?",
  } };
  const pilihan = [...new Set(semua.map((p) => p.tanggal))];
  const bentrokPekan = pekan.find((p) => pilihan.some((tanggal) => !termasuk(tanggal, p)));
  if (pilihan.length > 1) {
    const unik = pilihan.map((tanggal) => semua.find((p) => p.tanggal === tanggal)!);
    const [pertama, kedua] = unik;
    const pesan = unik.length === 2 && kedua.jenis === "angka" && pertama.jenis !== "angka"
      ? `${hurufBesar(pertama.teks)} itu ${tanpaHari(pertama.tanggal)}, sedangkan ${tanpaHari(kedua.tanggal)} hari ${namaHari(kedua.tanggal)}.`
      : `Tanggal yang disebut berbeda (${formatPilihan(pilihan.slice(0, 3)).join(" atau ")}).`;
    const opsi = pilihan.filter((tanggal) => tanggal >= hariIni);
    const tanya = opsi.length >= 2 && opsi.length <= 3
      ? `Tanggal kirim yang benar ${formatPilihan(opsi).join(" atau ")}?`
      : opsi.length === 1 ? `Tanggal kirim yang benar ${formatTanggal(opsi[0])}?` : "Tanggal kirim yang benar kapan?";
    return { tanggal: null, masalah: { pesan, tanya } };
  }
  if (bentrokPekan) return { tanggal: null, masalah: {
    pesan: `${formatTanggal(pilihan[0])} di luar ${bentrokPekan.teks} (${tanpaHari(bentrokPekan.awal)} sampai ${tanpaHari(bentrokPekan.akhir)}).`,
    tanya: `Tanggal kirim ${formatTanggal(pilihan[0])} atau tanggal lain di ${bentrokPekan.teks}?`,
  } };
  if (!pilihan.length && pekan.length) return { tanggal: null, masalah: {
    pesan: `Hari kirim ${pekan[0].teks} belum disebut.`, tanya: `Tanggal kirim ${pekan[0].teks} berapa?`,
  } };
  return { tanggal: pilihan[0] ?? null };
}

export function tanggalLewat(tanggal: string, sekarang: Date) {
  const bagian = `Tanggal ${tanpaHari(tanggal)} sudah lewat.`;
  const hariIni = tanggalJakarta(sekarang);
  const [tahun, bulan, hari] = tanggal.split("-").map(Number);
  const bulanDepan = bulan === 12 ? susun(tahun + 1, 1, hari) : susun(tahun, bulan + 1, hari);
  const calon = jarak(tanggal, hariIni) <= 7 ? geser(tanggal, 7) : sah(bulanDepan) && bulanDepan >= hariIni ? bulanDepan : null;
  return {
    pesan: bagian,
    tanya: calon ? `${bagian} Maksudnya ${formatTanggal(calon)}?` : `${bagian} Tanggal kirim yang benar kapan?`,
  };
}

/** Gunakan alasan dan pertanyaan program yang tersimpan, termasuk kegagalan dari draf lama. */
export function masalahTanggalKirim(pemeriksaan: { kolom: string; lulus: boolean; pesan: string }[]) {
  const hasil = pemeriksaan.find(({ kolom, lulus }) => kolom === "kirim.tanggal" && !lulus);
  if (!hasil) return undefined;
  const [pesan, tanya] = hasil.pesan.split("\n");
  if (tanya && /^(?:Tanggal kirim |Dikirim tanggal |Diambil tanggal ).+\?$/.test(tanya)) return { pesan, tanya };
  if (/^Tanggal .+ sudah lewat\. .+\?$/.test(pesan)) return { pesan, tanya: pesan };
  if (pesan === "Tanggal sudah lewat." || pesan === "Nama hari tidak cocok dengan tanggal.") {
    return { pesan, tanya: "Tanggal kirim yang benar kapan?" };
  }
  return undefined;
}

export const tanyaTanggalKirim = (pemeriksaan: Parameters<typeof masalahTanggalKirim>[0]) =>
  masalahTanggalKirim(pemeriksaan)?.tanya;

/** Jawaban pendek untuk pertanyaan tanggal yang masih terbuka. Utamakan pilihan yang sudah ditampilkan. */
export function jawabTanggalKirim(teks: string, tanya: string, sekarang: Date, dibuatPada: Date) {
  const isi = teks.trim().toLowerCase().replace(/[.!?]$/, "").replace(/^(?:yang|sing)\s+/, "");
  const hariIni = tanggalJakarta(sekarang);
  const { semua, pekan } = petunjukTanggal(isi, hariIni);
  if (!semua.length || pekan.length) return undefined;
  const sisa = semua.reduce((hasil, p) => hasil.replace(p.teks, " "), isi);
  if (!/^(?:[\s(),]*|(?:tanggal|tgl)[\s(),]*)$/.test(sisa.trim())) return undefined;
  const hariIniDraf = tanggalJakarta(dibuatPada);
  const pilihan = [...new Set(tanggalAngkaDisebut(tanya).map((angka) => dariAngka(angka, hariIniDraf, undefined)))]
    .filter((tanggal) => tanggal >= hariIni);
  const tepat = pilihan.filter((calon) => semua.every((p) => {
    if (p.jenis === "hari" && !/\s/.test(p.teks)) return hariDari(calon) === hariDari(p.tanggal);
    if (p.jenis === "angka") {
      const angka = bacaHariAngka(p.teks)[0]?.angka;
      if (angka) {
        const [tahun, bulan, hari] = calon.split("-").map(Number);
        return hari === angka.hari && (angka.bulan === null || bulan === angka.bulan) && (angka.tahun === null || tahun === angka.tahun);
      }
    }
    return calon === p.tanggal;
  }));
  if (tepat.length > 1) return null;
  if (tepat.length === 1) return tepat[0];
  return periksaPetunjukTanggal(isi, sekarang).tanggal;
}

const formatJamJakarta = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Jam "HH:MM" di Asia/Jakarta. Tampilan tetap lewat `formatJam`. */
export function jamJakarta(waktu: Date): string {
  return formatJamJakarta.format(waktu);
}
