// Jawaban "Tanya ke bot" (Spek 12). Dirangkai program dari hasil lib/layanan/tanya; AI tidak menyusun
// kalimat atau angka. Tiap balasan paling panjang 1024 karakter dengan tautan utuh.
// Tata letak: judul = yang ditanyakan, angka utama di baris kedua, rincian di bawahnya, tautan paling akhir.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { Draf, JenisDraf, PesananRingkas } from "@/lib/kontrak";
import { UMUR_TAUTAN_MENIT } from "@/lib/layanan/masuk";
import type { SaringTanya } from "@/lib/layanan/tanya/formulir";
import type { Jawaban } from "@/lib/layanan/tanya/jawaban";
import { teksKapasitas } from "@/lib/periksa/kapasitas";
import { jamJakarta, tanggalJakarta } from "@/lib/periksa/tanggal";
import { baris, bernomor, bersih, judulPesan, miring, potongAman, susunBlok, tebal } from "./format-wa";

export const TEKS_TANYA_KOSONG = "Belum ada pesanan yang cocok.";
export const TEKS_TAGIHAN_BERIKUT = "Pesan berikut siap diteruskan ke pelanggan. Tekan lama, lalu Teruskan.";
export const TEKS_TAGIHAN_PANJANG = "Teks tagihan terlalu panjang untuk chat. Salin dari halaman pesanan.";
export const TEKS_BUKAN_LABA = "CATHETEN mencatat penjualan, bukan laba, karena biaya bahan belum dicatat.";
export const TEKS_PESANAN_BATAL = "Pesanan yang dibatalkan tidak dirinci lewat chat. Lihat tab Semua di halaman Pesanan.";
export const teksUbahDiWeb = (tautan: string) =>
  susunBlok(baris(judulPesan("TIDAK DIPROSES", "Ubah di web"), "Belum bisa diubah lewat chat."), `Ubah di web: ${tautan}`);
export const teksGagalJawab = (tautan: string) =>
  susunBlok(baris(judulPesan("TIDAK DIPROSES", "Belum bisa dijawab"), "Maaf, belum bisa dijawab sekarang."), `Buka dasbor: ${tautan}`);
/** Balasan perintah WEB: tautan masuk, berlaku sebentar. */
export const teksTautanMasuk = (tautan: string) =>
  baris(judulPesan("MASUK DASBOR"), tautan, miring(`Tautan berlaku ${UMUR_TAUTAN_MENIT} menit.`));

const BATAS_JAWABAN = 1024;
const MAKS_DETAIL = 5;
const MAKS_BARIS = 150;
const LABEL_BAYAR: Record<PesananRingkas["statusBayar"], string> = { belum_bayar: "belum bayar", dp: "DP", lunas: "lunas" };
const LABEL_SARING_BAYAR = { belum_bayar: "belum bayar", dp: "DP", lunas: "lunas", belum_lunas: "belum lunas" } as const;
const LABEL_DRAF: Record<JenisDraf, string> = {
  pesanan_baru: "Pesanan baru", ubah: "Ubah pesanan", batal: "Batalkan pesanan", info_bayar: "Pembayaran",
  ubah_pelanggan: "Perubahan pelanggan", ubah_menu: "Perubahan menu", selesai: "Tandai selesai",
};

/** Memotong di batas baris supaya tanda format tidak menggantung; satu baris tunggal dipotong di batas kata. */
function potong(teks: string, batas: number) {
  if (teks.length <= batas) return teks;
  const sisa = teks.slice(0, batas - 2);
  const akhir = sisa.lastIndexOf("\n");
  return akhir > 0 ? `${sisa.slice(0, akhir).trimEnd()}\n…` : potongAman(teks, batas);
}

/** "Des 2026", diturunkan dari format K6. */
const bulanTahun = (bulan: string) => `${formatTanggal(`${bulan}-01`).split(" ").at(-1)} ${bulan.slice(0, 4)}`;

function teksRentang(dari: string | null, sampai: string | null): string | null {
  if (dari && sampai && dari === sampai) return formatTanggal(dari);
  if (dari && sampai) return `${formatTanggal(dari)} sampai ${formatTanggal(sampai)}`;
  if (dari) return `mulai ${formatTanggal(dari)}`;
  return sampai ? `sampai ${formatTanggal(sampai)}` : null;
}

