import { Op, type Attributes, type Transaction } from "sequelize";
import type { Draft, Order } from "@/db/models";
import { jenisDrafUsaha, type JenisDraf, type JenisDrafUsaha } from "@/lib/kontrak";
import { getDb, kueriAkun } from "@/lib/db";
import {
  ambilMenuDraf, ambilPesanDraf, HARI_MUNDUR_SELESAI, sumberDraf, tanggalMundur, teksPesanDraf,
} from "@/lib/layanan/konteks-draf";
import { ALASAN_TOLAK_PESANAN_BATAL, teksTotalKurang } from "@/lib/layanan/pesanan";
import { tulisPerubahanPesanan } from "@/lib/layanan/pembayaran";
import { TEKS_KARTU_TIDAK_BERLAKU, TEKS_TANPA_PERUBAHAN } from "@/lib/wa/teks";
import {
  cariMenu, samakan, saranJam, syaratSetujui, tanggalJakarta, tanyaSebelumSetujui, terapkanPerubahan, totalItem,
  type MenuAktif,
} from "@/lib/periksa";
import {
  gabungItem, hargaBentrok, itemSama, lengkapiId, menuDuaHarga, menuUntukDraf, PESAN_MENU_NONAKTIF, sebutanMenu, tanyaMenu, teksHargaBentrok,
  versiMenuDraf,
} from "@/lib/periksa/perubahan";
import { hargaPesanSah } from "@/lib/periksa/angka";
import { KOLOM_ANGKA_BELUM_DIPAKAI, pesanAngkaBelumDipakai } from "@/lib/periksa/batas";
import { rencanaBayarDraf } from "@/lib/periksa/rencana-bayar";
import { itemMenuLain, namaMenuLain, tanyaHargaMenuLain } from "@/lib/periksa/menu-lain";
import { cariAtauBuatPelanggan } from "@/lib/layanan/pelanggan";
import { tanggalLewat } from "@/lib/periksa/tanggal";
import { drafMasihBaru } from "./pemilah";
import { GalatPersetujuanUsaha, setujuiDataUsaha } from "./setujui-data-usaha";
import { setujuiSelesai } from "./setujui-selesai";
import { KETERANGAN_SELESAI } from "@/lib/layanan/pesanan-selesai";

type HasilPutusan =
  | { status: "disetujui"; orderId: string; balas: boolean }
  | { status: "disetujui"; orderId: null; jenisUsaha: JenisDrafUsaha; balas: boolean }
  | { status: "ditolak"; balas: boolean; jenisUsaha?: JenisDrafUsaha }
  | { status: "tidak_ada" | "sudah_diputus" | "kartu_basi" | "kartu_belum_dilihat" }
  | { status: "belum_lengkap"; pesan: string };

type MasukanPutusan = {
  accountId: string;
  draftId: string;
  pesanId?: string;
  konteksKartu?: string | null;
  dariTeks?: boolean;
  sekarang?: Date;
} & ({ aksi: "setujui"; angkaDiperiksa?: string; versiMenu?: string } | { aksi: "tolak"; alasan?: string });

type Konteks = {
  kueri: ReturnType<typeof kueriAkun>;
  draf: Attributes<Draft> & { jenis: Exclude<JenisDraf, JenisDrafUsaha> };
  transaction: Transaction;
  sekarang: Date;
  katalog: MenuAktif[];
};

type ItemSimpan = { menuItemId: string | null; namaMenu: string; jumlah: number; hargaSatuan: number };
const MAKS_INTEGER = 2_147_483_647;
const KETERANGAN: Record<Konteks["draf"]["jenis"], string> = {
  pesanan_baru: "Pesanan dicatat.",
  ubah: "Pesanan diubah.",
  batal: "Pesanan dibatalkan.",
  info_bayar: "Pembayaran dicatat.",
  selesai: KETERANGAN_SELESAI,
};

const TEKS_ITEM_KOSONG = "Perubahan ini menghapus semua menu, jadi tidak disimpan. Bila pesanan batal, kirim pesan batal.";
const belumLengkap = (pesan: string): HasilPutusan => ({ status: "belum_lengkap", pesan });

