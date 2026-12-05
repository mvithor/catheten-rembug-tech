// Teks bot (Spek 04). Kalimat yang dikunci spek tidak diubah.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { Draf, EkstraksiV1, JenisDraf, PesananRingkas } from "@/lib/kontrak";
import { totalItemDraf, type ItemPesanan, type MenuAktif } from "@/lib/periksa/perubahan";
import { saranJam, type HasilPeriksa } from "@/lib/periksa/periksa";
import { ringkasSasaran, teksSaranSasaran, type PesananAktif } from "@/lib/periksa/sasaran";
import { ringkasPerubahanDraf, tulisanPerubahan } from "@/lib/ui/data/perubahan-draf";

export const TEKS_TOLAK = "Draf dibuang. Tidak ada yang disimpan.";
export const TEKS_BUKAN_PESANAN =
  "CATHETEN hanya mencatat pesanan. Teruskan chat pesanan pelanggan ke sini, atau ketik HARI INI untuk jadwal dan WEB untuk tautan dasbor.";
export const TEKS_BATAS_PEMAKAIAN = "Batas 60 pesan per jam tercapai. Coba lagi nanti.";
export const TEKS_GAGAL_BACA = "Maaf, pesan belum berhasil dibaca. Coba kirim ulang.";
export const TEKS_TANPA_PERUBAHAN = "Tidak ada yang berubah pada pesanan.";
export const TEKS_FORMAT_PESAN = "Kirim teks, voice note, atau foto pesanan.";
export const TEKS_HARI_INI_KOSONG = "Hari ini belum ada kiriman.";
export const TEKS_JUDUL_TANYA = "Teruskan pesan berikut ke pelanggan:";
export const teksUbah = (tautan: string) => `Buka tautan ini untuk membetulkan: ${tautan}`;

// Balasan untuk tombol atau teks pada kartu yang sudah diputus. `jam` berformat "HH:MM".
export const TEKS_KARTU_TIDAK_BERLAKU = "Kartu ini sudah tidak berlaku.";
export const TEKS_KARTU_DIPERBARUI = "Kartu ini sudah diperbarui. Gunakan kartu terbaru di bawah.";
export const teksDrafSudahDitolak = (jam: string) =>
  `Draf ini sudah ditolak pukul ${formatJam(jam)}. Tidak ada yang disimpan. Teruskan ulang chat-nya bila ingin mencatat lagi.`;
export const teksPesananSudahTersimpan = (masukan: { nama: string | null; jam: string; tautan: string }) =>
  `Pesanan ${masukan.nama ?? "ini"} sudah tersimpan pukul ${formatJam(masukan.jam)}. Untuk mengubah atau membatalkan, buka: ${masukan.tautan}`;
export const teksUbahSudahTersimpan = (tautan: string) => `Pesanan sudah tersimpan. Ubah lewat tautan ini: ${tautan}`;

const BATAS_KARTU = 1024;
const JUDUL: Record<JenisDraf, string> = {
  pesanan_baru: "Pesanan baru",
  ubah: "Perubahan pesanan",
  batal: "Batalkan pesanan",
  info_bayar: "Pembayaran",
};

