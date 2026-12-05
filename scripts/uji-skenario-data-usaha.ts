// Uji manual dengan Gemini dan data fiktif, tanpa koneksi database atau kirim WhatsApp.
// Pakai: node --import tsx scripts/uji-skenario-data-usaha.ts
// GEMINI_API_KEY dan GEMINI_MODEL disediakan lewat lingkungan proses.
import { ekstrak } from "@/lib/ai";
import { jenisDrafUsaha, jenisIsianUsaha, type IsianDataUsaha } from "@/lib/kontrak";
import type { kueriAkun } from "@/lib/db";
import { MENU, SEKARANG } from "@/lib/periksa/contoh";
import { siapkanDrafDataUsaha } from "@/lib/proses/buat-draf-data-usaha";
import { teksKartu } from "@/lib/wa/teks";

const pelanggan = [{
  id: "p1", nama: "Bu Rina", namaLain: ["Mbak Rin"], alamat: "Jl. Mawar 5", telepon: null,
}];
const menu = MENU.map((satu) => ({ ...satu, aktif: true }));

function kueriContoh<T extends { id: string }>(data: readonly T[]) {
  return {
    findAll: async () => data.map((baris) => ({ get: () => baris })),
    findOne: async ({ where }: { where: { id: string } }) => {
      const baris = data.find(({ id }) => id === where.id);
      return baris ? { get: () => baris } : null;
    },
  };
}

// Hanya operasi baca yang dipakai pemeriksa disediakan oleh data uji.
const kueri = {
  pelanggan: kueriContoh(pelanggan),
  menu: kueriContoh(menu),
} as unknown as ReturnType<typeof kueriAkun>;

type Skenario = { teks: string; aksi: IsianDataUsaha["aksi"] }
  & ({ kartu: RegExp } | { balasan: RegExp });

const skenario: Skenario[] = [
  {
    teks: "alamat Bu Rina sekarang Jl. Kenanga 5", aksi: "alamat",
    kartu: /^Pelanggan Bu Rina\nAlamat: Jl\. Mawar 5 → Jl\. Kenanga 5$/,
  },
  {
    teks: "nomor Bu Rina 0800 0000 0000", aksi: "telepon",
    kartu: /^Pelanggan Bu Rina\nNomor telepon: Belum diisi → \(?0800\)?[ .-]*0000[ .-]*0000$/,
  },
  {
    teks: "Rina juga dipanggil Bu Rin", aksi: "nama_lain",
    kartu: /^Pelanggan Bu Rina\nNama lain: Mbak Rin → Mbak Rin, Bu Rin$/,
  },
  {
    teks: "Paket A naik jadi 37rb", aksi: "harga",
    kartu: /^Menu Paket A\nHarga: Rp35\.000 per box → Rp37\.000 per box\nPeriksa kartu terbaru untuk menyetujui pesanan yang masih menunggu\.$/,
  },
  {
    teks: "tambah menu Nasi Kuning 30rb per box", aksi: "tambah",
    kartu: /^Menu Nasi Kuning\nMenu baru: Belum ada di daftar menu → Rp30\.000 per box, bisa dipesan\nBerlaku untuk pesanan baru\.$/,
  },
  {
    teks: "Snack Box tidak dijual lagi", aksi: "nonaktif",
    kartu: /^Menu Snack Box\nStatus menu: Bisa dipesan → Tidak bisa dipesan\nDraf menunggu dan pesanan aktif masih bisa memakai menu ini\.$/,
  },
  {
    teks: "alamat Pak Zulkifli Jl. X", aksi: "alamat",
    balasan: /^Tidak ada pelanggan bernama (?:Pak )?Zulkifli\.$/i,
  },
  {
    teks: "Paket A jadi 37", aksi: "harga",
    balasan: /^Tulis harga baru minimal Rp1\.000,/,
  },
];

async function main() {
  if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_MODEL) {
    console.error("Sediakan GEMINI_API_KEY dan GEMINI_MODEL di lingkungan proses.");
    process.exitCode = 1;
    return;
  }

  const konteks = { menu, pesananAktif: [], sekarang: SEKARANG };
  let jumlahLulus = 0;
  for (const kasus of skenario) {
    const hasil = await ekstrak({ teks: kasus.teks }, konteks, { batasWaktuMs: 15_000 });
    if (!hasil.berhasil) {
      console.log(`GAGAL | ${kasus.teks}\nEkstraksi gagal (${hasil.galat}).\n`);
      continue;
    }

    const { intent, perubahan_usaha } = hasil.data;
    if (!jenisDrafUsaha(intent)) {
      console.log(`GAGAL | ${kasus.teks}\nIntent dari Gemini: ${intent}.\n`);
      continue;
    }

    const draf = await siapkanDrafDataUsaha(kueri, hasil.data, kasus.teks, []);
    const kartu = !("pesan" in draf);
    const respons = kartu ? teksKartu({ jenis: intent, ...draf }) : draf.pesan;
    const responsCocok = "kartu" in kasus
      ? kartu && kasus.kartu.test(respons)
      : !kartu && kasus.balasan.test(respons);
    const lulus = intent === jenisIsianUsaha(kasus) && perubahan_usaha?.aksi === kasus.aksi && responsCocok;
    if (lulus) jumlahLulus += 1;
    console.log(`${lulus ? "LULUS" : "GAGAL"} | ${kasus.teks} | ${intent}/${perubahan_usaha?.aksi ?? "tanpa aksi"}\n${respons}\n`);
  }

  console.log(`${jumlahLulus}/${skenario.length} skenario lulus.`);
  if (jumlahLulus !== skenario.length) process.exitCode = 1;
}

void main().catch(() => {
  console.error("Uji data usaha terhenti.");
  process.exitCode = 1;
});
