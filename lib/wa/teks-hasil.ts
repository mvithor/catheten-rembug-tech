// Balasan hasil, penolakan, dan pemberitahuan bot (Spek 12). Satu jenis pesan, satu bentuk: baris pertama
// menyebut jenisnya, baris miring terakhir hanya ada bila pemilik perlu berbuat sesuatu.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { PesananRingkas } from "@/lib/kontrak";
import { baris, bersih, judulPesan, miring, potongAman, susunBlok, tebal } from "./format-wa";

// Konstanta di bagian ini juga dipakai jalur web (setujui, halaman Tambah): tetap teks polos.
export const TEKS_TANPA_PERUBAHAN = "Tidak ada yang berubah pada pesanan.";
export const TEKS_KARTU_TIDAK_BERLAKU = "Kartu ini sudah tidak berlaku.";
export const TEKS_BATAS_PEMAKAIAN = "Batas pemakaian per jam tercapai. Coba lagi nanti.";
export const TEKS_TANYA_WEB = "Untuk mencari pesanan, gunakan menu Pesanan.";

/** Pesan yang tidak diproses: alasan di baris pertama, jalan keluar (bila ada) di baris miring terakhir. */
export const tidakDiproses = (pokok: string, isi: string, tindakan?: string) =>
  susunBlok(judulPesan("TIDAK DIPROSES", pokok) + (isi ? `\n${isi}` : ""), tindakan && miring(tindakan));

export const TEKS_WA_KARTU_TIDAK_BERLAKU = tidakDiproses("Kartu lama", "Kartu ini sudah tidak berlaku.", "Ketuk tombol pada kartu terbaru.");
export const TEKS_WA_BATAS_PEMAKAIAN = tidakDiproses(
  "Batas tercapai", "Batas pemakaian per jam sudah tercapai.", "Coba lagi nanti, atau catat lewat menu Tambah di web.",
);
export const TEKS_WA_TIDAK_ADA_PERUBAHAN = judulPesan("TIDAK ADA YANG BERUBAH") + "\nTidak ada yang berubah pada pesanan.";
export const TEKS_BUKAN_PESANAN = tidakDiproses(
  "Di luar pesanan",
  "CATHETEN hanya mencatat pesanan dan menjawab soal pesanan.",
  'Teruskan chat pesanan pelanggan, atau tanya misalnya "besok masak apa?".',
);
export const TEKS_GAGAL_BACA = tidakDiproses("Gagal membaca", "Pesan belum berhasil dibaca.", "Kirim ulang, atau ketik isinya.");
export const TEKS_FORMAT_PESAN = tidakDiproses("Jenis pesan", "Pesan ini tidak bisa dibaca.", "Kirim teks, voice note, atau foto pesanan.");
export const TEKS_KARTU_TANPA_PERUBAHAN = susunBlok(
  judulPesan("TIDAK ADA YANG BERUBAH") + "\nTidak ada yang berubah pada kartu.",
  miring("Ketuk Setujui untuk menyimpan, atau tulis perubahannya."),
);
export const TEKS_KARTU_DIPERBARUI = tidakDiproses("Kartu lama", "Kartu ini sudah diganti yang lebih baru.", "Ketuk tombol pada kartu terbaru di bawah.");
export const TEKS_PERIKSA_KARTU_TERBARU = tidakDiproses(
  "Kartu lama", "Kartu ini sudah diperbarui.", "Periksa kartu terbaru di bawah, lalu ketuk tombol.",
);
export const TEKS_PUTUSAN_DITUNDA = tidakDiproses(
  "Ada pesan baru", "Ada pesan baru sebelum balasan ini, jadi belum ada yang diputuskan.", "Periksa kartu terbaru, lalu setujui atau tolak.",
);
/** Judul pesan yang mendahului teks siap teruskan ke pelanggan. */
export const TEKS_JUDUL_TANYA = susunBlok(
  judulPesan("TERUSKAN KE PELANGGAN"), miring("Tekan lama pesan berikut, lalu Teruskan."),
);

