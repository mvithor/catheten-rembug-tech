// Draf yang menunggu persetujuan pemilik (Spek 05).
import { Op, type Attributes } from "sequelize";
import type { Draft, InboxMessage, ModelDb } from "@/db/models";
import type { Draf, UbahDraf } from "@/lib/kontrak";
import { jenisDrafUsaha } from "@/lib/kontrak";
import { getDb, kueriAkun } from "@/lib/db";
import { cariMenu, periksa, terapkanPerubahan, totalItem, type MenuAktif, type PesananAktif } from "@/lib/periksa";
import { hargaPesanSah } from "@/lib/periksa/angka";
import { menuUntukDraf, samakan } from "@/lib/periksa/perubahan";
import { buktiHargaManual } from "@/lib/periksa/menu-lain";
import { gagalBatas, pesanAngkaBelumDipakai, tanyaSebelumSetujui } from "@/lib/periksa/batas";
import { masalahTanggalKirim } from "@/lib/periksa/tanggal";
import { PERINGATAN_SASARAN_GANDA } from "@/lib/periksa/ganda";
import { PESAN_LEBIH_SISA, PESAN_LUNAS_KURANG, rencanaBayarDraf } from "@/lib/periksa/rencana-bayar";
import {
  ambilDrafMenunggu, ambilMenuDraf, ambilPelangganDraf, ambilPesanDraf, ambilSasaranDraf, ambilSasaranKartu, sumberDraf, sumberMediaDraf, teksPesanDraf,
} from "./konteks-draf";
import { kapasitasUntuk } from "./kapasitas";
import { ambilPesananRingkas } from "./pesanan-ringkas";
import { teksTanyaPelanggan } from "./teks-tanya";
import { rujukanMedia } from "./penanda-pesan";

const BUKTI_TIDAK_ADA = "Isian ini tidak ditemukan di pesan.";

type BarisDraf = Attributes<Draft> & { pesan?: Attributes<InboxMessage>[] };

// Saran jam tidak disimpan. Diturunkan lagi lewat pemeriksa agar aturannya satu.
function saranDraf(data: Draf["data"]): Draf["saran"] {
  return periksa({ ekstraksi: data, menu: [], pesananAktif: [], sekarang: new Date() }).saran;
}

export function hitungDrafMenunggu(accountId: string, model?: ModelDb): Promise<number> {
  return kueriAkun(accountId, model).draf.count({ where: { status: "menunggu" } });
}

function bentukDraf(baris: BarisDraf, sasaran: Draf["sasaran"], menu: MenuAktif[], saran?: Draf["saran"]): Draf {
  const pesan = (baris.pesan ?? [])
    .filter(({ tipe }) => tipe !== "tombol")
    .sort((a, b) => a.diterimaPada.getTime() - b.diterimaPada.getTime());
  return {
    id: baris.id,
    jenis: baris.jenis,
    status: baris.status,
    dibuatPada: baris.createdAt.toISOString(),
    sumber: sumberDraf(pesan),
    teksAsli: teksPesanDraf(pesan) || null,
    // Penanda di media_url (diteruskan, ditunda) bukan rujukan media; teks tidak punya media.
    mediaUrl: pesan.filter(({ tipe }) => tipe === "suara" || tipe === "foto").map(rujukanMedia).find(Boolean) ?? null,
    data: baris.data,
    pemeriksaan: baris.pemeriksaan,
    pertanyaan: baris.pertanyaan.slice(0, 3),
    saran: saran ?? (jenisDrafUsaha(baris.jenis) ? {} : saranDraf(baris.data)),
    sasaran,
    teksTanya: teksTanyaPelanggan(baris.jenis, baris.data, menuUntukDraf(menu, baris.data, sasaran?.item), baris.pemeriksaan),
  };
}