function jumlahSah(item: ItemSimpan[], total: number) {
  return Number.isInteger(total) && total >= 0 && total <= MAKS_INTEGER
    && item.every(({ jumlah }) => Number.isInteger(jumlah) && jumlah > 0 && jumlah <= MAKS_INTEGER);
}

async function catatPembayaran(konteks: Konteks, orderId: string, jumlah: number) {
  const { kueri, draf, sekarang, transaction } = konteks;
  if (jumlah <= 0) return;
  await kueri.pembayaran.create({
    orderId, draftId: draf.id, jumlah, tanggal: tanggalJakarta(sekarang), cara: null, catatan: null,
  }, { transaction });
}


export type Perubahan = {
  orderId: string;
  jenis: "dibuat" | "ubah" | "batal" | "bayar";
  sebelum: Record<string, unknown> | null;
  sesudah: Record<string, unknown> | null;
};

async function buatPesanan(konteks: Konteks): Promise<Perubahan | HasilPutusan> {
  const { kueri, draf, transaction, katalog } = konteks;
  const { pelanggan, kirim, bayar } = draf.data;
  const menu = menuUntukDraf(katalog, draf.data);
  const rincian: ItemSimpan[] = [];
  if (!draf.data.item.length) return belumLengkap(tanyaMenu(menu));
  for (const satu of draf.data.item) {
    const cocok = cariMenu(satu.menu, menu) ?? cariMenu(satu.teks, menu);
    if (!cocok) {
      if ((cariMenu(satu.menu, katalog) ?? cariMenu(satu.teks, katalog))?.aktif === false) {
        return belumLengkap(`${PESAN_MENU_NONAKTIF} Pilih menu yang masih bisa dipesan.`);
      }
      // Menu di luar daftar hanya disimpan dengan nama dan harga sah dari pesan, tidak pernah Rp0.
      const lain = itemMenuLain(satu);
      const nama = namaMenuLain(satu);
      if (!lain) return belumLengkap(nama ? tanyaHargaMenuLain(nama) : tanyaMenu(menu));
      if (!satu.jumlah) return belumLengkap(`Isi jumlah ${lain.namaMenu} sebelum menyetujui.`);
      rincian.push({ ...lain, jumlah: satu.jumlah });
      continue;
    }
    const hargaSatuan = satu.harga_satuan ?? cocok.harga;
    if (hargaSatuan <= 0 || (satu.harga_satuan != null && !hargaPesanSah(satu))) return belumLengkap(tanyaMenu(menu));
    if (!satu.jumlah) return belumLengkap(`Isi jumlah ${cocok.nama} sebelum menyetujui.`);
    rincian.push({ menuItemId: cocok.id, namaMenu: cocok.nama, jumlah: satu.jumlah, hargaSatuan });
  }
  // Menu yang sama ditulis dua kali ("Paket A" dan "pkt a") disimpan satu baris.
  const ganda = menuDuaHarga(rincian);
  if (ganda) return belumLengkap(teksHargaBentrok(ganda));
  const item = gabungItem(rincian);
  if (!kirim.tanggal) return belumLengkap("Isi tanggal kirim sebelum menyetujui.");
  const total = totalItem(item);
  const { jumlah } = rencanaBayarDraf(draf.data, total);
  if (!jumlahSah(item, total)) return belumLengkap("Periksa jumlah dan total pesanan.");
  if (jumlah > total || jumlah < 0) return belumLengkap("Periksa nominal pembayaran.");

  const sumber = await ambilPesanDraf(kueri, draf.id, transaction);
  const detail = {
    namaTampil: pelanggan.nama ?? "Tanpa nama",
    tanggalKirim: kirim.tanggal,
    // Jam samar disimpan sebagai saran yang tampil di kartu.
    jamKirim: kirim.jam ?? saranJam(kirim),
    cara: kirim.cara,
    alamat: kirim.alamat,
    total,
  };
  const pesanan = await kueri.pesanan.create({
    ...detail,
    // Pemilik memilih "Pelanggan baru": tidak digabung diam-diam ke pelanggan lama bernama sama.
    customerId: pelanggan.nama ? await cariAtauBuatPelanggan(kueri, pelanggan.nama, transaction, {
      baru: pelanggan.pilihan === "baru", alamat: kirim.alamat,
    }) : null,
    status: "aktif",
    sumber: sumberDraf(sumber),
    kutipan: {
      teksAsli: teksPesanDraf(sumber),
      bukti: [...new Set([pelanggan.bukti, kirim.bukti, bayar.bukti, ...draf.data.item.map((i) => i.bukti)]
        .filter((bukti): bukti is string => Boolean(bukti)))],
    },
    catatan: null,
  }, { transaction });
  const orderId = pesanan.getDataValue("id");
  await kueri.itemPesanan.bulkCreate(item.map((satu) => ({ ...satu, orderId })), { transaction });
  await catatPembayaran(konteks, orderId, jumlah);
  return { orderId, jenis: "dibuat", sebelum: null, sesudah: { ...detail, item } };
}

