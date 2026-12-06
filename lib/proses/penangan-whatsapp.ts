import { kontrakWeb } from "@/lib/kontrak";
import { ambilMenuDraf } from "@/lib/layanan/konteks-draf";
import { cariMenu } from "@/lib/periksa/perubahan";
import { getDb, kueriAkun } from "@/lib/db";
import { batasAiTercapai, tandaiPesanKenaBatas } from "@/lib/layanan/batas-ai";
import { ambilHariIni } from "@/lib/layanan/hari-ini";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import { konteksTombol, tandaiPesanSelesai, type KelompokPesan, type PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import {
  buatKlienWa, TEKS_GAGAL_BACA, TEKS_KARTU_DIPERBARUI, TEKS_WA_BATAS_PEMAKAIAN, TEKS_WA_KARTU_TIDAK_BERLAKU,
  teksDibatalkan, teksDitolak, teksHariIni, teksTersimpan, teksTersimpanBayar, teksTersimpanUbah, teksUbah, tidakDiproses,
} from "@/lib/wa";
import { teksTautanMasuk } from "@/lib/wa/teks-jawab";
import { ambilDrafLama, teksKartuLama, teksUsahaTersimpan } from "./balasan-draf";
import { buatDrafDariWhatsApp, kirimUlangKartu, siapkanBacaan, unduhLampiran } from "./buat-draf";
import { buatAntrean, pemrosesanParalel } from "./paralel";
import { pilahKelompok } from "./pilah-kelompok";
import { TEKS_FORMAT_PESAN, TEKS_PERIKSA_KARTU_TERBARU, TEKS_PUTUSAN_DITUNDA, teksKartuAmbigu } from "@/lib/wa/teks";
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

type MenuKatalog = Awaited<ReturnType<typeof ambilMenuDraf>>;

/** Satuan dari daftar menu (termasuk yang nonaktif); menu di luar daftar dihitung box. */
function denganSatuan<T extends { menuItemId?: string | null; namaMenu: string }>(item: T[], menu: MenuKatalog) {
  return item.map((satu) => ({
    ...satu, satuan: (menu.find((m) => satu.menuItemId && m.id === satu.menuItemId) ?? cariMenu(satu.namaMenu, menu))?.satuan ?? "box",
  }));
}

async function konfirmasi(accountId: string, draftId: string, orderId: string, kunciTautan: string) {
  const kueri = kueriAkun(accountId);
  const pesanan = await kueri.pesanan.findOne({
    where: { id: orderId }, attributes: ["id", "tanggalKirim", "namaTampil"],
  });
  if (!pesanan) throw new Error("Pesanan tersimpan tidak ditemukan.");
  const draf = await kueri.draf.findOne({ where: { id: draftId }, attributes: ["jenis", "data"] });
  const jenis = draf?.getDataValue("jenis");
  // Token diturunkan dari ID pesan: percobaan ulang menghasilkan tautan dan isi pesan yang sama.
  const tautan = () => buatTautanMasuk(accountId, { tujuan: `/pesanan/${orderId}`, kunci: kunciTautan });
  // Sisa dan total dihitung layanan yang sama dengan halaman pesanan.
  const ringkasPesanan = async () => {
    const ringkas = await ringkasSatu(accountId, orderId, getDb());
    const nama = ringkas.namaTampil === "Tanpa nama" ? null : ringkas.namaTampil;
    return { ringkas, nama };
  };
  if (jenis === "selesai") {
    const { ringkas, nama } = await ringkasPesanan();
    return { pemilik: teksSelesaiTersimpan({ nama, sisa: ringkas.sisa, tautan: await tautan() }), pelanggan: null };
  }
  if (jenis === "ubah" || jenis === "batal" || jenis === "info_bayar") {
    const { ringkas, nama } = await ringkasPesanan();
    const menu = await ambilMenuDraf(kueri);
    const item = denganSatuan(ringkas.item, menu);
    if (jenis === "batal") {
      const pemilik = teksDibatalkan({
        nama, tanggalKirim: ringkas.tanggalKirim, item, dibayar: ringkas.dibayar, tautan: await tautan(),
      });
      return { pemilik, pelanggan: null };
    }
    if (jenis === "info_bayar") {
      const bayar = await kueri.pembayaran.findOne({ where: { draftId }, attributes: ["jumlah"] });
      const jumlah = bayar?.getDataValue("jumlah") ?? draf?.getDataValue("data").bayar.nominal ?? 0;
      return { pemilik: teksTersimpanBayar({ nama, jumlah, sisa: ringkas.sisa, tautan: await tautan() }), pelanggan: null };
    }
    // Perubahan: hanya menu yang disebut kartu, ditambah jam dan alamat bila kartu mengubahnya.
    const data = draf?.getDataValue("data");
    const kunciMenu = (nama: string) => (cariMenu(nama, menu)?.nama ?? nama).toLowerCase();
    const disebut = new Set((data?.item ?? []).flatMap((i) => (i.menu ?? i.teks ? [kunciMenu((i.menu ?? i.teks)!)] : [])));
    const berubah = item.filter((satu) => disebut.has(kunciMenu(satu.namaMenu)));
    const pemilik = teksTersimpanUbah({
      nama, tanggalKirim: ringkas.tanggalKirim, item: berubah.length ? berubah : item,
      bayar: { total: ringkas.total, sisa: ringkas.sisa, statusBayar: ringkas.statusBayar }, tautan: await tautan(),
      jam: data?.kirim.jam || data?.kirim.bagian_hari ? ringkas.jamKirim : null, alamat: data?.kirim.alamat ? ringkas.alamat : null,
    });
    return { pemilik, pelanggan: null };
  }
  const tanggalKirim = pesanan.getDataValue("tanggalKirim");
  const { jadwal } = await ambilHariIni(accountId, tanggalKirim);
  const tersimpan = jadwal.find((satu) => satu.id === orderId);
  const menu = jadwal.length ? await ambilMenuDraf(kueri) : [];
  return teksTersimpan({
    tanggalKirim,
    jumlahPesanan: jadwal.length,
    itemHarian: denganSatuan(jadwal.flatMap((satu) => satu.item), menu),
    pesanan: tersimpan
      ? {
        nama: tersimpan.namaTampil === "Tanpa nama" ? null : tersimpan.namaTampil,
        item: denganSatuan(tersimpan.item, menu),
        bayar: { total: tersimpan.total, sisa: tersimpan.sisa, statusBayar: tersimpan.statusBayar },
      }
      : null,
    untukPelanggan: jenis === "pesanan_baru",
    tautan: await tautan(),
  });
}

/** Nama pelanggan pada draf yang ditolak, bila terbukti dari pesan. Null bila tidak ada atau ditandai program. */
async function namaDrafDitolak(accountId: string, draftId: string) {
  const kueri = kueriAkun(accountId);
  const draf = await kueri.draf.findOne({ where: { id: draftId }, attributes: ["data", "pemeriksaan", "orderId"] });
  if (!draf) return null;
  const { data, pemeriksaan, orderId } = draf.get({ plain: true });
  if (data.pelanggan.nama && !pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus)) return data.pelanggan.nama;
  if (!orderId) return null;
  const pesanan = await kueri.pesanan.findOne({ where: { id: orderId }, attributes: ["namaTampil"] });
  const nama = pesanan?.getDataValue("namaTampil");
  return nama && nama !== "Tanpa nama" ? nama : null;
}

