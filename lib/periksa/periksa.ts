// Pemeriksaan program setelah AI (Spek 03, nomor 2 sampai 8). Fungsi murni.
import type { BagianHari, Draf, EkstraksiV1 } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { bacaAngka, hargaJawabanSah, hargaPesanSah } from "./angka";
import { KOLOM_ANGKA_BELUM_DIPAKAI, periksaBatas } from "./batas";
import { cariGanda, PERINGATAN_SASARAN_GANDA, type DrafMenunggu } from "./ganda";
import { peringatanKelengkapanAngka, PESAN_ANGKA_COCOK, type AngkaSebelumnya } from "./kelengkapan-angka";
import {
  cariMenu, gabungItem, itemSama, menuUntukDraf, PESAN_MENU_NONAKTIF, samakan, sebutanMenu, terapkanPerubahan,
  totalItem, totalItemDraf, type MenuAktif,
} from "./perubahan";
import { adaTandaBayarTambahan, PESAN_LEBIH_SISA, rencanaBayarDraf } from "./rencana-bayar";
import { cariSasaran, namaDalamBukti, saranSasaran, sasaranPesananLengkap, teksSaranSasaran, type PesananAktif } from "./sasaran";
import {
  hariDari, hariDisebut, periksaPetunjukTanggal, pisahTanggalPerubahan, tanggalJakarta, tanggalLewat, tanyaTanggalKirim,
} from "./tanggal";
import {
  buktiHargaManual, KOLOM_MENU_LAIN, menuMirip, namaMenuLain, peringatanMenuLain, pesanMenuLainTanpaHarga, tanyaHargaMenuLain,
  tanyaMenuMirip,
} from "./menu-lain";
import { KOLOM_SARAN_PELANGGAN, saranPelangganSama, type PelangganTersimpan } from "./pelanggan-sama";
import { KOLOM_KAPASITAS, periksaKapasitas, type KapasitasHarian } from "./kapasitas";

export type Pemeriksaan = Draf["pemeriksaan"][number];

export type MasukanPeriksa = {
  ekstraksi: EkstraksiV1;
  /** Seluruh teks pesan draf ini, termasuk jawaban sebelumnya. */
  teks?: string | null;
  transkrip?: string | null;
  /** Jika tersedia, hanya teks dan transkrip terbaru untuk pemeriksaan kelengkapan. */
  teksAngka?: string;
  angkaSebelumnya?: AngkaSebelumnya;
  /** Hanya pesan balasan terbaru, untuk membaca maksud bayar tanpa meminjam kata dari pesan lama. */
  teksKoreksi?: string;
  /** Hanya pesan koreksi tanggal; teks lama tetap tersedia untuk bukti isian lain. */
  teksTanggal?: string;
  /** Pemeriksaan ulang tanpa jawaban tanggal baru. Pertahankan pertanyaan tanggal yang belum dijawab. */
  tanggalSebelumnya?: { masalah?: { pesan: string; tanya: string } };
  menu: MenuAktif[];
  /** Item yang sudah ada di draf sebelum menu dinonaktifkan. */
  itemDrafLama?: Pick<EkstraksiV1, "item">;
  pesananAktif: PesananAktif[];
  /** Draf menunggu milik akun yang sama, untuk peringatan ganda. */
  drafMenunggu?: DrafMenunggu[];
  /** ID draf yang sedang diperiksa, dikecualikan dari pembanding ganda. */
  drafId?: string | null;
  sumberMedia?: ("foto" | "suara")[];
  /** Draf yang sudah dipilih atau diperbaiki tetap memakai jenis dan sasaran sebelumnya. */
  janganAlihkan?: boolean;
  sasaranTerpilih?: PesananAktif;
  itemManual?: boolean;
  namaManual?: boolean;
  /** Pelanggan tersimpan, untuk saran pembeda bila nama sama tetapi alamat/telepon beda. */
  pelanggan?: PelangganTersimpan[];
  /** Kapasitas masak harian akun; kosong berarti tidak diperiksa. */
  kapasitas?: KapasitasHarian | null;
  sekarang: Date;
};

export type HasilPeriksa = {
  data: EkstraksiV1;
  pemeriksaan: Pemeriksaan[];
  pertanyaan: string[];
  saran: Draf["saran"];
  orderId: string | null;
  pilihanSasaran: PesananAktif[];
  saranSasaran: PesananAktif[];
  tanpaPerubahan: boolean;
};

const JAM_SARAN: Record<BagianHari, string> = {
  pagi: "08:00",
  siang: "11:00",
  sore: "15:00",
  malam: "18:00",
};

// Urutan tanya: sasaran, lalu item, tanggal, nama, jam, cara atau alamat, pembayaran.
const URUTAN = { sasaran: 0, item: 1, tanggal: 2, nama: 3, jam: 4, kirim: 5, bayar: 6 };

