// Pembaca angka dan uang Jawa/Indonesia. Kata dasar diambil dari kamus tim,
// ditambah kata Indonesia dan kata pengali yang tidak tercantum sebagai entri tunggal.
import kamus from "@/docs/data/kamus.json";
import type { EkstraksiV1 } from "@/lib/kontrak";

export function hargaPesanSah(item: Pick<EkstraksiV1["item"][number], "harga_satuan" | "bukti_harga">) {
  const { harga_satuan: harga, bukti_harga: bukti } = item;
  return harga != null && harga >= 1000 && Boolean(bukti && /@|\bharga(?:nya)?\b|\brp(?=\.?\s*\d)|(?<![a-z])(?:rb|ribu|ewu|k)\b|\d[.,]\d{3}\b/i.test(bukti)
    && bacaAngka(bukti).some((satu) => satu.nilai === harga));
}

/**
 * Jawaban atas pertanyaan harga ("30000", "harganya 30000", "27.500", "30 ewu"): kutipannya hanya
 * berisi angka itu, boleh dengan kata harga dan satuan uang. Dipakai untuk menu di luar daftar.
 */
export function hargaJawabanSah(item: Pick<EkstraksiV1["item"][number], "harga_satuan" | "bukti_harga">) {
  const { harga_satuan: harga, bukti_harga: bukti } = item;
  if (harga == null || harga < 1000 || !bukti) return false;
  const bersih = bukti.trim().replace(/[.,!?]+$/, "");
  return /^(?:(?:harga(?:nya)?|per\s+\w+)\s*:?\s*)*(?:rp\.?\s*)?\d[\d.,]*\s*(?:rb|ribu|ewu|k|rupiah)?$/i.test(bersih)
    && bacaAngka(bersih).some((satu) => satu.nilai === harga || (satu.nilai < 1000 && satu.nilai * 1000 === harga && /rb|ribu|ewu|k\b/i.test(bersih)));
}

export type AngkaTerbaca = {
  nilai: number;
  /** true bila ada bagian yang ditulis dengan kata, bukan digit. */
  kata: boolean;
};

const ATOM = new Map<string, number>(
  Object.entries({
    se: 1, satu: 1, dua: 2, tiga: 3, empat: 4, pat: 4, lima: 5, enam: 6, tujuh: 7,
    delapan: 8, sembilan: 9, sepuluh: 10, sebelas: 11, seratus: 100, seribu: 1000,
    rongpuluh: 20, sakjuta: 1_000_000,
  }),
);

for (const entri of kamus) {
  if ((entri.kategori !== "Angka" && entri.kategori !== "Uang") || typeof entri.nilai !== "number") continue;
  for (const bentuk of [entri.kata, ...entri.variasi]) {
    if (/^[a-z]+$/.test(bentuk) && !["rb", "rbu", "ribu", "k", "jt", "juta"].includes(bentuk)) {
      ATOM.set(bentuk, entri.nilai);
    }
  }
}

const SKALA: Record<string, number> = {
  ewu: 1000, ribu: 1000, rb: 1000, rbu: 1000, k: 1000, juta: 1_000_000, jt: 1_000_000,
};
// Atom yang sudah memuat skalanya sendiri: "sewu", "sejuta".
const ATOM_SKALA = new Set(["sewu", "seribu", "sejuta", "sayuta", "sakjuta"]);

type JenisAngkaPesan = "jumlah" | "uang" | "harga" | "bayar" | "total";
type AngkaPesan = {
  nilai: number;
  jenis: JenisAngkaPesan;
  satuan: string;
  awal: number;
  akhir: number;
};

const KATA_ANGKA = [...ATOM.keys(), "sèket", "setengah", "stgh", "puluh", "dasa", "belas", "welas", "likur", "ratus", "atus"].join("|");
const DIGIT_ANGKA = "(?:\\d{1,3}(?:\\.\\d{3})+|\\d+(?:[.,]\\d+)?)";
const ANGKA_DASAR = DIGIT_ANGKA + "|(?:" + KATA_ANGKA + ")(?:[ \\t]+(?:" + KATA_ANGKA + "))*";
const RIBUAN = Object.keys(SKALA).filter((kata) => SKALA[kata] === 1000).join("|");
const JUTAAN = "juta|jt";
const PENGALI_UANG = "(?:" + JUTAAN + ")(?:[ \\t]*(?:(?:" + ANGKA_DASAR + ")[ \\t]*(?:" + RIBUAN + ")|[1-9]00))?|"
  + RIBUAN;
const ANGKA_PESAN = new RegExp([
  "(?<![\\p{L}\\d]|\\d[.:/+-])",
  "(?<rp>rp\\.?[ \\t]*)?",
  "(?<angka>" + ANGKA_DASAR + ")",
  "(?<skala>[ \\t]*(?:" + PENGALI_UANG + "))?",
  "(?![\\p{L}\\d]|[.:/]\\d)",
  "(?<satuan>[ \\t]*(?:box|boks|kotak|porsi|pcs|bungkus|dus|pax)\\b)?",
].join(""), "giu");
const KONTEKS_NON_UANG = /\b(?:jam|pukul|tanggal|tgl|no|nomor|rumah|rt|rw|blok|km|jalan|jl|gang|gg|kav|hp|wa|telepon|telp|kontak)[.:]?[ \t]*$/i;
const HARGA = /(?:\bharga(?:\s+satuan)?(?:\s+yang)?|@)\s*[:=]?\s*$/i;
const BAYAR = /\b(?:dp(?:-ne)?|bayar|pembayaran|transfer|setor|pelunasan|lunas|sisa)(?:[ \t]+(?:lama|lagi|ditambah|tambahan|tambah|nambah|menambah|sudah|sebelumnya|jadi|sebesar|yang))?\s*[:=]?\s*$/i;
const TOTAL = /\b(?:total(?:\s+pesanan)?|subtotal)\s*[:=]?\s*$/i;