export const teksUbah = (tautan: string) => baris(judulPesan("UBAH", "Kartu"), `Buka tautan ini untuk membetulkan: ${tautan}`);
/** Teks "ya"/"tolak" tanpa tombol saat beberapa kartu menunggu: tidak ada yang diputus. */
export const teksKartuAmbigu = (jumlah: number) => susunBlok(
  baris(judulPesan("PERLU JAWABAN", "Kartu mana"), `Ada ${jumlah} kartu menunggu.`),
  miring("Ketuk tombol pada kartu yang dimaksud."),
);
export const teksDrafSudahDitolak = (jam: string) => tidakDiproses(
  "Sudah ditolak", `Draf ini sudah ditolak pukul ${formatJam(jam)}. Tidak ada yang disimpan.`,
  "Teruskan ulang chat-nya bila ingin mencatat lagi.",
);
export const teksPesananSudahTersimpan = (masukan: { nama: string | null; jam: string; tautan: string }) => susunBlok(
  baris(
    judulPesan("SUDAH TERSIMPAN", masukan.nama ? `Pesanan ${masukan.nama}` : "Pesanan"),
    `Disimpan pukul ${formatJam(masukan.jam)}. Tidak ada yang berubah.`,
  ),
  `Untuk mengubah atau membatalkan, buka: ${masukan.tautan}`,
);
export const teksUbahSudahTersimpan = (tautan: string) => susunBlok(
  baris(judulPesan("SUDAH TERSIMPAN", "Pesanan"), "Pesanan sudah tersimpan, jadi kartu ini tidak bisa mengubahnya."),
  `Ubah lewat tautan ini: ${tautan}`,
);

type ItemTersimpan = { namaMenu: string; jumlah: number; satuan?: string };
const satuanItem = (i: ItemTersimpan) => bersih(i.satuan) || "box";
/** "Paket A × 30 box", jumlah ditebalkan. */
export const tulisItemTebal = (i: ItemTersimpan) => `${bersih(i.namaMenu)} × ${tebal(`${i.jumlah} ${satuanItem(i)}`)}`;
const tulisItem = (item: ItemTersimpan[]) => item.map((i) => `${bersih(i.namaMenu)} ${i.jumlah} ${satuanItem(i)}`).join(" dan ");

/** "249 box, 10 porsi": jumlah per satuan, box lebih dulu. */
export function tulisJumlahSatuan(item: ItemTersimpan[]): string {
  const total = new Map<string, number>([["box", 0]]);
  for (const i of item) total.set(satuanItem(i), (total.get(satuanItem(i)) ?? 0) + i.jumlah);
  const bagian = [...total].filter(([satuan, jumlah]) => jumlah > 0 || (satuan === "box" && total.size === 1));
  return bagian.map(([satuan, jumlah]) => `${jumlah} ${satuan}`).join(", ");
}

type Bayar = Pick<PesananRingkas, "total" | "sisa" | "statusBayar">;
/** "belum bayar", "lunas", atau "sisa Rp200.000" untuk DP. */
const keadaanBayar = ({ sisa, statusBayar }: Pick<Bayar, "sisa" | "statusBayar">) =>
  statusBayar === "lunas" ? "lunas" : statusBayar === "dp" ? `sisa ${tebal(formatUang(sisa))}` : "belum bayar";
const barisTotal = (bayar: Bayar) => `Total ${tebal(formatUang(bayar.total))} · ${keadaanBayar(bayar)}`;
const sisaTulis = (sisa: number) => tebal(sisa > 0 ? formatUang(sisa) : `${formatUang(0)}, lunas`);
const barisLihat = (tautan: string) => `Lihat pesanan: ${tautan}`;

/**
 * Balasan setelah Setujui pesanan baru, dua pesan. `pemilik` memuat tautan masuk; `pelanggan` hanya teks siap
 * diteruskan, tanpa tautan (tautan masuk memberi akses dasbor). `pesanan` diisi bila pesanannya
 * masih aktif; `untukPelanggan` hanya untuk pesanan baru.
 */
export function teksTersimpan(masukan: {
  tanggalKirim: string;
  jumlahPesanan: number;
  /** Semua item pesanan aktif pada tanggal kirim. */
  itemHarian: ItemTersimpan[];
  tautan: string;
  pesanan?: { nama: string | null; item: ItemTersimpan[]; bayar?: Bayar } | null;
  untukPelanggan?: boolean;
}): { pemilik: string; pelanggan: string | null } {
  const { tanggalKirim, jumlahPesanan, itemHarian, tautan, pesanan } = masukan;
  const tanggal = formatTanggal(tanggalKirim);
  const tanggalSingkat = tanggal.replace(",", "");
  const pelanggan = pesanan && masukan.untukPelanggan
    ? `${bersih(pesanan.nama) ? `Baik ${bersih(pesanan.nama)}` : "Baik"}, pesanan ${tulisItem(pesanan.item)} untuk ${tanggalSingkat} sudah kami catat.`
    : null;
  const pemilik = susunBlok(
    baris(
      judulPesan("TERSIMPAN", pesanan ? `Pesanan ${pesanan.nama ?? ""}`.trim() : null),
      pesanan && `${tebal(tanggal)} · ${pesanan.item.map(tulisItemTebal).join(", ")}`,
      pesanan?.bayar && barisTotal(pesanan.bayar),
    ),
    baris(`Hari itu: ${jumlahPesanan} pesanan, ${tulisJumlahSatuan(itemHarian)}`, barisLihat(tautan)),
    pelanggan && miring("Pesan di atas bisa diteruskan ke pelanggan."),
  );
  return { pemilik, pelanggan };
}