/** Saran jam dari bagian hari bila jam belum disebut. Dipakai juga saat Setujui. */
export function saranJam(kirim: EkstraksiV1["kirim"]): string | null {
  return kirim.jam === null && kirim.bagian_hari ? JAM_SARAN[kirim.bagian_hari] : null;
}

// Jam samar tetap ditanyakan agar balasan "jam 4" dikenali sebagai jawaban draf.
const tanyaBagianHari = (bagian: BagianHari) => `${bagian[0].toUpperCase()}${bagian.slice(1)} jam berapa?`;

const padatkan = (teks: string) => teks.toLowerCase().replace(/\s+/g, "");
const kosongkan = (teks: string | null) => teks?.trim() || null;
const gabungSumber = (...sumber: (string | null | undefined)[]) => [...new Set(sumber.filter(Boolean))].join("\n");
function teksJadwal(teks: string) {
  return teks.split(/[,;!?\n|]|\.(?!\d)/).map((bagian) => {
    // "DP ditransfer besok" dan "alamat nanti sore saya kirim" menjelaskan kegiatan lain.
    const topikLain = /\b(?:dp|transfer|ditransfer|pembayaran|pelunasan|bayar|alamat(?:nya)?)\b/i.exec(bagian);
    if (!topikLain) return bagian;
    const sesudahTopik = bagian.slice(topikLain.index + topikLain[0].length);
    const kembaliKeJadwal = /^alamat/i.test(topikLain[0])
      ? /\b(?:dikirim|diantar|diambil|dijupuk)\s+/i
      : /\b(?:(?:kirim|dikirim|antar|diantar|ambil|diambil|dijupuk)\s+|(?:untuk|kanggo)\s+pes[ae]nan\s+)/i;
    const jadwal = kembaliKeJadwal.exec(sesudahTopik);
    return [bagian.slice(0, topikLain.index), jadwal && sesudahTopik.slice(jadwal.index)].filter(Boolean).join(" ");
  }).join("\n");
}

function teksTanggalBaru(isi: string, ubah: boolean, tanggalTerbaca: boolean, koreksi: boolean) {
  const perubahan = ubah || koreksi ? pisahTanggalPerubahan(isi) : null;
  if (perubahan) return perubahan.baru;
  if (!ubah || koreksi) return isi;
  const jadwal = /(?<!\b(?:yang|sing)\s*)\b(?:kirim|dikirim|diantar|diambil|jadwal)(?!\s+(?:tetap|tetep))\s+/i.exec(isi);
  if (jadwal) return isi.slice(jadwal.index + jadwal[0].length);
  return tanggalTerbaca ? isi : "";
}
function tambahanDariPesan(bukti: string, teks: string) {
  if (adaTandaBayarTambahan(bukti)) return true;
  const kutipan = padatkan(bukti);
  return teks.split(/[;!?\n]|(?<!\d)[.,]|[.,](?!\d)|\s+dan\s+/i).some((bagian) =>
    padatkan(bagian).includes(kutipan) && adaTandaBayarTambahan(bagian));
}
const kunciNama = (data: EkstraksiV1, masukan: MasukanPeriksa) => masukan.namaManual ? data.pelanggan.nama
  : namaDalamBukti(data.pelanggan.nama ?? "", data.pelanggan.bukti ?? "",
    [masukan.teks, masukan.transkrip, data.transkrip].filter(Boolean).join("\n"));

