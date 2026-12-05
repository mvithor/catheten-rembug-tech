import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import type { Attributes } from "sequelize";
import type { AiCall } from "../db/models";
import { kueriAkun } from "../lib/db/akun";
import { getDb } from "../lib/db/koneksi";

const KOLOM = ["model", "tujuan", "berhasil", "latensiMs", "tokenMasuk", "tokenKeluar"] as const;
type Panggilan = Pick<Attributes<AiCall>, typeof KOLOM[number]>;
type Tarif = { masuk: number; keluar: number };
type Kelompok = {
  model: Panggilan["model"];
  tujuan: Panggilan["tujuan"];
  jumlah: number;
  berhasil: number;
  gagal: number;
  totalLatensiMs: number;
  token_masuk: number;
  token_keluar: number;
  baris_tanpa_data_token: number;
};

export function bacaTarif(argumen: string[]): Tarif | undefined {
  const { values } = parseArgs({
    args: argumen,
    options: { "harga-masuk": { type: "string" }, "harga-keluar": { type: "string" } },
  });

  function harga(nilai: string | undefined) {
    if (nilai === undefined) return;
    const angka = Number(nilai);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(nilai) || !Number.isFinite(angka)) {
      throw new Error("Harga harus berupa bilangan desimal nonnegatif.");
    }
    return angka;
  }

  const masuk = harga(values["harga-masuk"]);
  const keluar = harga(values["harga-keluar"]);
  if (masuk !== undefined && keluar !== undefined) return { masuk, keluar };
}

export function hitungRekap(panggilan: Iterable<Panggilan>, tarif?: Tarif) {
  const kelompok = new Map<string, Kelompok>();

  for (const baris of panggilan) {
    const { model, tujuan, berhasil, latensiMs, tokenMasuk, tokenKeluar } = baris;
    const kunci = JSON.stringify([model, tujuan]);
    let total = kelompok.get(kunci);
    if (!total) {
      total = {
        model, tujuan, jumlah: 0, berhasil: 0, gagal: 0, totalLatensiMs: 0,
        token_masuk: 0, token_keluar: 0, baris_tanpa_data_token: 0,
      };
      kelompok.set(kunci, total);
    }

    total.jumlah++;
    if (berhasil) total.berhasil++;
    else total.gagal++;
    total.totalLatensiMs += latensiMs;
    total.token_masuk += tokenMasuk ?? 0;
    total.token_keluar += tokenKeluar ?? 0;
    if (tokenMasuk === null || tokenKeluar === null) total.baris_tanpa_data_token++;
  }

  return [...kelompok.values()]
    .sort((a, b) => a.model.localeCompare(b.model) || a.tujuan.localeCompare(b.tujuan))
    .map(({ totalLatensiMs, ...total }) => ({
      ...total,
      rata_rata_latensi_ms: totalLatensiMs / total.jumlah,
      ...(tarif && {
        perkiraan_biaya_usd: total.token_masuk / 1_000_000 * tarif.masuk
          + total.token_keluar / 1_000_000 * tarif.keluar,
      }),
    }));
}

export async function muatRekap(tarif?: Tarif) {
  const { model, sequelize } = getDb();
  try {
    const akun = await model.Account.findAll({ attributes: ["id"] });
    const panggilan: Panggilan[] = [];
    for (const satu of akun) {
      const baris = await kueriAkun(satu.getDataValue("id"), model).panggilanAi.findAll({ attributes: [...KOLOM] });
      for (const satuPanggilan of baris) panggilan.push(satuPanggilan.get());
    }
    return hitungRekap(panggilan, tarif);
  } finally {
    await sequelize.close();
  }
}

async function utama() {
  let tarif: Tarif | undefined;
  try {
    tarif = bacaTarif(process.argv.slice(2));
  } catch {
    console.error("Gunakan --harga-masuk dan --harga-keluar dengan harga desimal nonnegatif dalam USD per 1 juta token.");
    process.exitCode = 1;
    return;
  }

  const rekap = await muatRekap(tarif);
  console.log("Rekap panggilan AI yang tercatat pada akun terdaftar.");
  console.table(rekap);
  if (tarif) {
    console.log("Perkiraan biaya memakai tarif yang sama untuk semua model dan hanya mencakup token tercatat.");
  } else {
    console.log("Biaya tidak dihitung. Isi --harga-masuk dan --harga-keluar dalam USD per 1 juta token.");
  }
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  utama().catch(() => {
    console.error("Rekap pemakaian AI gagal dibaca.");
    process.exitCode = 1;
  });
}