/** Setelah Setujui perubahan pesanan: hanya yang berubah, lalu total dan sisa baru. */
export function teksTersimpanUbah(masukan: {
  nama: string | null; tanggalKirim: string; item: ItemTersimpan[]; bayar: Bayar; tautan: string;
  jam?: string | null; alamat?: string | null;
}): string {
  const { nama, tanggalKirim, item, bayar, tautan, jam, alamat } = masukan;
  return susunBlok(
    baris(
      judulPesan("TERSIMPAN", `Perubahan pesanan ${nama ?? ""}`.trim()),
      tebal(formatTanggal(tanggalKirim)),
    ),
    baris(
      ...item.map(tulisItemTebal),
      jam && `Jam ${tebal(formatJam(jam))}`,
      alamat && `Alamat ${tebal(potongAman(bersih(alamat), 120))}`,
    ),
    baris(barisTotal(bayar), barisLihat(tautan)),
  );
}

/** Setelah Setujui pembayaran: yang dibayar dan sisanya. */
export function teksTersimpanBayar(masukan: { nama: string | null; jumlah: number; sisa: number; tautan: string }): string {
  const { nama, jumlah, sisa, tautan } = masukan;
  return susunBlok(
    baris(judulPesan("TERSIMPAN", `Pembayaran ${nama ?? ""}`.trim()), `Bayar ${tebal(formatUang(jumlah))}`, `Sisa ${sisaTulis(sisa)}`),
    barisLihat(tautan),
  );
}

/** Setelah Setujui batal. Pembayaran yang sudah masuk disebut karena perlu dikembalikan. */
export function teksDibatalkan(masukan: {
  nama: string | null; tanggalKirim: string; item: ItemTersimpan[]; dibayar: number; tautan: string;
}): string {
  const { nama, tanggalKirim, item, dibayar, tautan } = masukan;
  return susunBlok(
    baris(
      judulPesan("DIBATALKAN", `Pesanan ${nama ?? ""}`.trim()),
      `${tebal(formatTanggal(tanggalKirim))} · ${item.map(tulisItemTebal).join(", ")}`,
    ),
    dibayar > 0 && miring(`Sudah dibayar ${formatUang(dibayar)}, perlu dikembalikan.`),
    barisLihat(tautan),
  );
}

/** Setelah Tolak. `nama` kosong bila tidak diketahui; `usaha` untuk perubahan data pelanggan atau menu. */
export function teksDitolak(masukan: { nama?: string | null; usaha?: boolean } = {}): string {
  const nama = bersih(masukan.nama);
  return baris(
    judulPesan("DIBUANG"),
    masukan.usaha ? "Perubahan data tidak disimpan." : `Draf pesanan${nama ? ` ${nama}` : ""} tidak disimpan.`,
  );
}

export type PesananHariIni = Pick<PesananRingkas, "namaTampil" | "jamKirim" | "sisa" | "statusBayar"> & {
  status?: PesananRingkas["status"];
  item: (PesananRingkas["item"][number] & { satuan?: string })[];
};

/** Balasan perintah "hari ini". Pesanan berstatus batal dilewati. Item tanpa satuan dihitung box. */
export function teksHariIni(tanggal: string, pesanan: PesananHariIni[]): string {
  const judul = judulPesan("HARI INI", formatTanggal(tanggal));
  const jalan = pesanan
    .filter((p) => p.status !== "batal")
    .sort((a, b) => (a.jamKirim ?? "99").localeCompare(b.jamKirim ?? "99"));
  if (jalan.length === 0) return baris(judul, "Tidak ada pesanan untuk hari ini.");

  const rincian = jalan.map((p) => {
    const item = p.item.map((i) => `${bersih(i.namaMenu)} × ${i.jumlah}${bersih(i.satuan) && bersih(i.satuan) !== "box" ? ` ${bersih(i.satuan)}` : ""}`).join(" + ");
    const bayar = p.statusBayar === "lunas" ? "lunas"
      : `${p.statusBayar === "dp" ? "sisa" : "belum bayar"} ${tebal(formatUang(p.sisa))}`;
    return `${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} · ${tebal(p.namaTampil)} · ${item} · ${bayar}`;
  });
  return susunBlok(
    baris(judul, `${tebal(`${jalan.length} pesanan`)} · ${tebal(tulisJumlahSatuan(jalan.flatMap((p) => p.item)))}`),
    rincian.join("\n"),
  );
}
