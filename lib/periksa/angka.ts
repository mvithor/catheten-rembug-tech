// Pembaca angka dan uang Jawa/Indonesia. Kata dasar diambil dari kamus tim,
// ditambah kata Indonesia dan kata pengali yang tidak tercantum sebagai entri tunggal.
import kamus from "@/docs/data/kamus.json";
import type { EkstraksiV1 } from "@/lib/kontrak";

export function hargaPesanSah(item: Pick<EkstraksiV1["item"][number], "harga_satuan" | "bukti_harga">) {
  const { harga_satuan: harga, bukti_harga: bukti } = item;
  return harga != null && harga >= 1000 && Boolean(bukti && /@|\bharga\b|\brp(?=\.?\s*\d)|(?<![a-z])(?:rb|ribu|k)\b|[.,]000\b/i.test(bukti)
    && bacaAngka(bukti).some((satu) => satu.nilai === harga));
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