async function ubahPesanan(konteks: Konteks, pesanan: Attributes<Order>): Promise<Perubahan | HasilPutusan> {
  const { kueri, draf, transaction } = konteks;
  const orderId = pesanan.id;
  const where = { orderId };
  const sebelum: Record<string, unknown> = {};
  const sesudah: Record<string, unknown> = {};
  const ubah: Partial<Attributes<Order>> = {};
  let item: ItemSimpan[] | undefined;
  const { kirim } = draf.data;
  let dibayarLama: number | undefined;
  const ambilDibayar = async () => {
    dibayarLama ??= (await kueri.pembayaran.findAll({ attributes: ["jumlah"], where, transaction }))
      .reduce((total, masuk) => total + masuk.getDataValue("jumlah"), 0);
    return dibayarLama;
  };

  function ganti<K extends keyof Attributes<Order>>(kolom: K, nilai: Attributes<Order>[K] | null) {
    if (nilai === null || nilai === pesanan[kolom] || (kolom === "jamKirim" && nilai === pesanan.jamKirim?.slice(0, 5))) return;
    sebelum[kolom] = pesanan[kolom];
    sesudah[kolom] = nilai;
    ubah[kolom] = nilai;
  }

  if (draf.jenis === "ubah") {
    ganti("tanggalKirim", kirim.tanggal);
    ganti("jamKirim", kirim.jam ?? saranJam(kirim));
    ganti("cara", kirim.cara);
    ganti("alamat", kirim.alamat);
    if (draf.data.item.length) {
      const lama = (await kueri.itemPesanan.findAll({ where, transaction })).map((baris) => {
        const { menuItemId, namaMenu, jumlah, hargaSatuan } = baris.get({ plain: true });
        return { menuItemId, namaMenu, jumlah, hargaSatuan };
      });
      const menu = menuUntukDraf(konteks.katalog, draf.data, lama);
      const idMenu = new Map(lama.map(({ namaMenu, menuItemId }) => [samakan(namaMenu), menuItemId]));
      // Baris ganda menu yang sama dihitung satu, sama dengan yang diterapkan. ID yang kosong
      // dilengkapi dulu agar baris tanpa ID tidak terpisah dari baris senamanya.
      const lengkap = lengkapiId(lama, menu);
      const dasar = gabungItem(lengkap);
      for (const usulan of draf.data.item) {
        const sebutan = sebutanMenu(usulan);
        const dikenal = sebutan ? cariMenu(usulan.menu, menu) || cariMenu(usulan.teks, menu) || idMenu.has(samakan(sebutan))
          : dasar.length === 1;
        if (!dikenal || (usulan.harga_satuan != null && !hargaPesanSah(usulan))) return belumLengkap(tanyaMenu(menu));
        if (usulan.jumlah === null && usulan.selisih === null) {
          return belumLengkap(`Berapa jumlah ${cariMenu(sebutan, menu)?.nama ?? sebutan ?? dasar[0].namaMenu}?`);
        }
      }
      // Baris lama membawa ID-nya sendiri; baris baru mengambil ID dari menu sekarang.
      const denganId = (satu: Omit<ItemSimpan, "menuItemId"> & { menuItemId?: string | null }) => ({
        ...satu,
        menuItemId: satu.menuItemId ?? cariMenu(satu.namaMenu, menu)?.id ?? idMenu.get(samakan(satu.namaMenu)) ?? null,
      });
      const bentrok = menuDuaHarga(lengkap) ?? hargaBentrok(lengkap, draf.data.item, menu);
      if (bentrok) return belumLengkap(teksHargaBentrok(bentrok));
      item = terapkanPerubahan(dasar, draf.data.item, menu).map(denganId);
      const total = totalItem(item);
      if (!item.length) return belumLengkap(TEKS_ITEM_KOSONG);
      // Baris lama tanpa ID (menu di luar daftar) tetap sah selama namanya tercatat di pesanan ini.
      if (item.some(({ menuItemId, namaMenu, hargaSatuan }) => (!menuItemId && !idMenu.has(samakan(namaMenu))) || hargaSatuan <= 0)) {
        return belumLengkap(tanyaMenu(menu));
      }
      if (!jumlahSah(item, total)) return belumLengkap("Periksa jumlah dan total pesanan.");
      if (total < await ambilDibayar()) return belumLengkap(teksTotalKurang(total, await ambilDibayar()));
      if (itemSama(item, dasar)) {
        item = undefined;
      } else {
        sebelum.item = lama;
        sesudah.item = item;
        ganti("total", total);
      }
    }
  } else if (draf.jenis === "batal") {
    ganti("status", "batal");
  }

  let jumlah = 0;
  let catatanBayar: string | undefined;
  if (draf.jenis === "info_bayar" || (draf.jenis === "ubah" && (draf.data.bayar.status || draf.data.bayar.nominal !== null))) {
    const dibayar = await ambilDibayar();
    const total = ubah.total ?? pesanan.total;
    const rencana = rencanaBayarDraf(draf.data, total, dibayar);
    jumlah = rencana.jumlah;
    catatanBayar = rencana.peringatan ?? rencana.catatan;
    if (jumlah + dibayar > total || jumlah < 0 || (draf.jenis === "info_bayar" && jumlah === 0)) {
      return belumLengkap("Periksa nominal dan sisa pembayaran.");
    }
    if (jumlah > 0) {
      sebelum.dibayar = dibayar;
      sesudah.dibayar = dibayar + jumlah;
    }
  }
  if (draf.jenis === "ubah" && Object.keys(sesudah).length === 0) {
    return belumLengkap(catatanBayar ?? TEKS_TANPA_PERUBAHAN);
  }

  // Versi pesanan juga harus maju untuk perubahan item dengan total sama dan pembayaran saja.
  await tulisPerubahanPesanan(kueri, pesanan, ubah, transaction);
  if (item) {
    await kueri.itemPesanan.destroy({ where, transaction });
    if (item.length) await kueri.itemPesanan.bulkCreate(item.map((satu) => ({ ...satu, orderId })), { transaction });
  }
  await catatPembayaran(konteks, orderId, jumlah);
  const jenis = draf.jenis === "batal" ? "batal" : draf.jenis === "info_bayar" ? "bayar" : "ubah";
  return { orderId, jenis, sebelum, sesudah };
}

