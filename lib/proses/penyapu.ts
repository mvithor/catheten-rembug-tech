import {
  klaimPesanMasuk,
  MAKS_PERCOBAAN_PESAN,
  denganKunciPenyapu,
  putusanSudahDitunda,
  simpanHasilSapuan,
  tandaiPutusanDitunda,
  type HasilPesan,
  type KelompokPesan,
  type PesanDiklaim,
} from "@/lib/layanan/pesan-masuk";
import { pilahPesan, type JenisRute, type RutePesan } from "./pemilah";

type PenanganRute = {
  // Penangan menerima ID pesan yang tetap pada percobaan ulang. Gunakan ID tersebut
  // untuk idempotensi efek samping, dan periksa lagi status draf saat mengubahnya.
  [Jenis in JenisRute]?: (kelompok: KelompokPesan, rute: RutePesan<Jenis>) => Promise<void>;
};

export type PenanganPesan = PenanganRute & { gagal_terakhir?: (kelompok: KelompokPesan, galat: unknown) => Promise<void> };

type Pekerjaan = { rute: RutePesan; pesan: PesanDiklaim[] };

function rencanaKelompok(kelompok: KelompokPesan, sekarang: Date): Pekerjaan[] {
  const daftar: Pekerjaan[] = [];
  let kunciLama: string | null = null;
  let adaPesanBaru = false;

  for (const pesan of kelompok.pesan) {
    let rute = pilahPesan(pesan, kelompok.drafAktif, sekarang);
    // Teks "ya"/"tolak" tidak menunjuk kartu. Setelah pesan baru, yang dimaksud pemilik belum tentu
    // draf lama. Pesan yang sudah tertaut draf (percobaan ulang keputusan) tetap diproses.
    if (putusanSudahDitunda(pesan) || (rute.jenis === "aksi_draf" && pesan.tipe === "teks" && !pesan.draftId && adaPesanBaru)) {
      rute = { jenis: "putusan_ditunda" };
    }
    adaPesanBaru ||= rute.jenis === "jawaban_draf" || rute.jenis === "draf_baru";
    if (rute.jenis === "jawaban_draf" || rute.jenis === "draf_baru") {
      // Kelompok yang pernah disimpan hanya mengulang pengiriman kartunya.
      // Pesan baru tidak boleh ikut dianggap telah disimpan dalam draf itu.
      const kunci = `${rute.jenis}:${pesan.draftId ?? ""}:${pesan.percobaan}`;
      if (kunci === kunciLama) daftar.at(-1)!.pesan.push(pesan);
      else daftar.push({ rute, pesan: [pesan] });
      kunciLama = kunci;
    } else {
      daftar.push({ rute, pesan: [pesan] });
      kunciLama = null;
    }
  }
  return daftar;
}

async function jalankanPenangan<Jenis extends JenisRute>(
  penangan: PenanganPesan,
  kelompok: KelompokPesan,
  rute: RutePesan<Jenis>,
): Promise<HasilPesan["hasil"]> {
  const penanganRute: PenanganRute = penangan;
  const jalankan = penanganRute[rute.jenis];
  if (!jalankan) return "tunda";
  try {
    await jalankan(kelompok, rute);
    return "selesai";
  } catch (galat) {
    if (penangan.gagal_terakhir && kelompok.pesan[0].percobaan >= MAKS_PERCOBAAN_PESAN) {
      try {
        await penangan.gagal_terakhir(kelompok, galat);
      } catch {
        console.error("Balasan cadangan WhatsApp belum terkirim.");
      }
    }
    return "galat";
  }
}

export async function sapuPesanMasuk(penangan: PenanganPesan) {
  await denganKunciPenyapu(async () => {
    const hasil: HasilPesan[] = [];
    const sekarang = new Date();
    for (const kelompok of await klaimPesanMasuk()) {
      const { accountId } = kelompok;
      const rencana = rencanaKelompok(kelompok, sekarang);
      // Ditandai sebelum ada yang diproses atau dibalas, agar percobaan ulang tidak memutuskan draf.
      const ditunda = rencana.flatMap(({ rute, pesan }) => rute.jenis === "putusan_ditunda"
        ? pesan.filter((satu) => !putusanSudahDitunda(satu)).map(({ id }) => id) : []);
      if (ditunda.length) await tandaiPutusanDitunda(accountId, ditunda);
      for (const { rute, pesan } of rencana) {
        const status = await jalankanPenangan(penangan, { ...kelompok, pesan }, rute);
        for (const { id, percobaan } of pesan) hasil.push({ accountId, id, percobaan, hasil: status });
      }
    }
    await simpanHasilSapuan(hasil);
  });
}

const keadaan = globalThis as typeof globalThis & { timerPenyapuCatheten?: NodeJS.Timeout };

export function mulaiPenyapu(penangan: PenanganPesan) {
  if (keadaan.timerPenyapuCatheten) return;
  let berjalan = false;
  keadaan.timerPenyapuCatheten = setInterval(() => {
    if (berjalan) return;
    berjalan = true;
    void sapuPesanMasuk(penangan).catch(() => {
      console.error("Penyapu pesan gagal. Akan dicoba lagi.");
    }).finally(() => {
      berjalan = false;
    });
  }, 5_000);
  keadaan.timerPenyapuCatheten.unref();
}
