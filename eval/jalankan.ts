import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { z } from "zod";
import { ekstrak, type BerkasAI, type OpsiEkstrak } from "@/lib/ai";
import { EkstraksiV1Schema, TanggalSchema, type EkstraksiV1 } from "@/lib/kontrak";
import { cariMenu, periksa, totalItem, type HasilPeriksa, type MenuAktif, type PesananAktif } from "@/lib/periksa";

const FOLDER_DATA = fileURLToPath(new URL("../docs/data/", import.meta.url));
const FOLDER_KELUARAN = fileURLToPath(new URL("./out/", import.meta.url));
const MEDIA = {
  suara: { ogg: "audio/ogg", opus: "audio/ogg", m4a: "audio/mp4", wav: "audio/wav", mp3: "audio/mpeg" },
  foto: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" },
};
const MenuSchema = z.array(z.object({
  usaha: z.string(), kode: z.string(), nama: z.string(), alias: z.array(z.string()), harga: z.int(), satuan: z.string(),
}));
const ContohSchema = z.object({
  id: z.int().positive(),
  jenis_masukan: z.enum(["teks", "suara", "foto"]),
  isi: z.string(),
  tanggal_terima: TanggalSchema,
  pesanan_ada: z.string().nullable(),
  pertanyaan_wajib: z.string().nullable(),
  jawaban: z.object({
    intent: EkstraksiV1Schema.shape.intent,
    item: z.array(z.object({
      menu: z.string().nullable(), jumlah: z.int().nullish(), selisih: z.int().nullish(),
    })),
    kirim: z.object(EkstraksiV1Schema.shape.kirim.pick({ tanggal: true, jam: true, cara: true }).shape),
    bayar: z.object(EkstraksiV1Schema.shape.bayar.pick({ status: true, nominal: true }).shape),
  }),
});
type Contoh = z.infer<typeof ContohSchema>;
type Jawaban = Contoh["jawaban"];

const KOLOM = ["intent", "menu", "jumlah", "tanggal", "jam", "cara", "statusBayar", "nominal", "bertanya"] as const;
type Kolom = typeof KOLOM[number];
type Nilai = Record<Kolom, boolean | null>;

export function bacaMaks(argumen: string[]) {
  const { values } = parseArgs({ args: argumen, options: { maks: { type: "string" } } });
  if (values.maks === undefined) return;
  const maks = Number(values.maks);
  if (!/^\d+$/.test(values.maks) || !Number.isSafeInteger(maks) || maks < 1) {
    throw new Error("--maks harus berupa bilangan bulat positif.");
  }
  return maks;
}

async function bacaMedia(folderData: string, { jenis_masukan, id }: Contoh): Promise<BerkasAI | undefined> {
  if (jenis_masukan === "teks") return;
  // Nama rekaman uji mengikuti Spek 11. Foto memakai awalan dan ID yang sama.
  for (const [ekstensi, mimeType] of Object.entries(MEDIA[jenis_masukan])) {
    try {
      const data = await readFile(join(folderData, "media", `uji-${id}.${ekstensi}`));
      return { data, mimeType };
    } catch (galat) {
      if ((galat as NodeJS.ErrnoException).code !== "ENOENT") throw galat;
    }
  }
}

function pesananLama({ id, pesanan_ada }: Contoh, menu: MenuAktif[]): PesananAktif[] {
  if (!pesanan_ada) return [];
  // Format pesanan_ada pada korpus berupa nama, satu item, lalu tanggal dan jam opsional.
  const [nama, itemLama, jadwal] = pesanan_ada.split(",").map((bagian) => bagian.trim());
  const cocokItem = itemLama?.match(/^(.+?)\s+(\d+)\s+\S+$/);
  const cocokTanggal = jadwal?.match(/^(?:\p{L}+\s+)?(\d{2})\/(\d{2})\/(\d{4})(?:\s+jam\s+(\d{2}:\d{2}))?$/u);
  if (!nama || !cocokItem || !cocokTanggal) throw new Error(`Format pesanan_ada tidak dikenali pada contoh ${id}.`);
  const [, namaMenu, jumlah] = cocokItem;
  const [, hari, bulan, tahun, jam] = cocokTanggal;
  const cocok = cariMenu(namaMenu, menu);
  if (!cocok) throw new Error(`Menu pesanan_ada tidak ditemukan pada contoh ${id}.`);
  const item = [{ namaMenu: cocok.nama, jumlah: Number(jumlah), hargaSatuan: cocok.harga }];
  return [{
    id: `uji-${id}`, namaTampil: nama, item, total: totalItem(item),
    tanggalKirim: TanggalSchema.parse(`${tahun}-${bulan}-${hari}`),
    jamKirim: jam ?? null,
  }];
}

function urutItem(item: Jawaban["item"] | EkstraksiV1["item"]) {
  return [...item].sort((a, b) =>
    (a.menu ?? "").localeCompare(b.menu ?? "") ||
    (a.jumlah ?? 0) - (b.jumlah ?? 0) ||
    (a.selisih ?? 0) - (b.selisih ?? 0));
}

function nilai({ jawaban, pertanyaan_wajib }: Contoh, hasil?: HasilPeriksa): Nilai {
  const harapanItem = urutItem(jawaban.item);
  const data = hasil?.data;
  const item = urutItem(data?.item ?? []);
  const jumlahSama = item.length === harapanItem.length;
  const benar = (cocok: boolean) => Boolean(data) && cocok;
  return {
    intent: data?.intent === jawaban.intent,
    menu: benar(jumlahSama && item.every((satu, i) => satu.menu === harapanItem[i].menu)),
    jumlah: benar(jumlahSama && item.every((satu, i) =>
      (satu.jumlah ?? null) === (harapanItem[i].jumlah ?? null) &&
      (satu.selisih ?? null) === (harapanItem[i].selisih ?? null))),
    tanggal: data?.kirim.tanggal === jawaban.kirim.tanggal,
    jam: data?.kirim.jam === jawaban.kirim.jam,
    cara: data?.kirim.cara === jawaban.kirim.cara,
    statusBayar: data?.bayar.status === jawaban.bayar.status,
    nominal: data?.bayar.nominal === jawaban.bayar.nominal,
    // Spek mengukur apakah bertanya. Isi pertanyaan tidak dibandingkan kata demi kata.
    bertanya: pertanyaan_wajib?.trim() ? Boolean(hasil?.pertanyaan.length) : null,
  };
}

