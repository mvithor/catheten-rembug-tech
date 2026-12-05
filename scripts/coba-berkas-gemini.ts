// Uji nyata ekstraksi berkas ke Gemini, tanpa database.
// Pakai: node --env-file-if-exists=.env.local --import tsx scripts/coba-berkas-gemini.ts <berkas.wav> <nota.png|jpg|webp> ...
// Berkas uji dan keluarannya jangan dikomit.
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { ekstrak } from "@/lib/ai";
import { MENU } from "@/lib/periksa/contoh";

const JENIS: Record<string, string> = {
  ".wav": "audio/wav", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp",
};

async function main() {
  const daftar = process.argv.slice(2);
  if (!daftar.length) throw new Error("Sebutkan minimal satu berkas WAV atau gambar.");
  for (const jalur of daftar) {
    const mimeType = JENIS[extname(jalur).toLowerCase()];
    if (!mimeType) throw new Error(`Jenis berkas tidak didukung: ${extname(jalur)}`);
    const data = new Uint8Array(await readFile(jalur));
    const hasil = await ekstrak({ teks: "", berkas: [{ data, mimeType }] }, {
      menu: MENU, pesananAktif: [], sekarang: new Date(),
    });
    const ringkas = hasil.berhasil
      ? {
          intent: hasil.data.intent,
          jumlahItem: hasil.data.item.length,
          item: hasil.data.item.map(({ menu, jumlah }) => ({ menu, jumlah })),
          pelanggan: hasil.data.pelanggan.nama,
          transkrip: hasil.data.transkrip,
        }
      : { galat: hasil.galat };
    console.log(JSON.stringify({ mimeType, model: hasil.model, latensiMs: hasil.latensiMs, berhasil: hasil.berhasil, ...ringkas }, null, 2));
  }
}

main().catch((galat) => {
  console.error(galat instanceof Error ? galat.message : galat);
  process.exitCode = 1;
});