export function periksa(masukan: MasukanPeriksa): HasilPeriksa {
  // Hanya draf tersimpan yang boleh membawa keputusan program tentang DP kumulatif.
  if (!masukan.drafId && (masukan.ekstraksi.bayar.kumulatif !== undefined || masukan.ekstraksi.bayar.tambahan !== undefined)) {
    const { status, nominal, bukti } = masukan.ekstraksi.bayar;
    const bayar = { status, nominal, bukti };
    masukan = { ...masukan, ekstraksi: { ...masukan.ekstraksi, bayar } };
  }
  const hasil = periksaIsian(masukan);
  const { data } = hasil;
  const nama = kunciNama(data, masukan);
  if (masukan.janganAlihkan || data.intent !== "pesanan_baru" || !nama || !data.item.length) return hasil;
  const kolomMenuNonaktif = new Set(hasil.pemeriksaan.filter(({ kolom, lulus, pesan }) =>
    !lulus && pesan === PESAN_MENU_NONAKTIF && /^item\.\d+\.menu$/.test(kolom)).map(({ kolom }) => kolom));
  // Hanya isian yang ditemukan di pesan boleh mengalihkan pesanan baru ke pesanan lama.
  if (hasil.pemeriksaan.some(({ kolom, lulus }) => !lulus && !kolomMenuNonaktif.has(kolom) && (
    kolom === "pelanggan.nama" || kolom === "kirim" || kolom === "bayar"
    || (kolom === "kirim.tanggal" && (masukan.ekstraksi.kirim.tanggal || masukan.ekstraksi.kirim.frasa_tanggal
      || tanyaTanggalKirim(hasil.pemeriksaan)))
    || /^item\.\d+\.(menu|jumlah|bukti)$/.test(kolom) || kolom.startsWith(`${KOLOM_MENU_LAIN}.`)
    // Nama sama tetapi alamat/telepon beda: bisa orang lain, jadi tidak dialihkan ke pesanannya.
    || kolom === KOLOM_SARAN_PELANGGAN
  ))) return hasil;
  const calon = sasaranPesananLengkap(nama, data.kirim.tanggal, masukan.pesananAktif, masukan.sekarang);
  if (kolomMenuNonaktif.size) {
    // Pesan pesanan lengkap hanya boleh dialihkan bila satu sasaran bernama sama sudah memakai menu itu.
    if (calon.length !== 1) return hasil;
    const menuSasaran = menuUntukDraf(masukan.menu, masukan.itemDrafLama, calon[0].item);
    if (data.item.some(({ menu, teks }, i) =>
      kolomMenuNonaktif.has(`item.${i}.menu`) && !cariMenu(menu ?? teks, menuSasaran))) return hasil;
  }
  if (!calon.length) {
    const saranNama = saranSasaran(nama, data.kirim.tanggal, masukan.pesananAktif, masukan.sekarang);
    if (saranNama.length) hasil.pemeriksaan.push({ kolom: "saran.nama", lulus: false, pesan: teksSaranSasaran(saranNama) });
    return hasil;
  }
  // DP di pesan lengkap menyatakan jumlah yang sudah dibayar kecuali disebut sebagai tambahan.
  const tambahan = data.bayar.bukti && tambahanDariPesan(data.bayar.bukti, gabungSumber(masukan.teks, masukan.transkrip, data.transkrip));
  const revisi: EkstraksiV1 = { ...data, intent: "ubah", bayar: { ...data.bayar, kumulatif: !tambahan } };
  if (calon.every((p) => !adaPerubahanPesanan(revisi, p, masukan.menu) &&
    !rencanaBayarDraf(revisi, p.total, jumlahTercatat(p)).peringatan)) return hasil;
  if (calon.length > 1) return { ...hasil, data: { ...data, intent: "ubah" }, pilihanSasaran: calon };
  return periksaIsian({ ...masukan, ekstraksi: revisi, sasaranTerpilih: calon[0] });
}

const jumlahTercatat = (p: PesananAktif) => p.dibayar ?? (p.statusBayar === "lunas" ? p.total : 0);

function adaPerubahanPesanan(data: EkstraksiV1, sasaran: PesananAktif, menu: MenuAktif[]) {
  const { kirim } = data;
  const itemBaru = terapkanPerubahan(sasaran.item, data.item, menu);
  const dibayar = jumlahTercatat(sasaran);
  return !itemSama(sasaran.item, itemBaru) || [
    [kirim.tanggal, sasaran.tanggalKirim], [kirim.jam ?? saranJam(kirim), sasaran.jamKirim],
    [kirim.cara, sasaran.cara], [kirim.alamat, sasaran.alamat],
  ].some(([nilai, lama]) => nilai !== null && nilai !== lama)
    || rencanaBayarDraf(data, totalItem(itemBaru), dibayar).jumlah > 0;
}