/**
 * Setiap tombol, teks, atau suara ya/setujui/tolak dibalas tepat sekali per pesan: kunci kirim memakai
 * ID pesan, sehingga percobaan ulang tidak menggandakan balasan, dan dua ketukan menjadi dua pesan.
 * Teks untuk pelanggan dikirim lebih dulu dengan kuncinya sendiri, lalu konfirmasi pemilik.
 */
const aksiDraf: NonNullable<PenanganPesan["aksi_draf"]> = async (kelompok, { aksi, draftId }) => {
  const { accountId, pesan: [pesan] } = kelompok;
  const kunci = `${aksi}:${pesan.id}`;
  if (!kontrakWeb["POST draf/:id/setujui"].parameter.safeParse({ id: draftId }).success) {
    await balas(kelompok, TEKS_WA_KARTU_TIDAK_BERLAKU, kunci);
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

  // "ya"/"tolak" yang membalas (geser) satu kartu diperlakukan seperti tombol pada kartu itu:
  // kartu versi lama tidak menyetujui isi yang sudah berubah.
  const konteksKartu = konteksTombol(pesan)
    ?? (pesan.drafKonteks?.id === draftId ? pesan.konteksWaId ?? null : null);
  const hasil = await putuskanDraf({ accountId, draftId, aksi, pesanId: pesan.id,
    ...(konteksKartu ? { konteksKartu } : {}), ...(pesan.tipe !== "tombol" && !konteksKartu ? { dariTeks: true } : {}),
  });
  if (hasil.status === "kartu_basi" || hasil.status === "kartu_belum_dilihat") {
    await balas(kelompok, hasil.status === "kartu_basi" ? TEKS_KARTU_DIPERBARUI : TEKS_PERIKSA_KARTU_TERBARU, kunci);
    await kirimUlangKartu(kelompok, draftId);
    return;
  }

  if (hasil.status === "belum_lengkap") await balas(kelompok, tidakDiproses("Belum bisa disimpan", hasil.pesan), kunci);
  else if (hasil.status === "ditolak" && hasil.balas) {
    const teks = hasil.jenisUsaha ? teksDitolak({ usaha: true }) : teksDitolak({ nama: await namaDrafDitolak(accountId, draftId) });
    await balas(kelompok, teks, kunci);
  }
  else if (hasil.status === "disetujui" && hasil.balas) {
    if (hasil.orderId === null) {
      await balas(kelompok, await teksUsahaTersimpan(accountId, hasil.jenisUsaha), kunci);
      return;
    }
    const { pemilik, pelanggan } = await konfirmasi(accountId, draftId, hasil.orderId, kunci);
    // Teks pelanggan tidak berisi tautan dan tidak berubah antar percobaan, jadi dikirim lebih dulu dengan
    // kuncinya sendiri: percobaan ulang setelah salah satu pesan gagal tidak pernah menggandakannya.
    if (pelanggan) await balas(kelompok, pelanggan, `${aksi}-pelanggan:${pesan.id}`);
    await balas(kelompok, pemilik, kunci);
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
  await tolakKarenaBatas(kelompok);
}

/** Batas tercapai: pesan ditandai gagal tanpa percobaan ulang lalu pemilik dibalas sekali; AI tidak dipanggil. */
async function tolakKarenaBatas(kelompok: KelompokPesan) {
  await tandaiPesanKenaBatas(kueriAkun(kelompok.accountId), kelompok.pesan.map(({ id }) => id));
  await balas(kelompok, TEKS_WA_BATAS_PEMAKAIAN, `batas-ai:${kelompok.pesan[0].id}`);
}

/** Suara satu kata atas kartu aktif baru terbaca setelah AI; putusannya lewat jalur yang sama dengan teks. */
async function buatDanPutuskan(kelompok: KelompokPesan, draftAktifId?: string) {
  const aksi = await buatDrafDariWhatsApp(kelompok, new Date(), draftAktifId);
  if (!aksi) return;
  const id = kelompok.pesan[0].id;
  // Suara yang datang setelah pesan baru, atau saat beberapa kartu menunggu, tidak menunjuk kartu mana.
  if (aksi.ditunda) await balas(kelompok, TEKS_PUTUSAN_DITUNDA, `putusan-ditunda:${id}`);
  // Pesan yang sudah tertaut draf adalah percobaan ulang putusan: balasannya tetap diulang.
  // Suara yang membalas (geser) satu kartu menunjuk kartu itu, jadi tidak ambigu.
  else if ((kelompok.drafAktif?.jumlahMenunggu ?? 1) > 1 && !kelompok.pesan[0].draftId
    && kelompok.pesan[0].drafKonteks?.status !== "menunggu") {
    await balas(kelompok, teksKartuAmbigu(kelompok.drafAktif!.jumlahMenunggu!), `aksi-ambigu:${id}`);
  } else await aksiDraf(kelompok, { jenis: "aksi_draf", aksi: aksi.aksi, draftId: aksi.draftId });
}

/** Sebagian sub-kelompok gagal. Yang berhasil sudah ditutup; penyapu hanya mengulang yang gagal. */
export class GagalSebagian extends Error {
  constructor(readonly gagal: { pesan: PesanDiklaim[]; galat: unknown }[]) {
    super(`${gagal.length} bagian pesan belum berhasil diproses.`);
  }
}

/**
 * Koreksi atas kartu yang sama (rute jawaban_draf): berurutan menurut pesan masuk. Begitu satu sub-kelompok
 * gagal, sisanya tidak disentuh dan menunggu percobaan ulang bersama yang gagal, supaya koreksi lama
 * tidak pernah menimpa koreksi yang lebih baru.
 */
async function buatBerurutan(kelompok: KelompokPesan, bagian: PesanDiklaim[][], draftAktifId: string) {
  for (const [urutan, pesan] of bagian.entries()) {
    const sub = { ...kelompok, pesan };
    try {
      // Batas pemakaian AI dicek lagi untuk tiap kelompok; kelompok pertama sudah dicek pemanggil.
      if (urutan === 0) await buatDanPutuskan(sub, draftAktifId);
      else await denganBatasAi(sub, () => buatDanPutuskan(sub, draftAktifId));
    } catch (galat) {
      throw new GagalSebagian([{ pesan: bagian.slice(urutan).flat(), galat }]);
    }
    // Ditutup per kelompok: bila kelompok berikutnya gagal, yang ini tidak diproses atau dibalas ulang.
    await tandaiPesanSelesai(kelompok.accountId, pesan.map(({ id }) => id));
  }
}

/**
 * Pesanan baru yang saling bebas (rute draf_baru): bacaan AI, bagian yang lambat, berjalan bersamaan
 * (paling banyak pemrosesanParalel()). Menyimpan draf, mengirim kartu, dan menutup pesan tetap berurutan
 * menurut pesan masuk, jadi kartu tiba urut dan transaksi simpan tidak berebut kunci akun. Satu
 * sub-kelompok yang gagal tidak menghentikan yang lain: yang berhasil langsung ditutup, yang gagal
 * diulang penyapu dengan kunci idempoten dari pesan pertamanya.
 */
async function buatBersamaan(kelompok: KelompokPesan, bagian: PesanDiklaim[][]) {
  const antre = buatAntrean(pemrosesanParalel());
  const disiapkan = bagian.map((pesan, urutan) => {
    const sub = { ...kelompok, pesan };
    const janji = antre(async () => {
      // Kelompok pertama sudah dicek pemanggil; yang lain dicek sebelum AI dipanggil.
      const boleh = urutan === 0 || !(await batasAiTercapai(kueriAkun(kelompok.accountId)));
      if (boleh) await siapkanBacaan(sub);
      return boleh;
    });
    // Galat diambil saat gilirannya di bawah; ini hanya mencegah peringatan janji tak tertangani.
    janji.catch(() => undefined);
    return { sub, janji };
  });

  const gagal: GagalSebagian["gagal"] = [];
  for (const { sub, janji } of disiapkan) {
    try {
      if (await janji) await buatDanPutuskan(sub);
      else await tolakKarenaBatas(sub);
      await tandaiPesanSelesai(kelompok.accountId, sub.pesan.map(({ id }) => id));
    } catch (galat) {
      gagal.push({ pesan: sub.pesan, galat });
    }
  }
  if (gagal.length) throw new GagalSebagian(gagal);
}

/** Pesan dalam satu jendela dipilah per urusan dulu; tiap kelompok mendapat kartunya sendiri. */
async function buatPerUrusan(kelompok: KelompokPesan, draftAktifId?: string) {
  const bagian = await pilahKelompok(kelompok, unduhLampiran);
  if (bagian.length === 1) return buatDanPutuskan(kelompok, draftAktifId);
  return draftAktifId ? buatBerurutan(kelompok, bagian, draftAktifId) : buatBersamaan(kelompok, bagian);
}

/** Balasan cadangan setelah percobaan terakhir: satu per sub-kelompok yang gagal, bukan untuk yang sudah berhasil. */
async function balasGagalTerakhir(kelompok: KelompokPesan, galat: unknown) {
  const daftar = galat instanceof GagalSebagian ? galat.gagal : [{ pesan: kelompok.pesan, galat }];
  let galatKirim: unknown;
  for (const satu of daftar) {
    const sub = { ...kelompok, pesan: satu.pesan };
    try {
      if (satu.galat instanceof GagalJawabTanya) await balasGagalJawab(sub);
      else await balas(sub, TEKS_GAGAL_BACA, `gagal-pesan:${satu.pesan[0].id}`);
    } catch (g) {
      galatKirim ??= g;
    }
  }
  if (galatKirim) throw galatKirim;
}

export const penanganWhatsApp: PenanganPesan = {
  gagal_terakhir: balasGagalTerakhir,
  jenis_tidak_didukung: (kelompok) => balas(kelompok, TEKS_FORMAT_PESAN, `format-pesan:${kelompok.pesan[0].id}`),
  draf_baru: (kelompok) => denganBatasAi(kelompok, () => buatPerUrusan(kelompok)),
  jawaban_draf: (kelompok, { draftId }) => denganBatasAi(kelompok, () => buatPerUrusan(kelompok, draftId)),
  aksi_draf: aksiDraf,
  aksi_ambigu: (kelompok, { jumlah }) => balas(kelompok, teksKartuAmbigu(jumlah), `aksi-ambigu:${kelompok.pesan[0].id}`),
  putusan_ditunda: (kelompok) => balas(kelompok, TEKS_PUTUSAN_DITUNDA, `putusan-ditunda:${kelompok.pesan[0].id}`),
  hari_ini: async (kelompok) => {
    const { tanggal, jadwal } = await ambilHariIni(kelompok.accountId);
    const menu = jadwal.length ? await ambilMenuDraf(kueriAkun(kelompok.accountId)) : [];
    const denganSatuanJadwal = jadwal.map((satu) => ({ ...satu, item: denganSatuan(satu.item, menu) }));
    await balas(kelompok, teksHariIni(tanggal, denganSatuanJadwal), `hari-ini:${kelompok.pesan[0].id}`);
  },
  tautan_masuk: async (kelompok) => {
    const tautan = await buatTautanMasuk(kelompok.accountId);
    await balas(kelompok, teksTautanMasuk(tautan), `tautan-masuk:${kelompok.pesan[0].id}`);
  },
};