/** Benar bila perubahan pesanan sejak kartu dibuat hanya penandaan selesai (isi dan pembayaran tetap). */
async function hanyaDitandaiSelesai(kueri: Konteks["kueri"], orderId: string, sejak: Date, transaction: Transaction) {
  const riwayat = await kueri.riwayatPesanan.findAll({
    attributes: ["keterangan"], where: { orderId, createdAt: { [Op.gte]: sejak } }, transaction,
  });
  return riwayat.length > 0 && riwayat.every((baris) => baris.getDataValue("keterangan") === KETERANGAN_SELESAI);
}

async function setujuiDraf(konteks: Konteks): Promise<Perubahan | HasilPutusan> {
  const { kueri, draf, transaction, sekarang } = konteks;
  if (draf.jenis === "pesanan_baru") return buatPesanan(konteks);
  if (draf.jenis === "selesai") return setujuiSelesai(konteks);
  const { boleh, kurang } = syaratSetujui(draf.jenis, draf.data, draf.orderId);
  if (!boleh) return belumLengkap(kurang.includes("sasaran")
    ? "Pilih pesanan yang dimaksud sebelum menyetujui."
    : "Lengkapi item, jumlah, dan tanggal kirim sebelum menyetujui.");

  // Sama dengan batal di web: draf lain yang menunggu untuk pesanan ini ikut ditolak.
  // Urutan kunci draf lalu pesanan, sama dengan batalkanPesanan.
  const drafLain = draf.jenis === "batal" && draf.orderId ? {
    orderId: draf.orderId, status: "menunggu" as const,
    jenis: { [Op.ne]: "pesanan_baru" as const }, id: { [Op.ne]: draf.id },
  } : null;
  if (drafLain) {
    await kueri.draf.findAll({ attributes: ["id"], where: drafLain, order: [["id", "ASC"]], transaction, lock: transaction.LOCK.UPDATE });
  }

  const pesanan = draf.orderId && await kueri.pesanan.findOne({
    // Pesanan selesai tetap bisa menerima pembayaran, tetapi tidak bisa diubah atau dibatalkan.
    where: { id: draf.orderId, status: draf.jenis === "info_bayar" ? { [Op.in]: ["aktif", "selesai"] } : "aktif" },
    transaction, lock: transaction.LOCK.UPDATE,
  });
  const hariIni = tanggalJakarta(sekarang);
  // Bayar setelah antar: pesanan selesai boleh sampai 14 hari ke belakang, sama dengan ambilSasaranKartu.
  const batasTanggal = pesanan && pesanan.getDataValue("status") === "selesai" ? tanggalMundur(hariIni, HARI_MUNDUR_SELESAI) : hariIni;
  if (!pesanan || pesanan.getDataValue("tanggalKirim") < batasTanggal) {
    return belumLengkap("Pesanan yang dimaksud sudah tidak aktif atau telah lewat.");
  }
  const sasaran = pesanan.get({ plain: true });
  if (new Date(sasaran.updatedAt).getTime() > new Date(draf.createdAt).getTime()
    && !(draf.jenis === "info_bayar" && sasaran.status === "selesai" && await hanyaDitandaiSelesai(kueri, sasaran.id, draf.createdAt, transaction))) {
    return belumLengkap("Pesanan ini sudah berubah sejak kartu dibuat. Teruskan ulang pesannya.");
  }
  const hasil = await ubahPesanan(konteks, sasaran);
  if (drafLain && !("status" in hasil)) {
    await kueri.draf.update({
      status: "ditolak", ditolakPada: sekarang, alasanTolak: ALASAN_TOLAK_PESANAN_BATAL,
    }, { where: drafLain, transaction });
  }
  return hasil;
}

