import {
  klaimPesanMasuk,
  MAKS_PERCOBAAN_PESAN,
  denganKunciPenyapu,
  aksiSudahAmbigu,
  putusanSudahDitunda,
  simpanHasilSapuan,
  tandaiAksiAmbigu,
  tandaiPutusanDitunda,
  tandaiSuaraDitunda,
  type HasilPesan,
  type KelompokPesan,
  type PesanDiklaim,
} from "@/lib/layanan/pesan-masuk";
import { PENANDA_SUARA_DITUNDA, suaraDitunda, tambahPenanda } from "@/lib/layanan/penanda-pesan";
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

  for (const asli of kelompok.pesan) {
    let pesan = asli;
    let rute = pilahPesan(pesan, kelompok.drafAktif, sekarang);
    // Balasan (geser) pada kartu yang menunggu menunjuk kartu itu, jadi tidak pernah ditunda.
    const menunjukKartu = pesan.drafKonteks?.status === "menunggu";
    // Pesan yang ditulis sebelum kartu versi terkini terkirim belum melihat kartu itu (mis. "ya" segar yang
    // ditinggal saat batas tunggu maksimal memicu klaim, "ya" yang masuk saat AI membaca pesan ubah/batal
    // atau koreksi, atau saat kartu gagal terkirim lalu dikirim ulang). Kata aksinya tidak memutus kartu itu.
    // Pembanding: updated_at draf, yang bergeser saat kartuWaId dicatat (kartu terkirim) dan saat koreksi
    // diterapkan; created_at pesan adalah waktu tulis di server, bukan cap waktu Meta yang bisa meleset.
    const versiKartu = kelompok.drafAktif ? new Date(kelompok.drafAktif.diperbaruiPada ?? kelompok.drafAktif.dibuatPada).getTime() : null;
    const sebelumKartu = Boolean(versiKartu !== null && pesan.disimpanPada && !pesan.draftId && !menunjukKartu
      && new Date(pesan.disimpanPada).getTime() <= versiKartu);
    // Suara satu kata ("setujui") baru terbaca setelah AI. Bila didahului pesan baru, tandai dulu
    // agar kata aksinya tidak memutus draf lama, juga pada percobaan ulang.
    if (pesan.tipe === "suara" && !pesan.draftId && (adaPesanBaru || sebelumKartu) && !menunjukKartu && rute.jenis === "jawaban_draf" && !suaraDitunda(pesan)) {
      pesan = { ...pesan, mediaUrl: tambahPenanda(pesan.mediaUrl, PENANDA_SUARA_DITUNDA) };
    }
    // Teks "ya"/"tolak" tidak menunjuk kartu. Setelah pesan baru, yang dimaksud pemilik belum tentu
    // draf lama. Pesan yang sudah tertaut draf (percobaan ulang keputusan) tetap diproses.
    if (putusanSudahDitunda(pesan) || (rute.jenis === "aksi_draf" && pesan.tipe === "teks" && !pesan.draftId && (adaPesanBaru || sebelumKartu) && !pesan.drafKonteks)) {
      rute = { jenis: "putusan_ditunda" };
    }
    // Teks yang sudah dijawab "ada N kartu" tetap dijawab sama pada percobaan ulang.
    const jumlahAmbigu = aksiSudahAmbigu(pesan);
    if (jumlahAmbigu && rute.jenis !== "putusan_ditunda") rute = { jenis: "aksi_ambigu", jumlah: jumlahAmbigu };
    adaPesanBaru ||= rute.jenis === "jawaban_draf" || rute.jenis === "draf_baru";
    if (rute.jenis === "jawaban_draf" || rute.jenis === "draf_baru") {
      // Kelompok yang pernah disimpan hanya mengulang pengiriman kartunya.
      // Pesan baru tidak boleh ikut dianggap telah disimpan dalam draf itu.
      // Jawaban untuk kartu yang berbeda (balasan geser) tidak digabung dalam satu pekerjaan.
      const kunci = `${rute.jenis}:${rute.jenis === "jawaban_draf" ? rute.draftId : ""}:${pesan.drafKonteks?.id ?? ""}:${pesan.draftId ?? ""}:${pesan.percobaan}`;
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
      for (const jumlah of new Set(rencana.flatMap(({ rute }) => rute.jenis === "aksi_ambigu" ? [rute.jumlah] : []))) {
        const baru = rencana.flatMap(({ rute, pesan }) => rute.jenis === "aksi_ambigu" && rute.jumlah === jumlah
          ? pesan.filter((satu) => !aksiSudahAmbigu(satu)).map(({ id }) => id) : []);
        if (baru.length) await tandaiAksiAmbigu(accountId, baru, jumlah);
      }
      const lama = new Map(kelompok.pesan.map((satu) => [satu.id, satu.mediaUrl]));
      const suara = rencana.flatMap(({ pesan }) => pesan.filter((satu) => suaraDitunda(satu) && !suaraDitunda({
        tipe: "suara", mediaUrl: lama.get(satu.id) ?? null,
      })).map(({ id }) => id));
      if (suara.length) await tandaiSuaraDitunda(accountId, suara);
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