function periksaIsian(masukan: MasukanPeriksa): HasilPeriksa {
  const { menu: katalog, pesananAktif, sekarang } = masukan;
  const data: EkstraksiV1 = structuredClone(masukan.ekstraksi);
  data.transkrip = kosongkan(data.transkrip) ?? kosongkan(masukan.transkrip ?? null);
  data.pelanggan.nama = kosongkan(data.pelanggan.nama);
  data.kirim.alamat = kosongkan(data.kirim.alamat);
  // Batas panjang isian: nilai dipotong di sini, kegagalannya dicatat di bawah.
  const batas = periksaBatas(data);
  Object.assign(data, batas.data);

  if (data.intent === "bukan_pesanan") {
    data.pertanyaan = [];
    return { data, pemeriksaan: [], pertanyaan: [], saran: {}, orderId: null, pilihanSasaran: [], saranSasaran: [], tanpaPerubahan: false };
  }

  const baru = data.intent === "pesanan_baru";
  const ubah = data.intent === "ubah";
  const pemeriksaan = new Map<string, Pemeriksaan>();
  const tanya: { urutan: number; teks: string }[] = [];
  const saran: Draf["saran"] = {};

  // Kegagalan pertama pada satu kolom dipertahankan.
  const gagal = (kolom: string, pesan: string) => {
    if (pemeriksaan.get(kolom)?.lulus !== false) pemeriksaan.set(kolom, { kolom, lulus: false, pesan });
  };
  const lulus = (kolom: string, pesan: string) => {
    if (!pemeriksaan.has(kolom)) pemeriksaan.set(kolom, { kolom, lulus: true, pesan });
  };
  const bertanya = (urutan: number, teks: string) => tanya.push({ urutan, teks });

  // Kegagalan batas dicatat lebih dulu agar tidak tertimpa.
  for (const t of batas.temuan) {
    gagal(t.kolom, t.pesan);
    bertanya(URUTAN[t.tanya.jenis], t.tanya.teks);
  }

  // 2. Bukti harus ada di teks atau transkrip.
  const sumber = [masukan.teks, masukan.transkrip, data.transkrip]
    .filter((s): s is string => Boolean(s))
    .map(padatkan);
  const cekBukti = (kolom: string, bukti: string | null, adaNilai: boolean) => {
    if (!adaNilai) return;
    // Koma di antara dua digit tetap menjadi bagian dari angka desimal.
    const potongan = bukti?.split(/;|(?<!\d),|,(?!\d)|\s+dan\s+/i).map(padatkan).filter(Boolean) ?? [];
    if (potongan.length && potongan.every((bagian) => sumber.some((s) => s.includes(bagian)))) return;
    gagal(kolom, "Isian ini tidak ditemukan di pesan.");
  };
  if (!masukan.namaManual && data.pelanggan.nama) {
    cekBukti("pelanggan.nama", data.pelanggan.bukti, true);
    if (!baru && !kunciNama(data, masukan)) gagal("pelanggan.nama", "Isian ini tidak ditemukan di pesan.");
  }
  data.item.forEach((item, i) => cekBukti(`item.${i}.bukti`, item.bukti, true));
  const { kirim, bayar } = data;
  cekBukti("kirim", kirim.bukti, [kirim.tanggal, kirim.jam, kirim.bagian_hari, kirim.cara, kirim.alamat].some((v) => v !== null));
  cekBukti("bayar", bayar.bukti, bayar.status !== null || bayar.nominal !== null);
  const nama = kunciNama(data, masukan);
  const namaValid = nama && pemeriksaan.get("pelanggan.nama")?.lulus !== false
    && !data.ragu.some(({ kolom }) => kolom === "pelanggan.nama");
  const cariCalon = () => masukan.sasaranTerpilih ? [masukan.sasaranTerpilih]
    : namaValid ? cariSasaran({ ekstraksi: { ...data, pelanggan: { ...data.pelanggan, nama } },
      teks: masukan.teks, pesananAktif, sekarang }) : [];
  const calonUbah = ubah ? cariCalon() : [];
  const menu = menuUntukDraf(katalog, masukan.itemDrafLama, calonUbah.length === 1 ? calonUbah[0].item : []);

  // 6. Angka di bukti, ditulis dengan kata atau digit, harus sama dengan isian.
  const cekAngka = (kolom: string, bukti: string | null, nilai: number | null, uang = false) => {
    if (nilai === null || !bukti) return;
    const angka = bacaAngka(bukti);
    const kata = angka.some((a) => a.kata);
    // Jumlah hasil hitungan ("tambah 5", "2 lusin") memang tidak tertulis sebagai digit.
    if (!angka.length || (!kata && !uang && /\b(?:tambah\w*|kurang\w*|plus|lusin|kodi)\b|\+/i.test(bukti))) return;
    // "DP 300" lazim berarti Rp300.000.
    if (angka.some((a) => a.nilai === Math.abs(nilai) || (uang && a.nilai < 1000 && a.nilai * 1000 === nilai))) {
      if (kata) lulus(kolom, PESAN_ANGKA_COCOK);
    } else gagal(kolom, "Angka di pesan berbeda dengan isian.");
  };

  // 3 dan 4. Menu dan jumlah.
  if (baru || ubah) {
    data.item.forEach((item, i) => {
      // Sebutan asli pelanggan disimpan di `teks`, dipakai saat bertanya.
      const sebutan = sebutanMenu({ menu: item.teks, teks: item.menu });
      const cocok = cariMenu(item.menu, menu) ?? cariMenu(item.teks, menu);
      const nonaktif = !cocok && (cariMenu(item.menu, katalog) ?? cariMenu(item.teks, katalog))?.aktif === false;
      item.menu = cocok?.nama ?? null;
      item.teks = sebutan;
      // Pada "ubah", item tanpa sebutan menu merujuk item tunggal di pesanan lama.
      const merujukLama = ubah && !sebutan;
      // Salah ketik satu huruf dari menu daftar disarankan, bukan dianggap menu lain.
      const mirip = !cocok && sebutan ? menuMirip(sebutan, menu) : null;
      // Pesanan baru boleh memuat menu di luar daftar; harganya diperiksa di bawah.
      const menuLain = baru && !cocok && !nonaktif && !mirip && sebutan ? namaMenuLain(item) : null;
      if (menuLain) item.teks = menuLain;
      // Perubahan boleh menyebut menu di luar daftar yang sudah tercatat di pesanan aktif.
      const barisLain = ubah && !cocok && sebutan && (masukan.sasaranTerpilih ? [masukan.sasaranTerpilih] : pesananAktif)
        .some((p) => p.item.some((r) => !r.menuItemId && samakan(r.namaMenu) === samakan(sebutan)));
      if (cocok) lulus(`item.${i}.menu`, "Menu ada di daftar.");
      else if (barisLain) lulus(`item.${i}.menu`, "Menu ada di pesanan.");
      else if (nonaktif) {
        gagal(`item.${i}.menu`, PESAN_MENU_NONAKTIF);
        bertanya(URUTAN.item, "Pilih menu yang masih bisa dipesan.");
      }
      else if (mirip) {
        gagal(`item.${i}.menu`, tanyaMenuMirip(mirip));
        bertanya(URUTAN.item, tanyaMenuMirip(mirip));
      } else if (!merujukLama && !menuLain) {
        gagal(`item.${i}.menu`, sebutan ? "Menu tidak ada di daftar." : "Menu belum disebut.");
        bertanya(URUTAN.item, sebutan ? `"${sebutan}" itu menu yang mana?` : "Menu yang mana?");
      }

      if (item.harga_satuan != null) {
        const harga = item.harga_satuan;
        const kutipan = item.bukti_harga;
        // Harga isian web tetap berlaku pada PATCH berikutnya, seperti nama manual.
        const hargaManual = Boolean(masukan.drafId && item.harga_manual && kutipan === buktiHargaManual(harga));
        const buktiHarga = (hargaPesanSah(item) || Boolean(menuLain && hargaJawabanSah(item)))
          && (masukan.itemManual || hargaManual || (kutipan && sumber.some((s) => s.includes(padatkan(kutipan)))));
        if (!buktiHarga) {
          item.harga_satuan = null;
          item.bukti_harga = null;
          delete item.harga_manual;
          gagal(`item.${i}.harga_satuan`, harga < 1000 ? "Harga satuan kurang dari Rp1.000." : "Harga satuan tidak terbukti dari kutipan harga.");
        } else if (cocok && cocok.harga !== harga) {
          gagal(`harga.${i}`, `${cocok.nama}: harga beda dari daftar menu (${formatUang(cocok.harga)}).`);
        }
      }
      if (menuLain) {
        // Harga sah: peringatan saja. Tanpa harga: ditanyakan, tidak disimpan Rp0.
        if (item.harga_satuan != null) gagal(`${KOLOM_MENU_LAIN}.${i}`, peringatanMenuLain(menuLain, item.harga_satuan));
        else {
          gagal(`item.${i}.menu`, pesanMenuLainTanpaHarga(menuLain));
          bertanya(URUTAN.item, tanyaHargaMenuLain(menuLain));
        }
      }

      if (item.jumlah !== null && (item.jumlah < 0 || (!ubah && item.jumlah === 0))) item.jumlah = null;
      const adaSelisih = ubah && item.selisih !== null && item.selisih !== 0;
      if (item.jumlah === null && !adaSelisih) {
        gagal(`item.${i}.jumlah`, "Jumlah belum jelas.");
        const label = cocok?.nama ?? menuLain ?? sebutan ?? "Pesanannya";
        bertanya(URUTAN.item, `${label} berapa ${cocok?.satuan ?? "box"}?`);
      } else {
        cekAngka(`item.${i}.jumlah`, item.bukti, item.jumlah ?? item.selisih);
        lulus(`item.${i}.jumlah`, "Jumlah terisi.");
      }
    });
    if (baru && data.item.length === 0) {
      gagal("item", "Pesanan belum disebut.");
      bertanya(URUTAN.item, "Pesan apa dan berapa?");
    }
    if (baru) data.item.forEach((item, i) => {
      if ((item.harga_satuan ?? cariMenu(item.menu, menu)?.harga) === 0) {
        gagal(`item.${i}.menu`, "Harga menu Rp0. Periksa menu dan harganya.");
        bertanya(URUTAN.item, "Menu yang mana?");
      }
    });
  }

  // 5. Periksa semua petunjuk tanggal kirim di pesan, termasuk yang terlewat oleh AI.
  const tanyaTanggal = kirim.cara === "diambil" ? "Diambil tanggal berapa?" : "Dikirim tanggal berapa?";
  const catatMasalahTanggal = (pesan: string, tanya: string) => {
    gagal("kirim.tanggal", tanya.startsWith(pesan) ? tanya : `${pesan}\n${tanya}`);
    kirim.tanggal = null;
    bertanya(URUTAN.tanggal, tanya);
  };
  if (baru || ubah) {
    const isi = masukan.teksTanggal ?? gabungSumber(masukan.teks, masukan.transkrip, data.transkrip);
    const petunjuk = teksTanggalBaru(isi, ubah, Boolean(kirim.tanggal || kirim.frasa_tanggal), masukan.teksTanggal !== undefined);
    const hasilTanggal = masukan.tanggalSebelumnya && masukan.teksTanggal === undefined
      ? { tanggal: kirim.tanggal, masalah: undefined }
      : periksaPetunjukTanggal(teksJadwal(petunjuk), sekarang);
    const lama = (masukan.teksTanggal === undefined || (!hasilTanggal.tanggal && !hasilTanggal.masalah))
      ? masukan.tanggalSebelumnya?.masalah : undefined;
    const tanggal = hasilTanggal.tanggal ?? kirim.tanggal;
    if (lama) {
      catatMasalahTanggal(lama.pesan, lama.tanya);
    } else if (hasilTanggal.masalah) {
      catatMasalahTanggal(hasilTanggal.masalah.pesan, hasilTanggal.masalah.tanya);
    } else if (tanggal && tanggal < tanggalJakarta(sekarang)) {
      const { pesan, tanya } = tanggalLewat(tanggal, sekarang);
      catatMasalahTanggal(pesan, tanya);
    } else if (kirim.tanggal && hasilTanggal.tanggal && kirim.tanggal !== hasilTanggal.tanggal) {
      catatMasalahTanggal("Tanggal hasil baca tidak cocok dengan pesan.", tanyaTanggal);
    } else if (hasilTanggal.tanggal) {
      kirim.tanggal = hasilTanggal.tanggal;
      lulus("kirim.tanggal", "Tanggal sesuai.");
    } else if (kirim.tanggal) {
      catatMasalahTanggal("Tanggal kirim belum ditemukan di pesan.", tanyaTanggal);
    } else if (baru) {
      gagal("kirim.tanggal", "Tanggal belum disebut.");
      bertanya(URUTAN.tanggal, tanyaTanggal);
    }
  } else if (kirim.tanggal !== null) {
    // Untuk batal dan pembayaran, tanggal menunjuk pesanan lama.
    const hari = hariDisebut(kirim.frasa_tanggal ?? "");
    // Info bayar boleh menunjuk pesanan selesai yang tanggalnya sudah lewat.
    const selesaiLewat = data.intent === "info_bayar"
      && pesananAktif.some((p) => p.status === "selesai" && p.tanggalKirim === kirim.tanggal);
    if (kirim.tanggal < tanggalJakarta(sekarang) && !selesaiLewat) {
      gagal("kirim.tanggal", "Tanggal sudah lewat.");
      kirim.tanggal = null;
      bertanya(URUTAN.tanggal, tanyaTanggal);
    } else if (hari.length > 0 && !hari.includes(hariDari(kirim.tanggal))) {
      gagal("kirim.tanggal", "Nama hari tidak cocok dengan tanggal.");
      kirim.tanggal = null;
      bertanya(URUTAN.tanggal, tanyaTanggal);
    } else {
      lulus("kirim.tanggal", "Tanggal sesuai.");
    }
  }

  if (baru) {
    if (data.pelanggan.nama === null) {
      gagal("pelanggan.nama", "Nama belum disebut.");
      bertanya(URUTAN.nama, "Atas nama siapa?");
    }
    if (kirim.jam === null) {
      if (kirim.bagian_hari) {
        saran.jamKirim = JAM_SARAN[kirim.bagian_hari];
        gagal("kirim.jam", `Hanya disebut ${kirim.bagian_hari}.`);
        bertanya(URUTAN.jam, tanyaBagianHari(kirim.bagian_hari));
      } else {
        gagal("kirim.jam", "Jam belum disebut.");
        bertanya(URUTAN.jam, "Jam berapa?");
      }
    }
    if (kirim.cara === null) {
      gagal("kirim.cara", "Cara belum disebut.");
      bertanya(URUTAN.kirim, "Diantar atau diambil?");
    } else if (kirim.cara === "diantar" && kirim.alamat === null) {
      gagal("kirim.alamat", "Alamat belum disebut.");
      bertanya(URUTAN.kirim, "Diantar ke alamat mana?");
    }
    if (bayar.status === null) {
      gagal("bayar.status", "Pembayaran belum disebut.");
      bertanya(URUTAN.bayar, "Pembayarannya bagaimana?");
    }
  } else if (ubah && kirim.jam === null && kirim.bagian_hari) {
    saran.jamKirim = JAM_SARAN[kirim.bagian_hari];
    gagal("kirim.jam", `Hanya disebut ${kirim.bagian_hari}.`);
    bertanya(URUTAN.jam, tanyaBagianHari(kirim.bagian_hari));
  }

  if (bayar.nominal !== null && bayar.nominal <= 0) bayar.nominal = null;
  if (ubah && (!bayar.kumulatif || masukan.teksKoreksi) && bayar.nominal !== null && bayar.bukti && pemeriksaan.get("bayar")?.lulus !== false) {
    const teksBayar = masukan.teksKoreksi ?? (masukan.drafId ? "" : gabungSumber(masukan.teks, masukan.transkrip, data.transkrip));
    if (tambahanDariPesan(bayar.bukti, teksBayar)) {
      delete bayar.kumulatif;
      bayar.tambahan = true;
    }
  }
  const kurangNominal =
    bayar.nominal === null &&
    ((bayar.status === "dp" && (baru || ubah)) || (data.intent === "info_bayar" && bayar.status !== "lunas"));
  if (kurangNominal) {
    gagal("bayar.nominal", "Nominal belum jelas.");
    bertanya(URUTAN.bayar, bayar.status === "dp" ? "DP berapa?" : "Berapa nominalnya?");
  }
  cekAngka("bayar.nominal", bayar.bukti, bayar.nominal, true);

  // 8. Pesanan sasaran.
  let sasaran: PesananAktif | null = null;
  let pilihanSasaran: PesananAktif[] = [];
  let saranNama: PesananAktif[] = [];
  if (!baru) {
    const calon = ubah ? calonUbah : cariCalon();
    if (calon.length === 1) {
      sasaran = calon[0];
      lulus("sasaran", "Pesanan ditemukan.");
      if ((ubah || data.intent === "info_bayar") && masukan.drafMenunggu?.some((draf) => draf.id !== masukan.drafId
        && draf.orderId === sasaran?.id && (draf.data.intent === "ubah" || draf.data.intent === "info_bayar"))) {
        gagal(PERINGATAN_SASARAN_GANDA.kolom, PERINGATAN_SASARAN_GANDA.pesan);
      }
      // Item tanpa sebutan menu tidak bisa diterapkan bila pesanan lama berisi lebih dari satu item.
      if (ubah && gabungItem(sasaran.item).length > 1) {
        data.item.forEach((item, i) => {
          if (item.menu || item.teks) return;
          gagal(`item.${i}.menu`, "Menu yang diubah belum jelas.");
          bertanya(URUTAN.item, "Menu yang mana?");
        });
      }
      if (ubah && data.item.length && terapkanPerubahan(sasaran.item, data.item, menu).some((i) => i.hargaSatuan <= 0)) {
        gagal("item", "Ada menu berharga Rp0. Periksa menu dan harganya.");
        bertanya(URUTAN.item, "Menu yang mana?");
      }
    } else {
      pilihanSasaran = calon;
      if (namaValid && !calon.length) {
        saranNama = saranSasaran(nama, ubah ? null : kirim.tanggal, pesananAktif, sekarang);
      }
      gagal("sasaran", calon.length ? "Ada lebih dari satu pesanan yang cocok." : "Pesanan tidak ditemukan.");
      bertanya(URUTAN.sasaran, "Pesanan yang mana?");
    }
  }

  const adaPerubahan =
    data.item.length > 0 ||
    [kirim.tanggal, kirim.jam, kirim.bagian_hari, kirim.cara, kirim.alamat, bayar.status, bayar.nominal].some((v) => v !== null);
  if (ubah && !adaPerubahan && !pemeriksaan.has("kirim.tanggal")) {
    gagal("perubahan", "Perubahan belum disebut.");
    bertanya(URUTAN.item, "Apa yang diubah?");
  }

  // 7. Nominal tidak melebihi total. Dilewati bila total belum bisa dihitung.
  const itemAkhir = ubah && sasaran && data.item.length > 0 ? terapkanPerubahan(sasaran.item, data.item, menu) : null;
  let total: number | null = null;
  if (baru) {
    total = totalItemDraf(data.item, menu);
  } else if (sasaran) {
    total = itemAkhir ? totalItem(itemAkhir) : sasaran.total;
  }
  if (bayar.nominal !== null && total !== null) {
    const dibayar = sasaran ? jumlahTercatat(sasaran) : 0;
    const rencana = rencanaBayarDraf(data, total, dibayar);
    if (ubah && rencana.peringatan) gagal("bayar.rencana", rencana.peringatan);
    if (ubah && rencana.catatan) lulus("bayar.rencana", rencana.catatan);
    // Pemeriksa tetap menandai walau kutipannya hanya "lunas".
    const tegas = rencanaBayarDraf({ intent: data.intent, bayar: { ...data.bayar, bukti: null } }, total, dibayar);
    if (tegas.jumlah < 0) gagal("bayar.nominal", tegas.peringatan!);
    else if (data.intent === "info_bayar" && bayar.nominal > total - dibayar) gagal("bayar.nominal", PESAN_LEBIH_SISA);
    else if (ubah ? rencana.jumlah + dibayar > total : bayar.nominal > total) gagal("bayar.nominal", "Nominal melebihi total pesanan.");
    else lulus("bayar.nominal", "Nominal tidak melebihi total.");
  }

  const teksAngka = masukan.teksAngka ?? gabungSumber(masukan.teks, masukan.transkrip, data.transkrip);
  const angkaTertinggal = peringatanKelengkapanAngka(data, teksAngka, menu, sasaran, itemAkhir ?? [], total, masukan.angkaSebelumnya);
  if (angkaTertinggal) {
    for (const [kolom, cek] of pemeriksaan) {
      if (cek.lulus && cek.pesan === PESAN_ANGKA_COCOK) pemeriksaan.delete(kolom);
    }
    gagal(KOLOM_ANGKA_BELUM_DIPAKAI, angkaTertinggal);
  }

  // Peringatan saja: tidak memblokir Setujui dan tidak menambah pertanyaan.
  if (baru) {
    const namaBelumTerbukti = data.pelanggan.nama !== null && (!nama || pemeriksaan.get("pelanggan.nama")?.lulus === false
      || data.ragu.some((r) => r.kolom === "pelanggan.nama"));
    const ganda = !namaBelumTerbukti && cariGanda({ data: { ...data, pelanggan: { ...data.pelanggan, nama } },
      pesananAktif, drafMenunggu: masukan.drafMenunggu, drafId: masukan.drafId });
    if (ganda) gagal("ganda", ganda);
    const saranPelanggan = !namaBelumTerbukti && saranPelangganSama({
      data, teks: gabungSumber(masukan.teks, masukan.transkrip, data.transkrip), pelanggan: masukan.pelanggan });
    if (saranPelanggan) gagal(saranPelanggan.kolom, saranPelanggan.pesan);
  }
  const lewatKapasitas = periksaKapasitas({ data, sasaran, itemAkhir, kapasitas: masukan.kapasitas, menu });
  if (lewatKapasitas) gagal(KOLOM_KAPASITAS, lewatKapasitas);

  // Pertanyaan tanggal selalu dari program. Alasan dari AI tidak boleh menjadi pilihan tanggal.
  data.ragu = data.ragu.filter(({ kolom }) => !["ganda", "media", "sasaran", "sasaran.ganda", "bayar.rencana", "saran.nama", KOLOM_ANGKA_BELUM_DIPAKAI, KOLOM_SARAN_PELANGGAN, KOLOM_KAPASITAS].includes(kolom)
    && kolom !== "kirim.tanggal"
    && !kolom.startsWith("harga.") && !kolom.startsWith(`${KOLOM_MENU_LAIN}.`));
  for (const r of data.ragu) gagal(r.kolom, r.alasan);

  const sumberMedia = [...new Set(masukan.sumberMedia)];
  const labelMedia = [kirim.tanggal && "tanggal", data.item.some(({ jumlah, selisih }) => jumlah !== null || selisih !== null) && "jumlah",
    (bayar.nominal !== null || data.item.some(({ harga_satuan }) => harga_satuan != null)) && "nominal"].filter(Boolean);
  if (sumberMedia.length && labelMedia.length) {
    const label = labelMedia.length > 1 ? `${labelMedia.slice(0, -1).join(", ")}${labelMedia.length > 2 ? "," : ""} dan ${labelMedia.at(-1)}` : String(labelMedia[0]);
    gagal("media", `${label[0].toUpperCase() + label.slice(1)} dari ${sumberMedia.join(" dan ")}, cek ulang.`);
  }

  const pertanyaan = [...new Set(tanya.sort((a, b) => a.urutan - b.urutan).map((t) => t.teks))].slice(0, 3);
  data.pertanyaan = pertanyaan;

  return {
    data,
    pemeriksaan: [...pemeriksaan.values()],
    pertanyaan,
    saran,
    orderId: sasaran?.id ?? null,
    pilihanSasaran,
    saranSasaran: saranNama,
    tanpaPerubahan: Boolean(ubah && sasaran && adaPerubahan && !adaPerubahanPesanan(data, sasaran, menu)
      && ![...pemeriksaan.values()].some(({ kolom, lulus }) => !lulus && kolom !== "media")),
  };
}
