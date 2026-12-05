// Teks bot (Spek 04). Kalimat yang dikunci spek tidak diubah.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import { jenisDrafUsaha, type Draf, type EkstraksiV1, type JenisDraf, type JenisDrafUsaha, type PesananRingkas } from "@/lib/kontrak";
import { cariMenu, TEKS_MENU_DRAF_DIPERBARUI, totalItemDraf, type ItemPesanan, type MenuAktif } from "@/lib/periksa/perubahan";
import { saranJam, type HasilPeriksa } from "@/lib/periksa/periksa";
import { ringkasSasaran, teksSaranSasaran, type PesananAktif } from "@/lib/periksa/sasaran";
import { pesanAngkaBelumDipakai, tanyaSebelumSetujui } from "@/lib/periksa/batas";
import { KOLOM_MENU_LAIN, pesanMenuLainTanpaHarga, tanyaHargaMenuLain } from "@/lib/periksa/menu-lain";
import { KOLOM_SARAN_PELANGGAN } from "@/lib/periksa/pelanggan-sama";
import { KOLOM_KAPASITAS } from "@/lib/periksa/kapasitas";
import { tanyaTanggalKirim } from "@/lib/periksa/tanggal";
import { ringkasPerubahanDraf, tulisanPerubahan } from "@/lib/ui/data/perubahan-draf";
import { BATAS_KARTU_WA, teksKartuDataUsaha } from "./teks-data-usaha";
import { teksKartuSelesai } from "./teks-selesai";

export const TEKS_TOLAK = "Draf dibuang. Tidak ada yang disimpan.";
export const TEKS_BUKAN_PESANAN =
  "CATHETEN hanya mencatat pesanan. Teruskan chat pesanan pelanggan ke sini, atau ketik HARI INI untuk jadwal dan WEB untuk tautan dasbor.";
export const TEKS_BATAS_PEMAKAIAN = "Batas 60 pesan per jam tercapai. Coba lagi nanti.";
export const TEKS_GAGAL_BACA = "Maaf, pesan belum berhasil dibaca. Coba kirim ulang.";
export const TEKS_TANPA_PERUBAHAN = "Tidak ada yang berubah pada pesanan.";
export const TEKS_KARTU_TANPA_PERUBAHAN =
  "Tidak ada yang berubah pada kartu. Ketuk Setujui untuk menyimpan, atau tulis perubahannya.";
export const TEKS_FORMAT_PESAN = "Kirim teks, voice note, atau foto pesanan.";
export const TEKS_HARI_INI_KOSONG = "Hari ini belum ada kiriman.";
export const TEKS_JUDUL_TANYA = "Teruskan pesan berikut ke pelanggan:";
export const teksUbah = (tautan: string) => `Buka tautan ini untuk membetulkan: ${tautan}`;

// Balasan untuk tombol atau teks pada kartu yang sudah diputus. `jam` berformat "HH:MM".
export const TEKS_KARTU_TIDAK_BERLAKU = "Kartu ini sudah tidak berlaku.";
export const TEKS_KARTU_DIPERBARUI = "Kartu ini sudah diperbarui. Gunakan kartu terbaru di bawah.";
export const TEKS_PERIKSA_KARTU_TERBARU = "Kartu ini sudah diperbarui. Periksa kartu terbaru lalu setujui.";
export const TEKS_PUTUSAN_DITUNDA =
  "Ada pesan baru sebelum balasan ini, jadi belum ada yang diputuskan. Periksa kartu terbaru lalu setujui atau tolak.";
/** Teks "ya"/"tolak" tanpa tombol saat beberapa kartu menunggu: tidak ada yang diputus. */
export const teksKartuAmbigu = (jumlah: number) => `Ada ${jumlah} kartu menunggu. Ketuk tombol pada kartu yang dimaksud.`;
export const teksDrafSudahDitolak = (jam: string) =>
  `Draf ini sudah ditolak pukul ${formatJam(jam)}. Tidak ada yang disimpan. Teruskan ulang chat-nya bila ingin mencatat lagi.`;
export const teksPesananSudahTersimpan = (masukan: { nama: string | null; jam: string; tautan: string }) =>
  `Pesanan ${masukan.nama ?? "ini"} sudah tersimpan pukul ${formatJam(masukan.jam)}. Untuk mengubah atau membatalkan, buka: ${masukan.tautan}`;
export const teksUbahSudahTersimpan = (tautan: string) => `Pesanan sudah tersimpan. Ubah lewat tautan ini: ${tautan}`;

