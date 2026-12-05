// Uji U1–U9 dengan Gemini dan data fiktif, tanpa database.
// Pakai: node --import tsx scripts/uji-skenario-ubah.ts
// GEMINI_API_KEY dan GEMINI_MODEL disediakan lewat lingkungan proses.
import sharp from "sharp";
import { ekstrak, type BerkasAI } from "@/lib/ai";
import { ekstraksi, item, kirim, MENU, SEKARANG } from "@/lib/periksa/contoh";
import { periksa, type MasukanPeriksa } from "@/lib/periksa/periksa";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import { TEKS_TANPA_PERUBAHAN, teksKartu, teksSasaranDraf } from "@/lib/wa/teks";

const pesananAktif: PesananAktif[] = [{
  id: "pesanan-contoh", namaTampil: "Bu Rina", tanggalKirim: "2026-12-06", jamKirim: "10:00",
  item: [{ namaMenu: "Paket A", jumlah: 20, hargaSatuan: 35000 }], total: 700000,
  cara: "diantar", alamat: "Jalan Contoh 10", dibayar: 500000, statusBayar: "dp",
}];
const drafMenunggu = [{
  id: "draf-contoh", data: ekstraksi({
    pelanggan: { nama: "Bu Sari", bukti: "Bu Sari" }, item: [item({ menu: "Paket A", jumlah: 10 })],
    kirim: kirim({ tanggal: "2026-12-06" }),
  }),
}];

type Skenario = { kode: string; teks?: string; nota?: boolean; drafMenunggu?: MasukanPeriksa["drafMenunggu"] };
const skenario: Skenario[] = [
  { kode: "U1", teks: "Bu Rina pesan Paket A 25 box Minggu jam 10" },
  { kode: "U2", teks: "Bu Rina pkt a tambah 5" },
  { kode: "U3", teks: "Ubah pesanan Bu Rina jadi Paket A 20 box" },
  { kode: "U4", teks: "Pesanan Bu Rina jamnya ganti 11" },
  { kode: "U5", teks: "Batalkan pesanan Pak Zulkifli" },
  { kode: "U6", teks: "Desi tanggal 6 Des, 10 box Paket A, lunas, ambil sendiri", drafMenunggu },
  { kode: "U7", teks: "Batalkan pesanan Bu Rini" },
  { kode: "U8", nota: true },
  { kode: "U9", teks: "Desi, Paket A 10 box harga 40rb, DP 300rb, diambil 6 Des jam 10" },
];

async function notaContoh(): Promise<BerkasAI> {
  const isi = ["NOTA CONTOH", "Pelanggan: Desi", "Tanggal ambil: 6 Desember 2026, jam 10.00",
    "Paket A 10 box @ Rp40.000", "Total Rp400.000", "Sudah DP Rp300.000"];
  const gambar = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="280">
  <rect width="100%" height="100%" fill="#fff"/>
  ${isi.map((baris, i) => `<text x="24" y="${40 + i * 38}" font-family="sans-serif" font-size="25" fill="#191919">${baris}</text>`).join("\n")}
</svg>`;
  return { data: await sharp(Buffer.from(gambar)).blur(0.7).png().toBuffer(), mimeType: "image/png" };
}

async function main() {
  for (const kasus of skenario) {
    const berkas = kasus.nota ? [await notaContoh()] : [];
    const konteks = { menu: MENU, pesananAktif, sekarang: SEKARANG };
    const ekstraksi = await ekstrak({ teks: kasus.teks, berkas }, konteks, { batasWaktuMs: 15_000 });
    if (!ekstraksi.berhasil) {
      console.log(`${kasus.kode} | ekstraksi gagal (${ekstraksi.galat})`);
      process.exitCode = 1;
      if (ekstraksi.galat === "konfigurasi_kurang") return;
      continue;
    }
    const hasil = periksa({ ...konteks, ekstraksi: ekstraksi.data, teks: kasus.teks,
      drafMenunggu: kasus.drafMenunggu, sumberMedia: kasus.nota ? ["foto"] : [],
    });
    const jenis = hasil.data.intent;
    const respons = jenis === "bukan_pesanan" || jenis === "tanya_pesanan" ? "Pesan ini tidak menghasilkan kartu pesanan."
      : hasil.tanpaPerubahan ? TEKS_TANPA_PERUBAHAN : teksSasaranDraf(hasil) ?? teksKartu({
        jenis, data: hasil.data, pemeriksaan: hasil.pemeriksaan, menu: MENU,
        sasaran: pesananAktif.find((p) => p.id === hasil.orderId),
      });
    console.log(`${kasus.kode} | ekstraksi ${ekstraksi.data.intent} | periksa ${jenis}\n${respons}\n`);
  }
}

main().catch((galat: unknown) => {
  console.error(galat instanceof Error ? galat.message : "Uji skenario gagal.");
  process.exitCode = 1;
});