/** Paling lama dulu. Jumlah kueri tidak bergantung jumlah draf. */
export async function daftarDraf(accountId: string, model?: ModelDb): Promise<Draf[]> {
  const draf = (await kueriAkun(accountId, model).draf.findAll({
    where: { status: "menunggu" },
    include: [{ association: "pesan" }],
    order: [["createdAt", "ASC"]],
  })).map((baris) => baris.get({ plain: true }) as BarisDraf);

  // `orderId` pada pesanan baru adalah hasil, bukan sasaran.
  const idSasaran = draf.flatMap(({ jenis, orderId }) => (jenis !== "pesanan_baru" && orderId ? [orderId] : []));
  // Menu hanya untuk satuan di teks tanya pesanan baru. Satu kueri, bukan per draf.
  const [sasaran, menu] = await Promise.all([
    idSasaran.length ? ambilPesananRingkas(accountId, { id: { [Op.in]: idSasaran } }, model) : [],
    draf.some(({ jenis }) => jenis === "pesanan_baru") ? ambilMenuDraf(kueriAkun(accountId, model)) : [],
  ]);
  const petaSasaran = new Map(sasaran.map((baris) => [baris.id, baris]));
  const jumlahDrafSasaran = new Map<string, number>();
  const drafBersaing = ({ jenis, orderId }: BarisDraf) => (jenis === "ubah" || jenis === "info_bayar") ? orderId : null;
  for (const baris of draf) {
    const id = drafBersaing(baris);
    if (id) jumlahDrafSasaran.set(id, (jumlahDrafSasaran.get(id) ?? 0) + 1);
  }

  return draf.map((baris) => {
    const id = drafBersaing(baris);
    const pemeriksaan = baris.pemeriksaan.filter(({ kolom }) => kolom !== PERINGATAN_SASARAN_GANDA.kolom);
    if (id && (jumlahDrafSasaran.get(id) ?? 0) > 1) pemeriksaan.push(PERINGATAN_SASARAN_GANDA);
    return bentukDraf({ ...baris, pemeriksaan },
      (baris.jenis !== "pesanan_baru" && baris.orderId && petaSasaran.get(baris.orderId)) || null, menu);
  });
}