type OpsiEval = OpsiEkstrak & { maks?: number; folderData?: string };

export async function jalankanEval({ maks, folderData = FOLDER_DATA, ...opsi }: OpsiEval = {}) {
  const [mentahContoh, mentahMenu] = await Promise.all([
    readFile(join(folderData, "contoh-uji.jsonl"), "utf8"),
    readFile(join(folderData, "menu.json"), "utf8"),
  ]);
  const contoh = mentahContoh.split(/\r?\n/).filter((baris) => baris.trim()).map((baris) => ContohSchema.parse(JSON.parse(baris)));
  const daftarMenu = MenuSchema.parse(JSON.parse(mentahMenu));
  const dilewatiTanpaBerkas: number[] = [];
  const rincian: { id: number; cocok: Nilai; galat: string | null }[] = [];
  const total = { latensiMs: 0, tokenMasuk: 0, tokenKeluar: 0, jumlahTanpaToken: 0 };

  // Batas menghitung contoh yang benar-benar dipanggil, bukan media yang dilewati.
  for (const satu of contoh) {
    if (maks !== undefined && rincian.length >= maks) break;
    const berkas = await bacaMedia(folderData, satu);
    if (!berkas && satu.jenis_masukan !== "teks") {
      dilewatiTanpaBerkas.push(satu.id);
      continue;
    }
    // Korpus belum punya kolom usaha. Semua contoh selain yang menyebut bakpia memakai menu katering.
    const usaha = /\bbakpia\b/i.test(`${satu.isi} ${satu.pesanan_ada ?? ""}`) ? "Bakpia Bu Sri" : "Katering contoh";
    const menu = daftarMenu.filter((m) => m.usaha === usaha).map(({ kode, nama, alias, harga, satuan }) => ({
      id: kode, nama, alias, harga, satuan,
    }));
    const sekarang = new Date(`${satu.tanggal_terima}T00:00:00+07:00`);
    const pesananAktif = pesananLama(satu, menu);
    const masukan = berkas ? { berkas: [berkas] } : { teks: satu.isi };
    const hasil = await ekstrak(masukan, { menu, pesananAktif, sekarang }, opsi);
    const pemeriksaan = hasil.berhasil
      ? periksa({ ekstraksi: hasil.data, teks: masukan.teks, menu, pesananAktif, sekarang })
      : undefined;
    rincian.push({ id: satu.id, cocok: nilai(satu, pemeriksaan), galat: hasil.galat });
    total.latensiMs += hasil.latensiMs;
    total.tokenMasuk += hasil.tokenMasuk ?? 0;
    total.tokenKeluar += hasil.tokenKeluar ?? 0;
    if (hasil.tokenMasuk === null || hasil.tokenKeluar === null) total.jumlahTanpaToken++;
  }

  const akurasi = KOLOM.map((kolom) => {
    const nilaiKolom = rincian.map(({ cocok }) => cocok[kolom]).filter((cocok) => cocok !== null);
    const dinilai = nilaiKolom.length;
    const benar = nilaiKolom.filter(Boolean).length;
    return { kolom, benar, dinilai, persen: dinilai ? Math.round(10_000 * benar / dinilai) / 100 : null };
  });
  return {
    model: opsi.model ?? process.env.GEMINI_MODEL ?? null,
    jumlahKorpus: contoh.length,
    jumlahDinilai: rincian.length,
    jumlahGagal: rincian.filter(({ galat }) => galat !== null).length,
    dilewatiTanpaBerkas, akurasi, total, rincian,
  };
}

async function main() {
  const maks = bacaMaks(process.argv.slice(2));
  if (!process.env.GEMINI_MODEL || !process.env.GEMINI_API_KEY) {
    throw new Error("Atur GEMINI_MODEL dan GEMINI_API_KEY untuk menjalankan evaluasi.");
  }
  const hasil = await jalankanEval({ maks });
  await mkdir(FOLDER_KELUARAN, { recursive: true });
  await writeFile(join(FOLDER_KELUARAN, "hasil.json"), `${JSON.stringify(hasil, null, 2)}\n`);
  console.log("Uji internal dengan data sintetis");
  console.log(`${hasil.jumlahDinilai} dari ${hasil.jumlahKorpus} contoh dinilai, ${hasil.jumlahGagal} gagal diekstrak, ${hasil.dilewatiTanpaBerkas.length} dilewati tanpa berkas.`);
  console.table(hasil.akurasi);
  const { latensiMs, tokenMasuk, tokenKeluar, jumlahTanpaToken } = hasil.total;
  console.log(`Total latensi ekstraksi ${latensiMs} ms. Token masuk ${tokenMasuk}, token keluar ${tokenKeluar}. Contoh tanpa data token ${jumlahTanpaToken}.`);
  console.log("Laporan disimpan di eval/out/hasil.json");
  if (!hasil.jumlahDinilai || hasil.jumlahGagal === hasil.jumlahDinilai) process.exitCode = 1;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((galat: unknown) => {
    console.error(galat instanceof Error ? galat.message : "Evaluasi gagal.");
    process.exitCode = 1;
  });
}
