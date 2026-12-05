import { kontrakWeb, type PesananRingkas } from "@/lib/kontrak";
import { ambilMenuDraf } from "@/lib/layanan/konteks-draf";
import { cariMenu } from "@/lib/periksa/perubahan";
import { getDb, kueriAkun } from "@/lib/db";
import { batasAiTercapai, tandaiPesanKenaBatas } from "@/lib/layanan/batas-ai";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import { konteksTombol, type KelompokPesan } from "@/lib/layanan/pesan-masuk";
import {
  buatKlienWa, TEKS_BATAS_PEMAKAIAN, TEKS_GAGAL_BACA, TEKS_KARTU_DIPERBARUI, TEKS_KARTU_TIDAK_BERLAKU, TEKS_TOLAK,
  teksHariIni, teksTersimpan, teksUbah,
} from "@/lib/wa";
import { ambilDrafLama, teksKartuLama, teksUsahaTersimpan } from "./balasan-draf";
import { buatDrafDariWhatsApp, kirimUlangKartu } from "./buat-draf";
import { TEKS_FORMAT_PESAN, TEKS_PERIKSA_KARTU_TERBARU, TEKS_PUTUSAN_DITUNDA } from "@/lib/wa/teks";
import { putuskanDraf } from "./setujui";
import { teksSelesaiTersimpan } from "@/lib/wa/teks-selesai";
import { ringkasSatu } from "@/lib/layanan/pembayaran";
import type { PenanganPesan } from "./penyapu";
import { GagalJawabTanya, balasGagalJawab } from "./jawab-tanya";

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
  const draf = await kueri.draf.findOne({ where: { id: draftId }, attributes: ["jenis"] });
  const tautan = () => buatTautanMasuk(accountId, { tujuan: `/pesanan/${orderId}` });
  if (draf?.getDataValue("jenis") === "selesai") {
    // Sisa dihitung layanan yang sama dengan halaman pesanan.
    const ringkas = await ringkasSatu(accountId, orderId, getDb());
    const nama = ringkas.namaTampil === "Tanpa nama" ? null : ringkas.namaTampil;
    return { pemilik: teksSelesaiTersimpan({ nama, sisa: ringkas.sisa, tautan: await tautan() }), pelanggan: null };
  }
  const tanggalKirim = pesanan.getDataValue("tanggalKirim");
  const { jadwal } = await ambilHariIni(accountId, tanggalKirim);
  // Satuan dari daftar menu (termasuk yang nonaktif); menu di luar daftar dihitung box.
  const menu = jadwal.length ? await ambilMenuDraf(kueri) : [];
  const denganSatuan = (item: PesananRingkas["item"]) => item.map(({ menuItemId, namaMenu, jumlah }) => ({
    namaMenu, jumlah,
    satuan: (menu.find((m) => menuItemId && m.id === menuItemId) ?? cariMenu(namaMenu, menu))?.satuan ?? "box",
  }));
  const tersimpan = jadwal.find((satu) => satu.id === orderId);
  return teksTersimpan({
    tanggalKirim,
    jumlahPesanan: jadwal.length,
    itemHarian: denganSatuan(jadwal.flatMap((satu) => satu.item)),
    pesanan: tersimpan
      ? { nama: tersimpan.namaTampil === "Tanpa nama" ? null : tersimpan.namaTampil, item: denganSatuan(tersimpan.item) }
      : null,
    untukPelanggan: draf?.getDataValue("jenis") === "pesanan_baru",
    tautan: await tautan(),
  });
}

/**
 * Setiap tombol, teks, atau suara ya/setujui/tolak dibalas tepat sekali per pesan: kunci kirim memakai
 * ID pesan, sehingga percobaan ulang tidak menggandakan balasan, dan dua ketukan menjadi dua pesan.
 * Teks untuk pelanggan dikirim sebagai pesan kedua dengan kuncinya sendiri.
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

  const konteksKartu = konteksTombol(pesan);
  const hasil = await putuskanDraf({ accountId, draftId, aksi, pesanId: pesan.id,
    ...(konteksKartu ? { konteksKartu } : {}), ...(pesan.tipe !== "tombol" ? { dariTeks: true } : {}),
  });
  if (hasil.status === "kartu_basi" || hasil.status === "kartu_belum_dilihat") {
    await balas(kelompok, hasil.status === "kartu_basi" ? TEKS_KARTU_DIPERBARUI : TEKS_PERIKSA_KARTU_TERBARU, kunci);
    await kirimUlangKartu(kelompok, draftId);
    return;
  }

  if (hasil.status === "belum_lengkap") await balas(kelompok, hasil.pesan, kunci);
  else if (hasil.status === "ditolak" && hasil.balas) {
    await balas(kelompok, hasil.jenisUsaha ? "Perubahan ditolak." : TEKS_TOLAK, kunci);
  }
  else if (hasil.status === "disetujui" && hasil.balas) {
    if (hasil.orderId === null) {
      await balas(kelompok, await teksUsahaTersimpan(accountId, hasil.jenisUsaha), kunci);
      return;
    }
    const { pemilik, pelanggan } = await konfirmasi(accountId, draftId, hasil.orderId);
    await balas(kelompok, pemilik, kunci);
    if (pelanggan) await balas(kelompok, pelanggan, `${aksi}-pelanggan:${pesan.id}`);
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

/** Suara satu kata atas kartu aktif baru terbaca setelah AI; putusannya lewat jalur yang sama dengan teks. */
async function buatDanPutuskan(kelompok: KelompokPesan, draftAktifId?: string) {
  const aksi = await buatDrafDariWhatsApp(kelompok, new Date(), draftAktifId);
  if (aksi) await aksiDraf(kelompok, { jenis: "aksi_draf", aksi: aksi.aksi, draftId: aksi.draftId });
}

export const penanganWhatsApp: PenanganPesan = {
  gagal_terakhir: (kelompok, galat) => galat instanceof GagalJawabTanya
    ? balasGagalJawab(kelompok) : balas(kelompok, TEKS_GAGAL_BACA, `gagal-pesan:${kelompok.pesan[0].id}`),
  jenis_tidak_didukung: (kelompok) => balas(kelompok, TEKS_FORMAT_PESAN, `format-pesan:${kelompok.pesan[0].id}`),
  draf_baru: (kelompok) => denganBatasAi(kelompok, () => buatDanPutuskan(kelompok)),
  jawaban_draf: (kelompok, { draftId }) => denganBatasAi(kelompok, () => buatDanPutuskan(kelompok, draftId)),
  aksi_draf: aksiDraf,
  putusan_ditunda: (kelompok) => balas(kelompok, TEKS_PUTUSAN_DITUNDA, `putusan-ditunda:${kelompok.pesan[0].id}`),
  hari_ini: async (kelompok) => {
    const { tanggal, jadwal } = await ambilHariIni(kelompok.accountId);
    await balas(kelompok, teksHariIni(tanggal, jadwal), `hari-ini:${kelompok.pesan[0].id}`);
  },
  tautan_masuk: async (kelompok) => {
    const tautan = await buatTautanMasuk(kelompok.accountId);
    await balas(kelompok, `Lihat jadwal: ${tautan}`, `tautan-masuk:${kelompok.pesan[0].id}`);
  },
};