function ubahData(data: Draf["data"], isi: UbahDraf, menu: MenuAktif[], lunasKurang: boolean) {
  const baru = structuredClone(data);
  const kolomManual = new Set<string>();
  if (isi.namaPelanggan !== undefined) {
    // Pilihan "sama/baru" milik nama lama; nama lain dibandingkan ulang.
    const namaTetap = samakan(isi.namaPelanggan) === samakan(data.pelanggan.nama ?? "");
    baru.pelanggan = { nama: isi.namaPelanggan, bukti: null, ...(namaTetap && data.pelanggan.pilihan && { pilihan: data.pelanggan.pilihan }) };
    kolomManual.add("pelanggan.nama");
  }
  if (isi.pelangganPilihan !== undefined) baru.pelanggan.pilihan = isi.pelangganPilihan;
  if (isi.item !== undefined) {
    const menuId = new Map(menu.map((satu) => [satu.id, satu]));
    const item = isi.item.map((satu, indeks): Draf["data"]["item"][number] | null => {
      const { jumlah } = satu;
      // Menu di luar daftar dari web: nama dan harga dari pemilik, kutipan harga dibuat program.
      if (satu.menuItemId === null) {
        // `harga_manual` membuat harga ini tetap berlaku pada PATCH dan balasan berikutnya.
        return { menu: null, teks: satu.namaMenu.trim(), jumlah, selisih: null, bukti: null,
          harga_satuan: satu.hargaSatuan, bukti_harga: buktiHargaManual(satu.hargaSatuan), harga_manual: true };
      }
      // Hanya menu aktif atau yang sudah dipakai draf/sasaran disediakan pemanggil.
      const cocok = menuId.get(satu.menuItemId);
      if (!cocok) return null;
      const nama = cocok.nama;
      const lama = data.item[indeks]?.menu === nama ? data.item[indeks] : data.item.find((satu) => satu.menu === nama);
      const harga = lama && hargaPesanSah(lama) ? { harga_satuan: lama.harga_satuan, bukti_harga: lama.bukti_harga } : {};
      return { menu: (harga.harga_satuan ?? cocok.harga) > 0 ? nama : null, teks: null, jumlah, selisih: null, bukti: null, ...harga };
    });
    if (item.some((satu) => satu === null || (satu.menu === null && satu.harga_satuan == null))) return null;
    baru.item = item.filter((satu) => satu !== null);
    kolomManual.add("item");
  }
  if (isi.tanggalKirim !== undefined) {
    baru.kirim.tanggal = isi.tanggalKirim;
    baru.kirim.frasa_tanggal = null;
    kolomManual.add("kirim.tanggal");
  }
  if (isi.jamKirim !== undefined) {
    baru.kirim.jam = isi.jamKirim;
    baru.kirim.bagian_hari = null;
    kolomManual.add("kirim.jam");
  }
  if (isi.cara !== undefined) {
    baru.kirim.cara = isi.cara;
    kolomManual.add("kirim.cara");
  }
  if (isi.alamat !== undefined) {
    baru.kirim.alamat = isi.alamat?.trim() || null;
    kolomManual.add("kirim.alamat");
  }
  if (isi.statusBayar !== undefined) {
    baru.bayar.status = isi.statusBayar;
    kolomManual.add("bayar.status");
  }
  if (isi.nominal !== undefined) {
    baru.bayar.nominal = isi.nominal;
    kolomManual.add("bayar.nominal");
  }
  if (baru.bayar.status === "belum_bayar" && isi.statusBayar !== undefined) baru.bayar.nominal = null;
  // Diubah jadi lunas: nominal dan arti kumulatif milik DP lama tidak berlaku lagi.
  if (isi.statusBayar === "lunas") {
    if (isi.nominal === undefined || baru.intent === "pesanan_baru") baru.bayar.nominal = null;
    delete baru.bayar.kumulatif;
    delete baru.bayar.tambahan;
  }
  // Item pesanan lunas berubah: nominal lama tidak boleh melebihi total baru. Nominal yang
  // masih dipersoalkan tetap disimpan agar pemilik membetulkan pembayarannya.
  if (baru.intent === "pesanan_baru" && baru.bayar.status === "lunas" && isi.item !== undefined
    && isi.nominal === undefined && !lunasKurang) baru.bayar.nominal = null;
  if (isi.orderId !== undefined) kolomManual.add("sasaran");
  if ([...kolomManual].some((kolom) => kolom.startsWith("bayar."))) baru.bayar.bukti = null;
  if ([...kolomManual].some((kolom) => kolom.startsWith("kirim."))) baru.kirim.bukti = null;
  const manual = (kolom: string) => [...kolomManual].some((kunci) => kolom === kunci || kolom.startsWith(`${kunci}.`));
  baru.ragu = baru.ragu.filter(({ kolom }) => !manual(kolom));
  return { data: baru, manual };
}

function nilaiSesudah(data: Draf["data"], menu: MenuAktif[], sasaran?: PesananAktif) {
  if (data.intent !== "pesanan_baru") {
    if (!sasaran) return null;
    return data.intent === "ubah" && data.item.length ? totalItem(terapkanPerubahan(sasaran.item, data.item, menu)) : sasaran.total;
  }
  return data.item.reduce((total, satu) => total + (satu.harga_satuan ?? cariMenu(satu.menu ?? satu.teks, menu)?.harga ?? 0) * (satu.jumlah ?? 0), 0);
}

type HasilUbah =
  | { status: "ok"; draf: Draf }
  | { status: "tidak_ada" | "sudah_diputus" }
  | { status: "isian_salah"; pesan: string };