function labelKolom(kolom: string): string | null {
  // Baris "Bayar:" sudah menulis "belum disebut".
  if (kolom === "bayar.status") return null;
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
  data: EkstraksiV1;
  pemeriksaan: Draf["pemeriksaan"];
  sasaran?: PesananAktif | null;
  menu?: MenuAktif[];
}): string {
  const { jenis, data, pemeriksaan, sasaran, menu } = masukan;
  const { kirim, bayar } = data;
  // Nama yang ditandai program tidak ditampilkan, begitu pula kutipannya.
  const namaGagal = pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus);
  const namaTampil = `Atas nama: ${namaGagal ? "belum jelas" : data.pelanggan.nama ?? sasaran?.namaTampil ?? "belum disebut"}`;
  // Peringatan ganda menjadi baris paling atas; pemotongan hanya memangkas bagian bawah.
  const ganda = pemeriksaan.find((p) => p.kolom === "ganda" && !p.lulus);
  const judul = jenis === "ubah" && sasaran ? `${JUDUL.ubah} ${sasaran.namaTampil}` : JUDUL[jenis];
  const peringatan = pemeriksaan.filter((p) => !p.lulus && (p.kolom === "media" || p.kolom === "saran.nama" || p.kolom.startsWith("harga.")));
  const baris: Baris[] = [
    ...(ganda ? [polos(ganda.pesan)] : []),
    polos(judul),
    ...peringatan.map(({ pesan }) => polos(pesan)),
  ];
  if (jenis !== "ubah" || !sasaran) {
    baris.push(jenis === "pesanan_baru" && !namaGagal ? dengan(namaTampil, data.pelanggan.bukti) : polos(namaTampil));
  }
  const itemPesan = barisItemBukti(
    data.item.map(
      (i) =>
        `${i.menu ?? i.teks ?? "menu ?"} x ${
          i.jumlah ?? (i.selisih ? `${i.selisih > 0 ? "+" : ""}${i.selisih}` : "?")
        }${i.harga_satuan != null ? ` @ ${formatUang(i.harga_satuan)}` : ""}`,
    ),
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
    const total = data.item.some((i) => i.harga_satuan != null) ? totalItemDraf(data.item, menu ?? []) : null;
    if (total !== null) baris.push(polos(`Total: ${formatUang(total)}`));
    baris.push(barisBayar());
  } else if (jenis === "ubah" && sasaran) {
    const ringkasan = ringkasPerubahanDraf(data, sasaran, menu ?? [], saranJam(kirim) ?? undefined);
    const bukti = data.item.map((i) => [i.menu ?? i.teks, i.bukti] as const);
    baris.push(...ringkasan.baris.map((b) => dengan(`${b.label}: ${tulisanPerubahan(b)}`, b.lama === b.baru ? null
      : bukti.find(([nama]) => nama === b.label)?.[1] ?? (b.label === "Pembayaran" ? bayar.bukti : b.label === "Jam kirim" ? kirim.bukti : null))));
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

  const penutup = belumJelas.length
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

/** Balasan setelah Setujui. `pelanggan` hanya diisi untuk pesanan baru. */
export function teksTersimpan(masukan: {
  tanggalKirim: string;
  jumlahPesanan: number;
  totalBox: number;
  tautan: string;
  pelanggan?: { nama: string | null; item: { namaMenu: string; jumlah: number; satuan?: string }[] } | null;
}): string {
  const { tanggalKirim, jumlahPesanan, totalBox, tautan, pelanggan } = masukan;
  const tanggal = formatTanggal(tanggalKirim);
  const baris = ["Tersimpan.", `${tanggal}: ${jumlahPesanan} pesanan, ${totalBox} box.`];
  if (pelanggan) {
    const sapa = pelanggan.nama ? `Baik ${pelanggan.nama}` : "Baik";
    const item = pelanggan.item.map((i) => `${i.namaMenu} ${i.jumlah} ${i.satuan ?? "box"}`).join(" dan ");
    baris.push(`Teks untuk pelanggan: "${sapa}, pesanan ${item} untuk ${tanggal.replace(",", "")} sudah kami catat."`);
  }
  baris.push(`Lihat pesanan: ${tautan}`);
  return baris.join("\n");
}

export type PesananHariIni = Pick<
  PesananRingkas,
  "namaTampil" | "jamKirim" | "item" | "sisa" | "statusBayar"
> & { status?: PesananRingkas["status"] };

/** Balasan perintah "hari ini". Pesanan berstatus batal dilewati. */
export function teksHariIni(tanggal: string, pesanan: PesananHariIni[]): string {
  const jalan = pesanan
    .filter((p) => p.status !== "batal")
    .sort((a, b) => (a.jamKirim ?? "99").localeCompare(b.jamKirim ?? "99"));
  if (jalan.length === 0) return TEKS_HARI_INI_KOSONG;

  const box = jalan.reduce((t, p) => t + p.item.reduce((n, i) => n + i.jumlah, 0), 0);
  const baris = jalan.map((p) => {
    const item = p.item.map((i) => `${i.namaMenu} ${i.jumlah}`).join(" + ");
    const bayar =
      p.statusBayar === "lunas"
        ? "lunas"
        : `${p.statusBayar === "dp" ? "sisa" : "belum bayar"} ${formatUang(p.sisa)}`;
    return `${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} ${p.namaTampil}, ${item}, ${bayar}`;
  });
  return [`${formatTanggal(tanggal)}: ${jalan.length} pesanan, ${box} box`, ...baris].join("\n");
}

// "Tanya ke bot". Jawaban dirangkai program dari hasil pencarian; AI tidak menyusun kalimat.
export const TEKS_TANYA_KOSONG = "Belum ada pesanan yang cocok.";
export const TEKS_TANYA_WEB = "Untuk mencari pesanan, gunakan menu Pesanan.";

const BATAS_JAWABAN = 1024;
const LABEL_BAYAR: Record<PesananRingkas["statusBayar"], string> = { belum_bayar: "Belum bayar", dp: "DP", lunas: "Lunas" };
const LABEL_SARING_BAYAR = { belum_bayar: "belum bayar", dp: "DP", lunas: "lunas", belum_lunas: "belum lunas" } as const;

export type JawabanTanya = {
  saring: {
    nama: string | null;
    dari: string | null;
    sampai: string | null;
    statusBayar: keyof typeof LABEL_SARING_BAYAR | null;
  };
  pesanan: Pick<
    PesananRingkas,
    "namaTampil" | "tanggalKirim" | "jamKirim" | "cara" | "item" | "total" | "dibayar" | "sisa" | "statusBayar"
  >[];
  total: number;
  tautan: string;
};

/** Baris pertama mengulang isi pencarian agar pemilik bisa memeriksa tafsiran AI. */
function barisDicari({ nama, dari, sampai, statusBayar }: JawabanTanya["saring"]): string | null {
  const bagian: string[] = [];
  if (nama) bagian.push(nama);
  if (dari && sampai && dari === sampai) bagian.push(formatTanggal(dari));
  else if (dari && sampai) bagian.push(`${formatTanggal(dari)} sampai ${formatTanggal(sampai)}`);
  else if (dari) bagian.push(`mulai ${formatTanggal(dari)}`);
  else if (sampai) bagian.push(`sampai ${formatTanggal(sampai)}`);
  if (statusBayar) bagian.push(LABEL_SARING_BAYAR[statusBayar]);
  return bagian.length ? `Dicari: ${bagian.join("; ")}.` : null;
}

const teksItem = (item: JawabanTanya["pesanan"][number]["item"], pemisah: string) =>
  item.map((i) => `${i.namaMenu}${pemisah}${i.jumlah}`);

function bayarRingkas(p: JawabanTanya["pesanan"][number]): string {
  if (p.statusBayar === "lunas") return "lunas";
  return `${p.statusBayar === "dp" ? "DP, sisa" : "belum bayar"} ${formatUang(p.sisa)}`;
}

/** Jawaban pertanyaan pemilik, paling panjang 1024 karakter. Tautan selalu utuh. */
export function teksJawabanTanya({ saring, pesanan, total, tautan }: JawabanTanya): string {
  const baris: string[] = [];
  const dicari = barisDicari(saring);
  if (dicari) baris.push(dicari);

  if (pesanan.length === 0) {
    baris.push(TEKS_TANYA_KOSONG);
  } else if (pesanan.length === 1 && total === 1) {
    const [p] = pesanan;
    const cara = p.cara === "diambil" ? ", diambil" : p.cara === "diantar" ? ", diantar" : "";
    baris.push(
      p.namaTampil,
      `${formatTanggal(p.tanggalKirim)}, jam ${p.jamKirim ? formatJam(p.jamKirim) : "?"}${cara}`,
      ...teksItem(p.item, " x "),
      `Total: ${formatUang(p.total)}`,
      `Dibayar: ${formatUang(p.dibayar)}`,
      `Sisa: ${formatUang(p.sisa)}`,
      `Status: ${LABEL_BAYAR[p.statusBayar]}`,
    );
  } else {
    baris.push(`${total} pesanan cocok:`);
    for (const p of pesanan) {
      const jam = p.jamKirim ? ` ${formatJam(p.jamKirim)}` : "";
      baris.push(`- ${formatTanggal(p.tanggalKirim)}${jam} ${p.namaTampil}: ${teksItem(p.item, " ").join(", ")}; ${bayarRingkas(p)}`);
    }
    if (total > pesanan.length) baris.push(`dan ${total - pesanan.length} lainnya.`);
  }

  // Satu hasil menaut ke pesanan itu, selain itu ke daftar pesanan.
  const satuHasil = pesanan.length === 1 && total === 1;
  const penutup = `${satuHasil ? "Buka pesanan" : "Lihat daftar pesanan"}: ${tautan}`;
  const ruang = BATAS_JAWABAN - penutup.length - 1;
  const isi = baris.join("\n");
  return `${isi.length > ruang ? `${isi.slice(0, ruang - 3)}...` : isi}\n${penutup}`;
}
