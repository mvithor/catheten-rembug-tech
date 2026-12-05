import {
  klaimPesanMasuk,
  denganKunciPenyapu,
  simpanHasilSapuan,
  type HasilPesan,
  type KelompokPesan,
  type PesanDiklaim,
} from "@/lib/layanan/pesan-masuk";
import { pilahPesan, type JenisRute, type RutePesan } from "./pemilah";

export type PenanganPesan = {
  // Penangan menerima ID pesan yang tetap pada percobaan ulang. Gunakan ID tersebut
  // untuk idempotensi efek samping, dan periksa lagi status draf saat mengubahnya.
  [Jenis in JenisRute]?: (kelompok: KelompokPesan, rute: RutePesan<Jenis>) => Promise<void>;
};

type Pekerjaan = { rute: RutePesan; pesan: PesanDiklaim[] };

function rencanaKelompok(kelompok: KelompokPesan, sekarang: Date): Pekerjaan[] {
  const daftar: Pekerjaan[] = [];
  const draf = new Map<string, Pekerjaan>();

  for (const pesan of kelompok.pesan) {
    const rute = pilahPesan(pesan, kelompok.drafAktif, sekarang);
    if (rute.jenis === "jawaban_draf" || rute.jenis === "draf_baru") {
      // Kelompok yang pernah disimpan hanya mengulang pengiriman kartunya.
      // Pesan baru tidak boleh ikut dianggap telah disimpan dalam draf itu.
      const kunci = pesan.draftId ?? String(pesan.percobaan);
      let pekerjaan = draf.get(kunci);
      if (!pekerjaan) {
        pekerjaan = { rute, pesan: [] };
        draf.set(kunci, pekerjaan);
        daftar.push(pekerjaan);
      }
      pekerjaan.pesan.push(pesan);
    } else {
      daftar.push({ rute, pesan: [pesan] });
    }
  }
  return daftar;
}

async function jalankanPenangan<Jenis extends JenisRute>(
  penangan: PenanganPesan,
  kelompok: KelompokPesan,
  rute: RutePesan<Jenis>,
): Promise<HasilPesan["hasil"]> {
  const jalankan = penangan[rute.jenis];
  if (!jalankan) return "tunda";
  try {
    await jalankan(kelompok, rute);
    return "selesai";
  } catch {
    return "galat";
  }
}

export async function sapuPesanMasuk(penangan: PenanganPesan) {
  await denganKunciPenyapu(async () => {
    const hasil: HasilPesan[] = [];
    const sekarang = new Date();
    for (const kelompok of await klaimPesanMasuk()) {
      const { accountId } = kelompok;
      for (const { rute, pesan } of rencanaKelompok(kelompok, sekarang)) {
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