const BATAS_KARTU = BATAS_KARTU_WA;
const JUDUL: Record<Exclude<JenisDraf, JenisDrafUsaha>, string> = {
  pesanan_baru: "Pesanan baru",
  ubah: "Perubahan pesanan",
  batal: "Batalkan pesanan",
  info_bayar: "Pembayaran",
  selesai: "Tandai selesai",
};

function labelKolom(kolom: string): string | null {
  // Baris "Bayar:" sudah menulis "belum disebut".
  if (kolom === "bayar.status" || kolom === "bayar.rencana") return null;
  if (kolom === "sasaran") return "pesanan yang mana";
  if (kolom === "perubahan") return "yang diubah";
  if (kolom.startsWith("pelanggan")) return "nama";
  if (kolom.startsWith("bayar")) return "pembayaran";
  if (kolom === "kirim.jam") return "jam kirim";
  if (kolom === "kirim.tanggal") return "tanggal kirim";
  if (kolom === "kirim.cara") return "diantar atau diambil";
  if (kolom === "kirim.alamat") return "alamat";
  if (kolom.startsWith("kirim")) return "jadwal kirim";
  if (kolom.startsWith("item")) {
    if (kolom.endsWith(".menu")) return "menu";
    return kolom.endsWith(".jumlah") ? "jumlah" : "pesanan";
  }
  return null;
}

export function teksSasaranDraf(hasil: HasilPeriksa): string | null {
  const { data, orderId, pilihanSasaran, saranSasaran, pemeriksaan } = hasil;
  if (orderId || data.intent === "pesanan_baru") return null;
  if (pilihanSasaran.length > 1) {
    const tampil = pilihanSasaran.slice(0, 5).map((p) => `• ${ringkasSasaran(p, true).slice(0, 135)}`);
    if (pilihanSasaran.length > tampil.length) tampil.push(`dan ${pilihanSasaran.length - tampil.length} lainnya`);
    return ["Pesanan yang mana?", ...tampil, "Kirim ulang dengan tanggal pesanan lama atau sebut “yang jam …”."].join("\n");
  }
  const nama = data.pelanggan.nama;
  if (!nama || pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus)) {
    return "Pesanan itu atas nama siapa? Kirim ulang perintah dengan nama pelanggan.";
  }
  const pesan = [`Tidak ada pesanan aktif atas nama ${nama}.`];
  if (saranSasaran.length) pesan.push(teksSaranSasaran(saranSasaran));
  return pesan.join("\n");
}

const PANJANG_KUTIPAN = 40;