/** Hanya angka dengan satuan atau tanda rupiah. Posisi dipakai untuk membaca koreksi dan selisih. */
export function bacaAngkaPesan(teks: string): AngkaPesan[] {
  // Nomor telepon yang dikelompokkan dengan titik bisa menyerupai rupiah.
  const bersih = teks.replace(/(?<![\w.])(?:\+?62|08)(?:[ .()-]{0,2}\d){7,13}(?!\d)/g, (tel) => " ".repeat(tel.length));
  const hasil: AngkaPesan[] = [];
  for (const cocok of bersih.matchAll(ANGKA_PESAN)) {
    const { rp, angka, skala, satuan } = cocok.groups!;
    const awalan = bersih.slice(Math.max(0, cocok.index - 50), cocok.index);
    const uang = rp || skala || ATOM_SKALA.has(angka.toLowerCase()) || /^\d{1,3}(?:\.\d{3})+$/.test(angka);
    if (!satuan && (!uang || (!rp && KONTEKS_NON_UANG.test(awalan)))) continue;
    const terbaca = bacaAngka(cocok[0]);
    if (terbaca.length !== 1 || !Number.isSafeInteger(terbaca[0].nilai)) continue;
    const jenis = satuan && !rp && !skala ? "jumlah"
      : HARGA.test(awalan) ? "harga" : BAYAR.test(awalan) ? "bayar" : TOTAL.test(awalan) ? "total" : "uang";
    hasil.push({ nilai: terbaca[0].nilai, jenis, satuan: satuan?.trim().toLowerCase() ?? "",
      awal: cocok.index, akhir: cocok.index + cocok[0].length });
  }
  return hasil;
}

function pecah(teks: string): string[] {
  return (
    teks
      .toLowerCase()
      .replace(/sèket/g, "seket")
      // "1.5jt" desimal bertitik, dan "2jt500" berarti 2 juta 500 ribu.
      .replace(/(\d)\.(\d{1,2})(?=\s*(?:jt|juta|rb|ribu|k)\b)/g, "$1,$2")
      .replace(/(\d\s*(?:jt|juta))\s*([1-9]00)(?!\d|[.,]\d|\s*(?:rb|ribu|k)\b)/g, "$1 $2 ribu")
      .replace(/\brp\.?\s*/g, " ")
      .match(/\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+(?!\d)|\d+(?:,\d+)?|[a-z]+/g) ?? []
  );
}

export function bacaAngka(teks: string): AngkaTerbaca[] {
  const token = pecah(teks);
  const hasil: AngkaTerbaca[] = [];
  let total = 0;
  let sisa = 0; // bagian di bawah seribu yang sedang disusun
  let satuan = 0; // digit terakhir yang masih bisa dikali puluh atau ratus
  let skalaAkhir = 0;
  let kata = false;
  let isi = false;

  const tutup = () => {
    if (isi) hasil.push({ nilai: total + sisa, kata });
    total = sisa = satuan = skalaAkhir = 0;
    kata = isi = false;
  };

  for (let i = 0; i < token.length; i++) {
    const t = token[i];

    if (/^\d/.test(t)) {
      if (sisa) tutup();
      const nilai = /^\d{1,3}(?:(?:\.\d{3})+|(?:,\d{3})+)$/.test(t) ? Number(t.replace(/[.,]/g, "")) : Number(t.replace(",", "."));
      sisa = nilai;
      satuan = Number.isInteger(nilai) && nilai < 10 ? nilai : 0;
      isi = true;
      continue;
    }

    if (t === "setengah" || t === "stgh") {
      if (skalaAkhir && !sisa) {
        total += skalaAkhir / 2; // "sakjuta setengah"
        kata = true;
        tutup();
      } else if (SKALA[token[i + 1]]) {
        tutup();
        sisa = 0.5;
        kata = isi = true;
      } else {
        tutup(); // "setengah wolu" adalah jam, bukan jumlah
        i++;
      }
      continue;
    }

    if (SKALA[t]) {
      if (!sisa) {
        tutup();
        continue;
      }
      total += sisa * SKALA[t];
      skalaAkhir = SKALA[t];
      sisa = satuan = 0;
      kata ||= !["rb", "k", "jt", "rbu"].includes(t);
      continue;
    }

    if ((t === "puluh" || t === "dasa") && satuan) {
      sisa += satuan * 9;
      satuan = 0;
      kata = true;
      continue;
    }
    if ((t === "belas" || t === "welas" || t === "likur") && satuan) {
      sisa += t === "likur" ? 20 : 10;
      satuan = 0;
      kata = true;
      continue;
    }
    if ((t === "ratus" || t === "atus") && satuan) {
      sisa += satuan * 99;
      satuan = 0;
      kata = true;
      continue;
    }

    const nilai = ATOM.get(t);
    if (nilai === undefined) {
      tutup();
      continue;
    }

    if (ATOM_SKALA.has(t)) {
      if (sisa) tutup();
      total += nilai;
      skalaAkhir = nilai;
      kata = isi = true;
      continue;
    }

    const bisaSambung =
      sisa === 0 ||
      (nilai < 100 && nilai > 0 && sisa % 100 === 0) ||
      (nilai < 10 && sisa % 10 === 0 && sisa % 100 >= 20);
    if (!bisaSambung) tutup();
    sisa += nilai;
    satuan = nilai < 10 ? nilai : 0;
    kata = isi = true;
  }
  tutup();
  return hasil;
}
