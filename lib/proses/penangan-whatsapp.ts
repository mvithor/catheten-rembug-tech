import { kontrakWeb, type StatusDraf } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { batasAiTercapai, tandaiPesanKenaBatas } from "@/lib/layanan/batas-ai";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import { konteksTombol, type KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { jamJakarta } from "@/lib/periksa";
import {
  buatKlienWa, TEKS_BATAS_PEMAKAIAN, TEKS_KARTU_DIPERBARUI, TEKS_KARTU_TIDAK_BERLAKU, TEKS_TOLAK, teksDrafSudahDitolak, teksHariIni,
  teksPesananSudahTersimpan, teksTersimpan, teksUbah, teksUbahSudahTersimpan,
} from "@/lib/wa";
import { buatDrafDariWhatsApp, kirimUlangKartu } from "./buat-draf";
import { TEKS_FORMAT_PESAN } from "@/lib/wa/teks";
import { putuskanDraf } from "./setujui";
import type { PenanganPesan } from "./penyapu";

type AksiDraf = "setujui" | "ubah" | "tolak";

async function balas(kelompok: KelompokPesan, teks: string, kunci: string) {
  const klien = buatKlienWa();
  const hasil = await klien.kirimTeks(kelompok.nomorWa, teks, kunci);
  if (!hasil.ok) throw new Error("Balasan WhatsApp gagal dikirim.");
}

async function konfirmasi(accountId: string, draftId: string, orderId: string) {
  const kueri = kueriAkun(accountId);
  const pesanan = await kueri.pesanan.findOne({
    where: { id: orderId }, attributes: ["id", "tanggalKirim", "namaTampil"],
  });
  if (!pesanan) throw new Error("Pesanan tersimpan tidak ditemukan.");
  const tanggalKirim = pesanan.getDataValue("tanggalKirim");
  const { jadwal } = await ambilHariIni(accountId, tanggalKirim);
  const draf = await kueri.draf.findOne({ where: { id: draftId }, attributes: ["jenis"] });
  const hasilBaru = draf?.getDataValue("jenis") === "pesanan_baru" && jadwal.find((satu) => satu.id === orderId);
  return teksTersimpan({
    tanggalKirim,
    jumlahPesanan: jadwal.length,
    totalBox: jadwal.reduce((total, satu) => total + satu.totalBox, 0),
    pelanggan: hasilBaru ? { nama: hasilBaru.namaTampil === "Tanpa nama" ? null : hasilBaru.namaTampil, item: hasilBaru.item } : null,
    tautan: await buatTautanMasuk(accountId, { tujuan: `/pesanan/${orderId}` }),
  });
}

type DrafLama = {
  status: StatusDraf;
  orderId: string | null;
  disetujuiPada: Date | null;
  ditolakPada: Date | null;
  updatedAt: Date;
};

async function ambilDrafLama(accountId: string, draftId: string): Promise<DrafLama | null> {
  const baris = await kueriAkun(accountId).draf.findOne({
    where: { id: draftId }, attributes: ["status", "orderId", "disetujuiPada", "ditolakPada", "updatedAt"],
  });
  return baris ? baris.get({ plain: true }) as DrafLama : null;
}

/** Balasan untuk tombol atau teks yang menunjuk kartu yang tidak lagi menunggu. */
async function teksKartuLama(accountId: string, draf: DrafLama | null, aksi: AksiDraf) {
  if (draf?.status === "ditolak") return teksDrafSudahDitolak(jamJakarta(draf.ditolakPada ?? draf.updatedAt));
  if (draf?.status !== "disetujui" || !draf.orderId) return TEKS_KARTU_TIDAK_BERLAKU;
  const tautan = await buatTautanMasuk(accountId, { tujuan: `/pesanan/${draf.orderId}` });
  if (aksi === "ubah") return teksUbahSudahTersimpan(tautan);
  const pesanan = await kueriAkun(accountId).pesanan.findOne({
    where: { id: draf.orderId }, attributes: ["namaTampil"],
  });
  const nama = pesanan?.getDataValue("namaTampil");
  return teksPesananSudahTersimpan({
    nama: nama && nama !== "Tanpa nama" ? nama : null,
    jam: jamJakarta(draf.disetujuiPada ?? draf.updatedAt),
    tautan,
  });
}

/**
 * Setiap tombol atau teks ya/setujui/tolak dibalas tepat sekali per pesan: kunci kirim memakai
 * ID pesan, sehingga percobaan ulang tidak menggandakan balasan, dan dua ketukan menjadi dua pesan.
 */
const aksiDraf: NonNullable<PenanganPesan["aksi_draf"]> = async (kelompok, { aksi, draftId }) => {
  const { accountId, pesan: [pesan] } = kelompok;
  const kunci = `${aksi}:${pesan.id}`;
  if (!kontrakWeb["POST draf/:id/setujui"].parameter.safeParse({ id: draftId }).success) {
    await balas(kelompok, TEKS_KARTU_TIDAK_BERLAKU, kunci);
    return;
  }

  if (aksi === "ubah") {
    const draf = await ambilDrafLama(accountId, draftId);
    const teks = draf?.status === "menunggu"
      ? teksUbah(await buatTautanMasuk(accountId, { tujuan: `/cek/${draftId}` }))
      : await teksKartuLama(accountId, draf, aksi);
    await balas(kelompok, teks, kunci);
    return;
  }

  // Tombol dari kartu lama (wamid konteks berbeda dari kartu terbaru) tidak memutuskan draf.
  const konteks = konteksTombol(pesan);
  if (konteks) {
    const kartu = await kueriAkun(accountId).draf.findOne({
      where: { id: draftId, status: "menunggu" }, attributes: ["kartuWaId"],
    });
    const terbaru = kartu?.getDataValue("kartuWaId");
    if (terbaru && terbaru !== konteks) {
      await balas(kelompok, TEKS_KARTU_DIPERBARUI, kunci);
      await kirimUlangKartu(kelompok, draftId);
      return;
    }
  }

  const hasil = await putuskanDraf({ accountId, draftId, aksi, pesanId: pesan.id });
  if (hasil.status === "belum_lengkap") await balas(kelompok, hasil.pesan, kunci);
  else if (hasil.status === "ditolak" && hasil.balas) await balas(kelompok, TEKS_TOLAK, kunci);
  else if (hasil.status === "disetujui" && hasil.balas) {
    await balas(kelompok, await konfirmasi(accountId, draftId, hasil.orderId), kunci);
  } else {
    // Kartu sudah diputus oleh pesan lain, digantikan, atau tidak ada.
    const draf = hasil.status === "tidak_ada" ? null : await ambilDrafLama(accountId, draftId);
    await balas(kelompok, await teksKartuLama(accountId, draf, aksi), kunci);
  }
};

/**
 * Pesan yang memanggil AI dicek dulu terhadap batas per jam. Bila tercapai, pesan ditandai
 * gagal tanpa percobaan ulang lalu pemilik dibalas sekali; AI tidak dipanggil.
 */
async function denganBatasAi(kelompok: KelompokPesan, buat: () => Promise<unknown>) {
  // Pesan yang sudah tertaut draf hanya mengulang kirim kartu, tanpa AI.
  if (kelompok.pesan[0]?.draftId) {
    await buat();
    return;
  }
  const kueri = kueriAkun(kelompok.accountId);
  if (!(await batasAiTercapai(kueri))) {
    await buat();
    return;
  }
  await tandaiPesanKenaBatas(kueri, kelompok.pesan.map(({ id }) => id));
  await balas(kelompok, TEKS_BATAS_PEMAKAIAN, `batas-ai:${kelompok.pesan[0].id}`);
}

export const penanganWhatsApp: PenanganPesan = {
  jenis_tidak_didukung: (kelompok) => balas(kelompok, TEKS_FORMAT_PESAN, `format-pesan:${kelompok.pesan[0].id}`),
  draf_baru: (kelompok) => denganBatasAi(kelompok, () => buatDrafDariWhatsApp(kelompok)),
  jawaban_draf: (kelompok, { draftId }) =>
    denganBatasAi(kelompok, () => buatDrafDariWhatsApp(kelompok, new Date(), draftId)),
  aksi_draf: aksiDraf,
  hari_ini: async (kelompok) => {
    const { tanggal, jadwal } = await ambilHariIni(kelompok.accountId);
    await balas(kelompok, teksHariIni(tanggal, jadwal), `hari-ini:${kelompok.pesan[0].id}`);
  },
  tautan_masuk: async (kelompok) => {
    const tautan = await buatTautanMasuk(kelompok.accountId);
    await balas(kelompok, `Lihat jadwal: ${tautan}`, `tautan-masuk:${kelompok.pesan[0].id}`);
  },
};
