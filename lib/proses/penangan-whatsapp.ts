import { kontrakWeb } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { batasAiTercapai, tandaiPesanKenaBatas } from "@/lib/layanan/batas-ai";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import type { KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { buatKlienKirimdev, konfigurasiDariLingkungan, TEKS_BATAS_PEMAKAIAN, TEKS_TOLAK, teksHariIni, teksTersimpan, teksUbah } from "@/lib/wa";
import { buatDrafDariWhatsApp } from "./buat-draf";
import { putuskanDraf } from "./setujui";
import type { PenanganPesan } from "./penyapu";

async function balas(kelompok: KelompokPesan, teks: string, kunci: string) {
  const klien = buatKlienKirimdev(konfigurasiDariLingkungan());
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
    tautan: await buatTautanMasuk(accountId),
  });
}

const aksiDraf: NonNullable<PenanganPesan["aksi_draf"]> = async (kelompok, { aksi, draftId }) => {
  if (!kontrakWeb["POST draf/:id/setujui"].parameter.safeParse({ id: draftId }).success) return;
  const { accountId, pesan: [pesan] } = kelompok;
  const kunci = `${aksi}:${pesan.id}`;

  if (aksi === "ubah") {
    const draf = await kueriAkun(accountId).draf.findOne({
      where: { id: draftId, status: "menunggu" }, attributes: ["id"],
    });
    if (draf) await balas(kelompok, teksUbah(await buatTautanMasuk(accountId)), kunci);
    return;
  }

  const hasil = await putuskanDraf({ accountId, draftId, aksi, pesanId: pesan.id });
  if (hasil.status === "belum_lengkap") await balas(kelompok, hasil.pesan, kunci);
  if (hasil.status === "ditolak" && hasil.balas) await balas(kelompok, TEKS_TOLAK, kunci);
  if (hasil.status === "disetujui" && hasil.balas) {
    await balas(kelompok, await konfirmasi(accountId, draftId, hasil.orderId), kunci);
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