/** Baris pertama mengulang isi pencarian agar pemilik bisa memeriksa tafsiran AI. */
function barisDicari({ nama, dari, sampai, statusBayar, menu }: SaringTanya): string[] {
  const bagian = [
    nama && bersih(nama), teksRentang(dari, sampai), statusBayar && LABEL_SARING_BAYAR[statusBayar], menu && `pesanan berisi ${bersih(menu)}`,
  ].filter(Boolean);
  return bagian.length ? [miring(`Dicari: ${bagian.join("; ")}.`)] : [];
}

/** Item dari data pesanan; `satuan` ada bila pemanggil sudah mencocokkannya dengan menu. */
type ItemJawab = PesananRingkas["item"][number] & { satuan?: string | null };
/** "25 box", atau "25" saja bila satuannya tidak diketahui. Satuan tidak pernah ditebak. */
const jumlahSatuan = (jumlah: number, satuan?: string | null) => (bersih(satuan) ? `${jumlah} ${bersih(satuan)}` : String(jumlah));

const teksItem = (item: PesananRingkas["item"], pemisah: string) => item.map((i) => `${bersih(i.namaMenu)}${pemisah}${i.jumlah}`);
const itemBox = (item: ItemJawab[]) => item.map((i) => `${bersih(i.namaMenu)} × ${tebal(jumlahSatuan(i.jumlah, i.satuan))}`);

const namaRingkas = (nama: string) => tebal(potongAman(bersih(nama), 40));

/** Item yang muat dalam `ruang` karakter: yang berlebih diganti "dan N lainnya"; satu item pun tak muat dipotong di batas kata. */
function muatItem(item: string[], pemisah: string, ruang: number) {
  const penuh = item.join(pemisah);
  if (penuh.length <= ruang) return penuh;
  const lain = (n: number) => (pemisah === ", " ? `, dan ${n} lainnya` : `${pemisah}${n} lainnya`);
  for (let n = item.length - 1; n >= 1; n--) {
    const teks = `${item.slice(0, n).join(pemisah)}${lain(item.length - n)}`;
    if (teks.length <= ruang) return teks;
  }
  const akhir = item.length > 1 ? lain(item.length - 1) : "";
  return `${potongAman(item[0], Math.max(ruang - akhir.length, 12))}${akhir}`;
}

/** Satu baris daftar: `awal`, item, dan `akhir` (bagian bayar atau total) dengan batas MAKS_BARIS. Hanya item yang diringkas. */
function barisItem(awal: string, item: string[], pemisah: string, akhir: string) {
  const ruang = MAKS_BARIS - awal.length - akhir.length - 6;
  return `${awal} · ${muatItem(item, pemisah, Math.max(ruang, 30))} · ${akhir}`;
}

function bayarRingkas(p: PesananRingkas): string {
  if (p.statusBayar === "lunas") return "lunas";
  return `${p.statusBayar === "dp" ? "DP, sisa" : "belum bayar"} ${tebal(formatUang(p.sisa))}`;
}

function barisPesanan(p: PesananRingkas): string {
  const jam = p.jamKirim ? ` · ${formatJam(p.jamKirim)}` : "";
  return barisItem(`${formatTanggal(p.tanggalKirim)}${jam} · ${namaRingkas(p.namaTampil)}`, teksItem(p.item, " "), ", ", bayarRingkas(p));
}

const barisTotalSisa = (sisa: number, banyak: number) => `Total belum dibayar ${tebal(formatUang(sisa))} dari ${banyak} pesanan`;

type Susunan = {
  judul: string;
  /** Angka utama dan keterangan di bawah judul. */
  utama?: string[];
  /** Rincian yang menempel di blok utama dan boleh diringkas ("dan N lainnya"), mis. item satu pesanan. */
  isi?: string[];
  /** Paling banyak lima yang ditampilkan. */
  detail?: string[];
  /** Detail diberi nomor. */
  urut?: boolean;
  /** Jumlah semua hasil, untuk "dan N lainnya". */
  total?: number;
  /** Tidak pernah terpotong, misalnya baris total. */
  ekor?: string[];
  /** Baris miring: yang perlu dilakukan pemilik. */
  tindakan?: string;
  tombol: string;
};