export async function ubahDraf(accountId: string, draftId: string, isi: UbahDraf, sekarang = new Date()): Promise<HasilUbah> {
  const kueri = kueriAkun(accountId);
  return getDb().sequelize.transaction(async (transaction) => {
    await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    const where = { id: draftId };
    const baris = await kueri.draf.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
    if (!baris) return { status: "tidak_ada" };
    const lama = baris.get({ plain: true });
    if (lama.status !== "menunggu") return { status: "sudah_diputus" };
    if (jenisDrafUsaha(lama.jenis) || lama.jenis === "selesai") {
      return { status: "isian_salah", pesan: "Tolak perubahan ini lalu kirim pesan baru untuk memperbaikinya." };
    }

    const katalog = await ambilMenuDraf(kueri, transaction);
    const baru = lama.jenis === "pesanan_baru";
    // Pesanan baru: pesanan aktif dan draf lain hanya dipakai untuk peringatan ganda, bukan sasaran.
    // Info bayar boleh menunjuk pesanan selesai; ubah dan batal hanya pesanan aktif.
    const pesananAktif = baru ? await ambilSasaranDraf(kueri, sekarang, transaction)
      : await ambilSasaranKartu(kueri, lama.jenis, sekarang, transaction);
    const calon = baru ? [] : pesananAktif;
    const drafMenunggu = await ambilDrafMenunggu(kueri, transaction);
    const pelanggan = baru ? await ambilPelangganDraf(kueri, transaction) : [];
    const idSasaran = isi.orderId === undefined ? lama.orderId : isi.orderId;
    const dipilih = calon.find(({ id }) => id === idSasaran);
    if (isi.orderId && !dipilih) return { status: "isian_salah", pesan: "Pilih pesanan aktif yang tersedia." };
    const menu = menuUntukDraf(katalog, lama.data, dipilih?.item);
    const ubah = ubahData(lama.data, isi, menu, lama.pemeriksaan.some((satu) => satu.pesan === PESAN_LUNAS_KURANG));
    if (!ubah) return { status: "isian_salah", pesan: "Pilih menu yang masih aktif." };
    const pesan = await ambilPesanDraf(kueri, draftId, transaction);
    const teks = teksPesanDraf(pesan);
    const cek = periksa({
      ekstraksi: ubah.data, teks, teksAngka: "", menu: katalog, itemDrafLama: lama.data, pesananAktif, drafMenunggu, drafId: draftId, sekarang,
      tanggalSebelumnya: { masalah: isi.tanggalKirim === undefined ? masalahTanggalKirim(lama.pemeriksaan) : undefined },
      angkaSebelumnya: { teks: teks || lama.data.transkrip || "", peringatan: pesanAngkaBelumDipakai(lama.pemeriksaan) },
      janganAlihkan: true, sasaranTerpilih: dipilih, pelanggan, sumberMedia: sumberMediaDraf(pesan), itemManual: isi.item !== undefined,
      kapasitas: await kapasitasUntuk(lama.jenis, kueri, sekarang, transaction),
      namaManual: isi.namaPelanggan !== undefined || (!lama.data.pelanggan.bukti
        && !lama.pemeriksaan.some((satu) => satu.kolom === "pelanggan.nama" && !satu.lulus)),
    });
    if (isi.tanggalKirim && !cek.data.kirim.tanggal) {
      return { status: "isian_salah", pesan: "Pilih tanggal kirim yang belum lewat." };
    }
    // Sasaran lama yang tidak aktif lagi (dibatalkan atau lewat) tidak diganti diam-diam oleh
    // pesanan lain yang kebetulan cocok namanya: pemilik memilih ulang.
    const sasaranLamaHilang = isi.orderId === undefined && Boolean(lama.orderId) && !dipilih;
    const orderId = lama.jenis === "pesanan_baru" || isi.orderId === null || sasaranLamaHilang
      ? null
      : dipilih?.id ?? cek.orderId;
    const sasaranBayar = calon.find(({ id }) => id === orderId);
    const nilai = nilaiSesudah(cek.data, menu, sasaranBayar);
    const { status, nominal } = cek.data.bayar;
    if ((isi.nominal !== undefined || isi.statusBayar !== undefined || isi.item !== undefined) && nilai !== null) {
      if (status === "dp" && (nominal === null || (baru && nominal >= nilai))) {
        return { status: "isian_salah", pesan: "Jumlah DP harus lebih dari nol dan kurang dari total pesanan." };
      }
      const dibayar = sasaranBayar?.dibayar ?? 0;
      const rencana = rencanaBayarDraf(cek.data, nilai, dibayar);
      if (baru ? (nominal ?? 0) > nilai : rencana.peringatan === PESAN_LEBIH_SISA || rencana.jumlah + dibayar > nilai) {
        return { status: "isian_salah", pesan: "Nominal melebihi total pesanan." };
      }
    }

    const kirimManual = [
      [cek.data.kirim.tanggal, "kirim.tanggal"],
      [cek.data.kirim.jam ?? cek.data.kirim.bagian_hari, "kirim.jam"],
      [cek.data.kirim.cara, "kirim.cara"],
      [cek.data.kirim.alamat, "kirim.alamat"],
    ] as const;
    // Teks pesan tidak berubah antar-PATCH, jadi bukti hanya bisa hilang karena ubah manual
    // (bukti dikosongkan). Kegagalan bukti hanya dipertahankan bila sudah ada sebelum PATCH ini.
    const gagalBuktiLama = new Set(lama.pemeriksaan
      .filter(({ lulus, pesan }) => !lulus && pesan === BUKTI_TIDAK_ADA)
      .map(({ kolom }) => kolom));
    const pemeriksaan = cek.pemeriksaan.filter(({ kolom, pesan }) => {
      if (kolom === "sasaran") return false;
      if (pesan !== BUKTI_TIDAK_ADA) return true;
      if (!gagalBuktiLama.has(kolom)) return false;
      if (kolom === "kirim" && kirimManual.every(([nilai, kunci]) => nilai === null || ubah.manual(kunci))) return false;
      return !ubah.manual(kolom) && !(kolom === "bayar" && (ubah.manual("bayar.status") || ubah.manual("bayar.nominal")));
    });
    // Nilai yang sudah dipotong lolos batas saat diperiksa ulang: selama tidak diubah, tetap gagal.
    const batasTetap = lama.pemeriksaan.filter((satu) => gagalBatas(satu) && (
      satu.kolom === "pelanggan.nama" ? ubah.data.pelanggan.nama === lama.data.pelanggan.nama
        : satu.kolom === "kirim.alamat" ? ubah.data.kirim.alamat === lama.data.kirim.alamat
          : isi.item === undefined
    ));
    for (const satu of batasTetap) {
      const posisi = pemeriksaan.findIndex(({ kolom }) => kolom === satu.kolom);
      if (posisi < 0) pemeriksaan.push(satu);
      else pemeriksaan[posisi] = satu;
    }
    const tanyaBatas = tanyaSebelumSetujui(batasTetap)?.split("\n") ?? [];
    const pertanyaan = [...new Set([...tanyaBatas, ...cek.pertanyaan])].filter((satu) => satu !== "Pesanan yang mana?");
    if (lama.jenis !== "pesanan_baru") {
      pemeriksaan.push({ kolom: "sasaran", lulus: Boolean(orderId), pesan: orderId ? "Pesanan ditemukan." : "Pilih pesanan yang dimaksud." });
      if (!orderId) pertanyaan.unshift("Pesanan yang mana?");
    }
    const data = { ...cek.data, pertanyaan: pertanyaan.slice(0, 3) };
    const updatedAt = new Date(Math.max(Date.now(), (lama.updatedAt?.getTime() ?? 0) + 1));
    const simpan = { data, pemeriksaan, pertanyaan: data.pertanyaan, orderId, kartuWaId: null, updatedAt };
    await kueri.draf.update(simpan, { where, transaction, silent: true });
    const sasaran = orderId ? (await ambilPesananRingkas(accountId, { id: orderId }, undefined, transaction))[0] ?? null : null;
    return { status: "ok", draf: bentukDraf({ ...lama, ...simpan, pesan }, sasaran, menu, cek.saran) };
  });
}