/** Kutipan bukti siap tampil: spasi dirapikan, tanda format WhatsApp dibuang, dipotong sekitar 40 karakter. */
export function rapikanKutipan(bukti: string | null | undefined): string | null {
  const bersih = (bukti ?? "").replace(/[_*~`]/g, "").replace(/\s+/g, " ").trim();
  if (!bersih) return null;
  return bersih.length > PANJANG_KUTIPAN ? `${bersih.slice(0, PANJANG_KUTIPAN - 1).trimEnd()}…` : bersih;
}

type Baris = { teks: string; kutipan?: string | null };
const polos = (teks: string): Baris => ({ teks });
const dengan = (teks: string, bukti: string | null | undefined): Baris => ({ teks, kutipan: rapikanKutipan(bukti) });

/** Baris item berkutipan. Kutipan yang sama persis dengan item sebelumnya tidak diulang. */
function barisItemBukti(teks: string[], bukti: (string | null | undefined)[]): Baris[] {
  return teks.map((satu, i) => {
    const kutipan = rapikanKutipan(bukti[i]);
    return { teks: satu, kutipan: i > 0 && kutipan === rapikanKutipan(bukti[i - 1]) ? null : kutipan };
  });
}

const barisItem = (item: ItemPesanan[]) => item.map((i) => `${i.namaMenu} x ${i.jumlah}`);

function barisKirim(
  tanggal: string | null,
  jam: string | null,
  cara: EkstraksiV1["kirim"]["cara"],
  bagianHari: EkstraksiV1["kirim"]["bagian_hari"] = null,
) {
  const label = cara === "diambil" ? "Ambil sendiri" : "Kirim";
  const waktu = jam ? formatJam(jam) : bagianHari ? `? (${bagianHari})` : "?";
  return `${label}: ${tanggal ? formatTanggal(tanggal) : "?"}, jam ${waktu}`;
}

function nilaiBayar({ status, nominal }: EkstraksiV1["bayar"]): string {
  const uang = nominal === null ? null : formatUang(nominal);
  if (status === "dp") return uang ? `DP ${uang}` : "DP, nominal ?";
  if (status === "lunas") return uang ? `Lunas, ${uang}` : "Lunas";
  if (status === "belum_bayar") return "Belum bayar";
  return uang ?? "belum disebut";
}

/** Kartu draf, paling panjang 1024 karakter. `sasaran` diisi untuk ubah, batal, dan info bayar. */
export function teksKartu(masukan: {
  jenis: JenisDraf;
  data: Draf["data"];
  pemeriksaan: Draf["pemeriksaan"];
  sasaran?: PesananAktif | null;
  menu?: MenuAktif[];
}): string {
  const { jenis, pemeriksaan, sasaran, menu } = masukan;
  if (jenisDrafUsaha(jenis)) return teksKartuDataUsaha(masukan.data, pemeriksaan);
  if (jenis === "selesai") return teksKartuSelesai(sasaran, masukan.data.pelanggan.nama);
  // Alamat dan menu yang gagal batas tidak dicetak, begitu pula kutipannya.
  const gagalBatas = new Set(pemeriksaan.filter((p) => p.kolom !== "pelanggan.nama" && tanyaSebelumSetujui([p]))
    .map((p) => p.kolom));
  const alamatGagal = gagalBatas.has("kirim.alamat");
  const menuGagal = (i: number) => gagalBatas.has(`item.${i}.menu`);
  const data: Draf["data"] = {
    ...masukan.data,
    kirim: alamatGagal ? { ...masukan.data.kirim, alamat: null, bukti: null } : masukan.data.kirim,
    item: masukan.data.item.flatMap((satu, i) => {
      if (!menuGagal(i)) return [satu];
      // Pada perubahan, item tanpa nama bisa diterapkan ke menu lama, jadi dibuang.
      return masukan.jenis === "ubah" ? [] : [{ ...satu, menu: null, teks: null, bukti: null }];
    }),
  };
  const { kirim, bayar } = data;
  // Nama yang ditandai program tidak ditampilkan, begitu pula kutipannya.
  const namaGagal = pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus);
  const namaTampil = `Atas nama: ${namaGagal ? "belum jelas" : data.pelanggan.nama ?? sasaran?.namaTampil ?? "belum disebut"}`;
  // Peringatan ganda menjadi baris paling atas; pemotongan hanya memangkas bagian bawah.
  const ganda = pemeriksaan.find((p) => p.kolom === "ganda" && !p.lulus);
  const angkaTertinggal = pesanAngkaBelumDipakai(pemeriksaan);
  const tanyaTanggal = tanyaTanggalKirim(pemeriksaan);
  const judul = jenis === "ubah" && sasaran ? `${JUDUL.ubah} ${sasaran.namaTampil}` : JUDUL[jenis];
  const peringatan = pemeriksaan.filter((p) => !p.lulus && (p.kolom === "media" || p.kolom === "saran.nama"
    || p.kolom === "sasaran.ganda" || p.kolom.startsWith("harga.") || p.kolom === KOLOM_SARAN_PELANGGAN
    || p.kolom.startsWith(`${KOLOM_MENU_LAIN}.`) || p.kolom === KOLOM_KAPASITAS));
  // Menu di luar daftar tanpa harga: harga ditanyakan, tidak disimpan Rp0.
  const tanyaHarga = data.item.flatMap((i, indeks) => i.teks && pemeriksaan.some((p) => !p.lulus
    && p.kolom === `item.${indeks}.menu` && p.pesan === pesanMenuLainTanpaHarga(i.teks!)) ? [tanyaHargaMenuLain(i.teks)] : []);
  const ringkasan = jenis === "ubah" && sasaran ? ringkasPerubahanDraf(data, sasaran, menu ?? [], saranJam(kirim) ?? undefined) : null;
  const baris: Baris[] = [
    ...(ganda ? [polos(ganda.pesan)] : []),
    polos(judul),
    ...(tanyaTanggal ? [polos(tanyaTanggal)] : []),
    ...(data.menuDiperbarui ? [polos(TEKS_MENU_DRAF_DIPERBARUI)] : []),
    ...(angkaTertinggal ? [polos(angkaTertinggal)] : []),
    ...peringatan.map(({ pesan }) => polos(pesan)),
    ...(ringkasan?.catatanBayar ? [polos(ringkasan.catatanBayar)] : []),
  ];
  if (jenis !== "ubah" || !sasaran) {
    baris.push(jenis === "pesanan_baru" && !namaGagal ? dengan(namaTampil, data.pelanggan.bukti) : polos(namaTampil));
  }
  const itemPesan = barisItemBukti(
    data.item.map((i) => {
      const harga = i.harga_satuan ?? (data.menuDiperbarui ? cariMenu(i.menu, menu ?? [])?.harga : null);
      const jumlah = i.jumlah ?? (i.selisih ? `${i.selisih > 0 ? "+" : ""}${i.selisih}` : "?");
      return `${i.menu ?? i.teks ?? "menu ?"} x ${jumlah}${harga != null ? ` @ ${formatUang(harga)}` : ""}`;
    }),
    data.item.map((i) => i.bukti),
  );
  // Kutipan kirim hanya di baris Kirim/Ambil sendiri, tidak diulang di Alamat.
  const alamat = () => {
    if (kirim.alamat) baris.push(polos(`Alamat: ${kirim.alamat}`));
  };
  const barisBayar = () => dengan(`Bayar: ${nilaiBayar(bayar)}`, bayar.bukti);

  if (jenis === "pesanan_baru") {
    baris.push(...itemPesan, dengan(barisKirim(kirim.tanggal, kirim.jam, kirim.cara, kirim.bagian_hari), kirim.bukti));
    alamat();
    const total = data.menuDiperbarui || data.item.some((i) => i.harga_satuan != null) ? totalItemDraf(data.item, menu ?? []) : null;
    if (total !== null) baris.push(polos(`Total: ${formatUang(total)}`));
    baris.push(barisBayar());
  } else if (ringkasan) {
    const bukti = data.item.map((i) => [i.menu ?? i.teks, i.bukti] as const);
    baris.push(...ringkasan.baris.map((b) => {
      if (b.label === "Tanggal kirim" && tanyaTanggal) return polos(`Tanggal kirim: ${b.lama} → belum dipilih`);
      return dengan(`${b.label}: ${tulisanPerubahan(b)}`, b.lama === b.baru ? null
        : bukti.find(([nama]) => nama === b.label)?.[1] ?? (b.label === "Pembayaran" ? bayar.bukti : b.label === "Jam kirim" ? kirim.bukti : null));
    }));
  } else if (jenis === "ubah") {
    // Sasaran belum ketemu: hanya nilai baru yang disebut.
    baris.push(polos("Baru:"), ...itemPesan);
    if (kirim.tanggal || kirim.jam || kirim.cara || kirim.bagian_hari) {
      baris.push(dengan(barisKirim(kirim.tanggal, kirim.jam, kirim.cara, kirim.bagian_hari), kirim.bukti));
    }
    alamat();
    if (bayar.status || bayar.nominal !== null) baris.push(barisBayar());
  } else {
    if (sasaran) {
      baris.push(...barisItem(sasaran.item).map(polos), polos(barisKirim(sasaran.tanggalKirim, sasaran.jamKirim, null)));
    }
    if (jenis === "info_bayar") baris.push(barisBayar());
  }

  const belumJelas = [...new Set(pemeriksaan.filter((p) => !p.lulus).map((p) => labelKolom(p.kolom)))]
    .filter((label) => label !== null);
  if (belumJelas.length) baris.push(polos(`Belum jelas: ${belumJelas.join(", ")}.`));
  baris.push(...tanyaHarga.map(polos));

  const penutup = angkaTertinggal
    ? "Balas dengan koreksi angka, atau ketuk Ubah."
    : belumJelas.length
    ? "Balas dengan jawabannya, atau ketuk tombol."
    : "Periksa, lalu ketuk tombol.";
  const susun = (pakaiKutipan: boolean) =>
    baris
      .flatMap(({ teks, kutipan }) => (pakaiKutipan && kutipan ? [teks, `_dari: "${kutipan}"_`] : [teks]))
      .join("\n");
  const sisaRuang = BATAS_KARTU - penutup.length - 1;
  // Kutipan dibuang dulu bila kartu kepanjangan; baru setelah itu dipotong.
  const denganKutipan = susun(true);
  const isi = denganKutipan.length > sisaRuang ? susun(false) : denganKutipan;
  return `${isi.length > sisaRuang ? `${isi.slice(0, sisaRuang - 3)}...` : isi}\n${penutup}`;
}

type ItemTersimpan = { namaMenu: string; jumlah: number; satuan?: string };
const tulisItem = (item: ItemTersimpan[]) => item.map((i) => `${i.namaMenu} ${i.jumlah} ${i.satuan ?? "box"}`).join(" dan ");

/** "249 box, 10 porsi": jumlah per satuan, box lebih dulu. */
export function tulisJumlahSatuan(item: ItemTersimpan[]): string {
  const total = new Map<string, number>([["box", 0]]);
  for (const i of item) total.set(i.satuan ?? "box", (total.get(i.satuan ?? "box") ?? 0) + i.jumlah);
  const bagian = [...total].filter(([satuan, jumlah]) => jumlah > 0 || (satuan === "box" && total.size === 1));
  return bagian.map(([satuan, jumlah]) => `${jumlah} ${satuan}`).join(", ");
}

/**
 * Balasan setelah Setujui, dua pesan. `pemilik` memuat tautan masuk; `pelanggan` hanya teks siap
 * diteruskan, tanpa tautan (tautan masuk memberi akses dasbor). `pesanan` diisi bila pesanannya
 * masih aktif; `untukPelanggan` hanya untuk pesanan baru.
 */
export function teksTersimpan(masukan: {
  tanggalKirim: string;
  jumlahPesanan: number;
  /** Semua item pesanan aktif pada tanggal kirim. */
  itemHarian: ItemTersimpan[];
  tautan: string;
  pesanan?: { nama: string | null; item: ItemTersimpan[] } | null;
  untukPelanggan?: boolean;
}): { pemilik: string; pelanggan: string | null } {
  const { tanggalKirim, jumlahPesanan, itemHarian, tautan, pesanan } = masukan;
  const tanggal = formatTanggal(tanggalKirim);
  const tanggalSingkat = tanggal.replace(",", "");
  const ringkas = pesanan ? [pesanan.nama, tulisItem(pesanan.item), tanggalSingkat].filter(Boolean).join(", ") : null;
  const pelanggan = pesanan && masukan.untukPelanggan
    ? `${pesanan.nama ? `Baik ${pesanan.nama}` : "Baik"}, pesanan ${tulisItem(pesanan.item)} untuk ${tanggalSingkat} sudah kami catat.`
    : null;
  const pemilik = [
    ringkas ? `Tersimpan: ${ringkas}.` : "Tersimpan.",
    "",
    `Total ${tanggal}: ${jumlahPesanan} pesanan, ${tulisJumlahSatuan(itemHarian)}`,
    `Lihat pesanan: ${tautan}`,
    ...(pelanggan ? ["Pesan di atas bisa diteruskan ke pelanggan."] : []),
  ].join("\n");
  return { pemilik, pelanggan };
}

export type PesananHariIni = Pick<PesananRingkas, "namaTampil" | "jamKirim" | "sisa" | "statusBayar"> & {
  status?: PesananRingkas["status"];
  item: (PesananRingkas["item"][number] & { satuan?: string })[];
};

/** Balasan perintah "hari ini". Pesanan berstatus batal dilewati. Item tanpa satuan dihitung box. */
export function teksHariIni(tanggal: string, pesanan: PesananHariIni[]): string {
  const jalan = pesanan
    .filter((p) => p.status !== "batal")
    .sort((a, b) => (a.jamKirim ?? "99").localeCompare(b.jamKirim ?? "99"));
  if (jalan.length === 0) return TEKS_HARI_INI_KOSONG;

  const total = tulisJumlahSatuan(jalan.flatMap((p) => p.item));
  const baris = jalan.map((p) => {
    const item = p.item.map((i) => `${i.namaMenu} ${i.jumlah}${i.satuan && i.satuan !== "box" ? ` ${i.satuan}` : ""}`).join(" + ");
    const bayar =
      p.statusBayar === "lunas"
        ? "lunas"
        : `${p.statusBayar === "dp" ? "sisa" : "belum bayar"} ${formatUang(p.sisa)}`;
    return `${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} ${p.namaTampil}, ${item}, ${bayar}`;
  });
  return [`${formatTanggal(tanggal)}: ${jalan.length} pesanan, ${total}`, ...baris].join("\n");
}

// Jawaban "Tanya ke bot" ada di teks-jawab.ts. Yang ini untuk halaman Tambah, yang menolak pertanyaan.
export const TEKS_TANYA_WEB = "Untuk mencari pesanan, gunakan menu Pesanan.";