/**
 * Bila kepanjangan, hanya rincian dan detail yang diringkas ("dan N lainnya"); ekor, tindakan, dan tautan
 * tetap utuh. Baris detail dipotong di batas kata, tidak di dalam format dan tidak di tengah angka.
 */
function susun({ judul, utama = [], isi = [], detail = [], urut = false, total = detail.length, ekor = [], tindakan, tombol }: Susunan, tautan: string): string {
  const penutup = susunBlok(ekor.length ? ekor.join("\n") : null, tindakan && miring(tindakan), `${tombol}: ${tautan}`);
  const semua = detail.slice(0, MAKS_DETAIL).map((satu) => potongAman(satu, MAKS_BARIS));
  const rakit = (banyakIsi: number, banyakDetail: number) => {
    const tampil = semua.slice(0, banyakDetail);
    const lainDetail = total > tampil.length && tampil.length ? `dan ${total - tampil.length} lainnya` : null;
    const tampilIsi = isi.slice(0, banyakIsi);
    const lainIsi = isi.length > banyakIsi ? `dan ${isi.length - banyakIsi} lainnya` : null;
    return susunBlok(
      baris(judul, ...utama, ...tampilIsi, lainIsi),
      tampil.length ? baris(urut ? bernomor(tampil) : tampil.join("\n"), lainDetail) : null,
    );
  };
  const batas = BATAS_JAWABAN - penutup.length - 2;
  for (let n = semua.length; n >= Math.min(1, semua.length); n--) {
    for (let m = isi.length; m >= Math.min(1, isi.length); m--) {
      const teks = rakit(m, n);
      if (teks.length <= batas) return `${teks}\n\n${penutup}`;
    }
  }
  return `${potong(rakit(Math.min(1, isi.length), Math.min(1, semua.length)), batas)}\n\n${penutup}`;
}

const JUDUL_SUBJEK = { pesanan: "PESANAN", pelanggan: "PELANGGAN", menu: "MENU" } as const;

function jawabanPesanan(j: Extract<Jawaban, { jenis: "pesanan" }>, tautan: string): string {
  const dicari = barisDicari(j.saring);
  const [p] = j.pesanan;
  if (j.total === 1 && p) {
    const cara = p.cara === "diambil" ? " · diambil" : p.cara === "diantar" ? " · diantar" : "";
    return susun({
      judul: judulPesan("PESANAN", p.namaTampil),
      utama: [
        ...dicari,
        `${tebal(formatTanggal(p.tanggalKirim))}, jam ${p.jamKirim ? tebal(formatJam(p.jamKirim)) : "?"}${cara}`,
      ],
      isi: itemBox(p.item),
      ekor: [
        `Total ${tebal(formatUang(p.total))}`,
        `Dibayar ${formatUang(p.dibayar)}`,
        `Sisa ${tebal(formatUang(p.sisa))} · ${LABEL_BAYAR[p.statusBayar]}`,
      ],
      tombol: "Buka pesanan",
    }, tautan);
  }
  return susun({
    judul: judulPesan("PESANAN"),
    utama: [...dicari, j.total ? `${tebal(`${j.total} pesanan`)} cocok` : TEKS_TANYA_KOSONG],
    detail: j.pesanan.map(barisPesanan),
    urut: true,
    total: j.total,
    ekor: j.totalSisa === null ? [] : [barisTotalSisa(j.totalSisa, j.total)],
    tombol: "Lihat daftar pesanan",
  }, tautan);
}

function barisDraf(draf: Draf): string {
  if (draf.data.perubahanUsaha) return `${LABEL_DRAF[draf.jenis]} · ${tebal(draf.data.perubahanUsaha.nama)}`;
  const namaGagal = draf.pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus);
  const nama = namaGagal ? "nama belum jelas" : draf.data.pelanggan.nama ?? draf.sasaran?.namaTampil ?? "tanpa nama";
  const item = draf.data.item.length
    ? draf.data.item.map((i) => {
      const selisih = i.selisih ? `${i.selisih > 0 ? "+" : ""}${i.selisih}` : "?";
      return `${bersih(i.menu ?? i.teks ?? "menu ?")} ${i.jumlah ?? selisih}`;
    })
    : teksItem(draf.sasaran?.item ?? [], " ");
  const tanggal = draf.data.kirim.tanggal ?? draf.sasaran?.tanggalKirim;
  return [`${LABEL_DRAF[draf.jenis]} · ${tebal(nama)}`, item.join(", "), tanggal && formatTanggal(tanggal)].filter(Boolean).join(" · ");
}