export async function putuskanDraf(masukan: MasukanPutusan): Promise<HasilPutusan> {
  const { accountId, draftId, pesanId, aksi, sekarang = new Date() } = masukan;
  const { sequelize } = getDb();
  const kueri = kueriAkun(accountId);
  return sequelize.transaction<HasilPutusan>(async (transaction) => {
    // Kunci akun lebih dahulu agar persetujuan menu dan pesanan tidak melewati satu sama lain.
    await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    const where = { id: draftId };
    const baris = await kueri.draf.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
    if (!baris) return { status: "tidak_ada" };
    const draf = baris.get({ plain: true });
    const jenis = draf.jenis;
    const usaha = jenisDrafUsaha(jenis) ? { jenisUsaha: jenis } : {};

    if (draf.status !== "menunggu") {
      const balas = async () => Boolean(pesanId && await kueri.pesanMasuk.findOne({
        where: { id: pesanId, draftId }, attributes: ["id"], transaction,
      }));
      if (aksi === "setujui" && draf.status === "disetujui" && draf.orderId) {
        return { status: "disetujui", orderId: draf.orderId, balas: await balas() };
      }
      if (aksi === "setujui" && draf.status === "disetujui" && jenisDrafUsaha(jenis)) {
        return { status: "disetujui", orderId: null, jenisUsaha: jenis, balas: await balas() };
      }
      if (aksi === "tolak" && draf.status === "ditolak") return { status: "ditolak", balas: await balas(), ...usaha };
      return { status: "sudah_diputus" };
    }

    if (masukan.konteksKartu && masukan.konteksKartu !== draf.kartuWaId) return { status: "kartu_basi" };
    if (masukan.dariTeks && !drafMasihBaru(draf.createdAt, sekarang)) return belumLengkap(TEKS_KARTU_TIDAK_BERLAKU);
    // Diubah di web (kartuWaId kosong): teks "ya" tidak menyetujui isi yang belum dilihat di WhatsApp.
    if (masukan.aksi === "setujui" && masukan.dariTeks && !masukan.konteksKartu && draf.kartuWaId === null) {
      return { status: "kartu_belum_dilihat" };
    }

    if (masukan.aksi === "tolak") {
      await kueri.draf.update({
        status: "ditolak", ditolakPada: sekarang, alasanTolak: masukan.alasan?.trim().slice(0, 255) || null,
      }, { where, transaction });
      if (pesanId) await kueri.pesanMasuk.update({ draftId }, { where: { id: pesanId }, transaction });
      return { status: "ditolak", balas: true, ...usaha };
    }

    if (jenisDrafUsaha(jenis)) {
      const pesan = await setujuiDataUsaha(accountId, kueri, draf, transaction, sekarang, pesanId);
      return pesan ? belumLengkap(pesan) : { status: "disetujui", orderId: null, jenisUsaha: jenis, balas: true };
    }

    const lewatWhatsApp = Boolean(pesanId || masukan.dariTeks || masukan.konteksKartu);
    if (lewatWhatsApp && draf.data.menuDiperbarui && !masukan.konteksKartu && !masukan.dariTeks) {
      return { status: "kartu_basi" };
    }
    const katalog = draf.data.item.length ? await ambilMenuDraf(kueri, transaction) : [];
    if (!lewatWhatsApp && (draf.data.menuDiperbarui || masukan.versiMenu !== undefined)
      && masukan.versiMenu !== versiMenuDraf(draf.data, katalog)) {
      return { status: "kartu_basi" };
    }
    const pemeriksaan = draf.pemeriksaan ?? [];
    if (!lewatWhatsApp && masukan.angkaDiperiksa !== undefined && !pesanAngkaBelumDipakai(pemeriksaan)) {
      return belumLengkap("Kartu sudah berubah. Buka kartu terbaru dan periksa kembali angkanya.");
    }
    const wajibDiperiksa = pemeriksaan.filter(({ kolom, pesan }) => lewatWhatsApp || (
      // Di web, nama kosong boleh disimpan sebagai "Tanpa nama" (Spek 02).
      (kolom !== "pelanggan.nama" || draf.data.pelanggan.nama)
      // Konfirmasi web hanya berlaku pada peringatan yang tampil saat pemilik membukanya.
      && (kolom !== KOLOM_ANGKA_BELUM_DIPAKAI || pesan !== masukan.angkaDiperiksa)
    ));
    const tanya = tanyaSebelumSetujui(wajibDiperiksa);
    if (tanya) {
      if (tanya.includes("Menu yang mana?")) {
        const pilihan = tanyaMenu(menuUntukDraf(katalog.length ? katalog : await ambilMenuDraf(kueri, transaction), draf.data));
        return belumLengkap(tanya.replace("Menu yang mana?", pilihan));
      }
      return belumLengkap(tanya);
    }
    const tanggal = draf.data.kirim.tanggal;
    if ((draf.jenis === "pesanan_baru" || draf.jenis === "ubah") && tanggal && tanggal < tanggalJakarta(sekarang)) {
      return belumLengkap(tanggalLewat(tanggal, sekarang).tanya);
    }
    const perubahan = await setujuiDraf({ kueri, draf: { ...draf, jenis }, sekarang, transaction, katalog });
    if ("status" in perubahan) return perubahan;
    await kueri.riwayatPesanan.create({
      ...perubahan, draftId, keterangan: KETERANGAN[jenis],
    }, { transaction });
    await kueri.draf.update({
      status: "disetujui", orderId: perubahan.orderId, disetujuiPada: sekarang,
    }, { where, transaction });
    if (pesanId) await kueri.pesanMasuk.update({ draftId }, { where: { id: pesanId }, transaction });
    return { status: "disetujui", orderId: perubahan.orderId, balas: true };
  }).catch((galat: unknown) => {
    if (galat instanceof GalatPersetujuanUsaha) return belumLengkap(galat.message);
    throw galat;
  });
}