function jawabanPenjualan(j: Extract<Jawaban, { jenis: "penjualan" }>, tautan: string): string {
  const { data, topik } = j;
  const bulan = bulanTahun(j.bulan);
  const milik = j.nama ? `${j.nama}, ${bulan}` : bulan;
  const laba = topik === "laba" ? [miring(TEKS_BUKAN_LABA)] : [];
  const catatan = [
    ...(j.rentang === "lintas" ? [`Penjualan dihitung per bulan. Yang ditampilkan hanya ${bulan}, bulan tanggal akhir.`] : []),
    ...(j.rentang === "sebagian" ? ["Angka Penjualan dihitung per bulan penuh, menurut tanggal kirim."] : []),
    ...(j.menu ? ["Penjualan belum bisa disaring per menu. Angka ini untuk semua menu."] : []),
  ].map((teks) => miring(teks));
  const tombol = "Lihat Penjualan";
  if (!data.jumlahPesanan) {
    const kosong = j.nama ? `Belum ada penjualan ${bulan} dari ${bersih(j.nama)}.` : `Belum ada penjualan ${bulan}.`;
    return susun({ judul: judulPesan("PENJUALAN", milik), utama: [...laba, kosong], ekor: catatan, tombol }, tautan);
  }
  if (topik === "menu_terlaris") {
    return susun({
      judul: judulPesan("MENU TERLARIS", milik),
      detail: data.menuTerlaris.map((m: (typeof data.menuTerlaris)[number] & { satuan?: string | null }) =>
        `${bersih(m.namaMenu)} · ${tebal(jumlahSatuan(m.jumlah, m.satuan))} · ${formatUang(m.nilai)}`),
      urut: true,
      ekor: catatan,
      tombol,
    }, tautan);
  }
  if (topik === "pelanggan_terbesar") {
    const teratas = data.pelangganTerbesar.slice(0, MAKS_DETAIL);
    return susun({
      judul: judulPesan("PELANGGAN TERBESAR", milik),
      detail: teratas.map((p) => `${tebal(p.nama)} · ${tebal(formatUang(p.nilai))} · ${p.pesanan} pesanan`),
      urut: true,
      ekor: catatan,
      tombol,
    }, tautan);
  }
  return susun({
    judul: judulPesan("PENJUALAN", milik),
    utama: [
      ...laba,
      `Penjualan ${tebal(formatUang(data.penjualan))}`,
      `${data.jumlahPesanan} pesanan · ${data.jumlahBox} box`,
      `\nSudah masuk ${tebal(formatUang(data.uangMasuk))}`,
      `Belum dibayar ${tebal(formatUang(data.belumDibayar))}`,
    ],
    ekor: catatan,
    tombol,
  }, tautan);
}

function jawabanPelanggan(j: Extract<Jawaban, { jenis: "pelanggan" }>, tautan: string): string {
  const p = j.pelanggan;
  const alamat = p.alamat ? `Alamat: ${bersih(p.alamat)}` : "Alamat belum tercatat.";
  const pesanan = p.pesanan
    ? [`Sudah pesan ${tebal(`${p.pesanan} kali`)}, total ${tebal(formatUang(p.nilai))}.`, `Belum dibayar ${tebal(formatUang(p.belumLunas))}`]
    : ["Belum ada pesanan tercatat."];
  const telepon = p.telepon ? [`Telepon: ${bersih(p.telepon)}`] : [];
  const utama = j.topik === "alamat" ? [alamat, ...telepon] : [...pesanan, alamat, ...telepon];
  const ekor = j.sepanjangWaktu && j.topik !== "alamat"
    ? [miring("Angka pelanggan dihitung dari semua waktu, bukan hanya tanggal yang disebut.")]
    : [];
  return susun({ judul: judulPesan("PELANGGAN", p.nama), utama, ekor, tombol: "Lihat Pelanggan" }, tautan);
}

function jawabanMenu(j: Extract<Jawaban, { jenis: "menu" }>, tautan: string): string {
  const tombol = "Lihat Menu";
  const harga = (m: (typeof j.menu)[number]) =>
    `${tebal(formatUang(m.harga))} per ${bersih(m.satuan)}${m.aktif ? "" : " (tidak aktif)"}`;
  if (!j.menu.length) return susun({ judul: judulPesan("MENU"), utama: ["Belum ada menu aktif. Isi lewat halaman Menu."], tombol }, tautan);
  if (j.diminta && j.menu.length === 1) {
    const [satu] = j.menu;
    return susun({ judul: judulPesan("HARGA", satu.nama), utama: [harga(satu), ...(satu.isi ? [`Isi: ${bersih(satu.isi)}`] : [])], tombol }, tautan);
  }
  return susun({
    judul: judulPesan("MENU", j.diminta ? `cocok dengan "${bersih(j.diminta)}"` : undefined),
    utama: j.diminta ? [] : [`${tebal(`${j.menu.length} menu`)} aktif`],
    detail: j.menu.map((m) => `${bersih(m.nama)} · ${harga(m)}`),
    tombol,
  }, tautan);
}

/** `teruskan`: banyaknya teks tagihan utuh yang muat di pesan kedua. */
function pesanUtama(j: Jawaban, tautan: string, teruskan: number): string {
  switch (j.jenis) {
    case "tidak_ada": {
      const sebutan = j.subjek === "menu" ? `menu bernama ${bersih(j.nama)}` : `${j.subjek} atas nama ${bersih(j.nama)}`;
      const tombol = j.tujuan === "/cek" ? "Lihat Perlu dicek"
        : j.subjek === "menu" ? "Lihat Menu" : j.subjek === "pelanggan" ? "Lihat Pelanggan" : "Lihat daftar pesanan";
      const kepala = j.tujuan === "/cek" ? `Tidak ada yang perlu dicek atas nama ${bersih(j.nama)}.` : `Tidak ada ${sebutan}.`;
      return susun({
        judul: judulPesan(j.tujuan === "/cek" ? "PERLU DICEK" : JUDUL_SUBJEK[j.subjek], j.nama),
        utama: [kepala, ...(j.saran.length ? [`Maksudnya ${j.saran.map(tebal).join(" atau ")}?`] : [])],
        tindakan: j.saran.length ? "Tanyakan lagi dengan nama itu." : undefined,
        tombol,
      }, tautan);
    }
    case "pilih":
      return susun({
        judul: judulPesan(JUDUL_SUBJEK[j.subjek], j.nama),
        utama: [`Ada ${tebal(`${j.pilihan.length} ${j.subjek}`)} yang cocok:`],
        detail: j.pilihan.map((satu) => bersih(satu)),
        urut: true,
        ekor: j.senama ? ["Namanya sama. Buka halaman Pelanggan untuk melihat masing-masing."] : [],
        tindakan: j.senama ? undefined : "Tanyakan lagi dengan nama lengkapnya.",
        tombol: j.subjek === "menu" ? "Lihat Menu" : "Lihat Pelanggan",
      }, tautan);
    case "pesanan":
      return jawabanPesanan(j, tautan);
    case "belum_bayar":
      return susun({
        judul: judulPesan("BELUM DIBAYAR"),
        utama: [
          // Saringan tanggal, menu, atau "belum bayar sama sekali" diulang agar total tidak disalahartikan.
          ...(j.saring.dari || j.saring.sampai || j.saring.menu || j.saring.statusBayar === "belum_bayar"
            ? barisDicari(j.saring)
            : []),
          j.total ? `${tebal(formatUang(j.totalSisa))} dari ${j.total} pesanan` : "Tidak ada pesanan yang belum dibayar.",
        ],
        detail: j.pesanan.map((p) => `${tebal(p.namaTampil)} · ${formatTanggal(p.tanggalKirim)} · ${
          p.statusBayar === "dp" ? "DP, sisa " : ""}${tebal(formatUang(p.sisa))}`),
        urut: true,
        total: j.total,
        tombol: "Daftar lengkap",
      }, tautan);
    case "tagihan": {
      const rentang = teksRentang(j.dari, j.sampai);
      const keterangan = [rentang && `Kirim ${rentang}`, j.menu && `Berisi ${bersih(j.menu)}`].filter(Boolean).join(" · ");
      if (!j.total) {
        return susun({
          judul: judulPesan("TAGIHAN", j.nama),
          utama: [...(keterangan ? [keterangan] : []), "Tidak ada sisa pembayaran."],
          tombol: "Lihat daftar pesanan",
        }, tautan);
      }
      // Teks yang tidak ikut selalu disebut; tidak ada tagihan yang hilang diam-diam.
      const penanda = !teruskan
        ? TEKS_TAGIHAN_PANJANG
        : teruskan < j.total
          ? `Teks tagihan di pesan berikut hanya untuk ${teruskan} dari ${j.total} pesanan. Sisanya salin dari halaman pesanan.`
          : TEKS_TAGIHAN_BERIKUT;
      const [satu] = j.pesanan;
      return susun({
        judul: judulPesan("TAGIHAN", j.nama),
        utama: [
          ...(keterangan ? [keterangan] : []),
          j.total === 1 && satu ? `Sisa ${tebal(formatUang(j.totalSisa))} dari ${formatUang(satu.total)}` : barisTotalSisa(j.totalSisa, j.total),
        ],
        detail: j.total === 1 ? [] : j.pesanan.map((p) =>
          barisItem(formatTanggal(p.tanggalKirim), teksItem(p.item, " "), ", ", `total ${formatUang(p.total)} · ${bayarRingkas(p)}`)),
        urut: true,
        total: j.total,
        tindakan: penanda,
        tombol: j.total === 1 ? "Buka pesanan" : "Lihat daftar pesanan",
      }, tautan);
    }
    case "jadwal": {
      const tanggal = formatTanggal(j.tanggal);
      const judul = judulPesan("JADWAL", j.menu ? `${tanggal}, ${j.menu}` : tanggal);
      const utama = j.total
        ? j.menu
          ? `${tebal(`${j.total} pesanan`)} berisi ${bersih(j.menu)} · ${tebal(`${j.totalBox} box`)}`
          : `${tebal(`${j.total} pesanan`)} · ${tebal(teksKapasitas(j.totalBox, j.kapasitas, j.kapasitasSatuan) ?? `${j.totalBox} box`)}`
        : `Belum ada kiriman${j.menu ? ` ${bersih(j.menu)}` : ""} untuk tanggal ini.`;
      return susun({
        judul,
        utama: [utama],
        detail: j.pesanan.map((p) =>
          barisItem(`${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} · ${namaRingkas(p.namaTampil)}`, teksItem(p.item, " "), " + ", bayarRingkas(p))),
        total: j.total,
        tombol: "Lihat jadwal",
      }, tautan);
    }
    case "daftar_masak": {
      const tanggal = formatTanggal(j.tanggal);
      const judul = judulPesan("DAFTAR MASAK", j.menu ? `${tanggal}, ${j.menu}` : tanggal);
      return susun({
        judul,
        utama: [j.daftar.length
          ? `Total ${tebal(teksKapasitas(j.totalBox, j.kapasitas, j.kapasitasSatuan) ?? `${j.totalBox} box`)}`
          : j.menu
            ? `Belum ada ${bersih(j.menu)} yang perlu dimasak.`
            : "Belum ada yang perlu dimasak. Belum ada pesanan disetujui untuk tanggal itu."],
        detail: j.daftar.map((m: (typeof j.daftar)[number] & { satuan?: string | null }) =>
          `${bersih(m.namaMenu)} · ${tebal(jumlahSatuan(m.jumlah, m.satuan))}`),
        ekor: j.perHari ? [miring("Daftar masak dihitung per hari. Sebut tanggalnya untuk hari lain.")] : [],
        tombol: "Lihat Hari ini",
      }, tautan);
    }
    case "uang_masuk": {
      const rentang = j.hariIni ? "hari ini" : teksRentang(j.dari, j.sampai);
      const kiriman = j.kiriman
        ? [`Untuk kiriman ${rentang} (sama dengan halaman Hari ini): sudah masuk ${tebal(formatUang(j.kiriman.masuk))}, belum dibayar ${tebal(formatUang(j.kiriman.belum))}`]
        : [];
      return susun({
        judul: judulPesan("UANG MASUK", rentang),
        utama: [`Diterima ${tebal(formatUang(j.jumlah))} (menurut tanggal bayar)`, ...kiriman],
        detail: j.pembayaran.map((p) => `${tebal(p.nama)} · ${formatUang(p.jumlah)}`),
        urut: true,
        total: j.total,
        ekor: j.dariBatal ? [`Termasuk ${formatUang(j.dariBatal)} dari pesanan yang sudah dibatalkan.`] : [],
        tombol: j.tujuan === "/" ? "Lihat Hari ini" : "Lihat pesanan",
      }, tautan);
    }
    case "penjualan":
      return jawabanPenjualan(j, tautan);
    case "pelanggan":
      return jawabanPelanggan(j, tautan);
    case "daftar_pelanggan":
      return susun({
        judul: judulPesan("PELANGGAN"),
        utama: [j.total ? `${tebal(`${j.total} pelanggan`)} tercatat` : "Belum ada pelanggan tercatat."],
        detail: j.pelanggan.map((p) => `${tebal(p.nama)} · ${p.pesanan} pesanan`),
        urut: true,
        total: j.total,
        tombol: "Lihat Pelanggan",
      }, tautan);
    case "menu":
      return jawabanMenu(j, tautan);
    case "belum_dicek": {
      const rentang = teksRentang(j.dari, j.sampai);
      const untuk = rentang ? ` untuk kirim ${rentang}` : "";
      return susun({
        judul: judulPesan("PERLU DICEK"),
        utama: [j.draf.length ? `${tebal(`${j.draf.length} kartu`)} menunggu${untuk}` : `Tidak ada yang perlu dicek${untuk}.`],
        detail: j.draf.map(barisDraf),
        urut: true,
        ekor: j.tanpaTanggal ? [`Ada ${j.tanpaTanggal} lagi yang belum punya tanggal kirim.`] : [],
        tombol: "Lihat Perlu dicek",
      }, tautan);
    }
    case "riwayat":
      return susun({
        judul: judulPesan("RIWAYAT", j.nama),
        utama: [
          ...(j.tanggalDiabaikan ? [miring("Riwayat belum bisa disaring menurut tanggal. Berikut yang terbaru.")] : []),
          !j.total ? `Belum ada riwayat${j.nama ? ` pesanan ${bersih(j.nama)}` : " perubahan"}.` : "Perubahan terbaru:",
        ],
        detail: j.riwayat.map((r) => {
          const waktu = new Date(r.waktu);
          const kirim = r.tanggalKirim ? ` (kirim ${formatTanggal(r.tanggalKirim)})` : "";
          return `${formatTanggal(tanggalJakarta(waktu))} ${formatJam(jamJakarta(waktu))}${kirim} · ${bersih(r.keterangan)}`;
        }),
        total: j.total,
        tombol: j.tujuan === "/" ? "Lihat Hari ini" : "Buka pesanan",
      }, tautan);
    case "ubah_di_web":
      return teksUbahDiWeb(tautan);
    case "pesanan_batal":
      return susun({ judul: judulPesan("PESANAN", "Dibatalkan"), utama: [TEKS_PESANAN_BATAL], tombol: "Lihat daftar pesanan" }, tautan);
    case "excel": {
      const rentang = teksRentang(j.dari, j.sampai);
      return susun({
        judul: judulPesan("UNDUH EXCEL"),
        utama: [
          "Berkas Excel diunduh dari halaman Penjualan lewat tombol Unduh Excel.",
          ...(rentang ? [`Pilih tanggal: ${rentang}.`] : []),
        ],
        tombol: "Buka Penjualan",
      }, tautan);
    }
  }
}

/** Satu balasan, kecuali tagihan: ringkasan lalu teks yang siap diteruskan pemilik ke pelanggan. */
export function teksJawab(jawaban: Jawaban, tautan: string): string[] {
  // Kalimat tagihan tidak pernah dipotong: yang tidak muat utuh tidak ikut, dan disebut di ringkasan.
  const muat: string[] = [];
  for (const teks of jawaban.jenis === "tagihan" ? jawaban.teks : []) {
    if ([...muat, teks].join("\n\n").length > BATAS_JAWABAN) break;
    muat.push(teks);
  }
  const utama = pesanUtama(jawaban, tautan, muat.length);
  return muat.length ? [utama, muat.join("\n\n")] : [utama];
}
