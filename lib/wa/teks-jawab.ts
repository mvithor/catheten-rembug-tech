// Jawaban "Tanya ke bot" (Spek 12). Dirangkai program dari hasil lib/layanan/tanya; AI tidak menyusun
// kalimat atau angka. Tiap balasan paling panjang 1024 karakter dengan tautan utuh.
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { Draf, JenisDraf, PesananRingkas } from "@/lib/kontrak";
import type { SaringTanya } from "@/lib/layanan/tanya/formulir";
import type { Jawaban } from "@/lib/layanan/tanya/jawaban";
import { teksKapasitas } from "@/lib/periksa/kapasitas";
import { jamJakarta, tanggalJakarta } from "@/lib/periksa/tanggal";

export const TEKS_TANYA_KOSONG = "Belum ada pesanan yang cocok.";
export const TEKS_TAGIHAN_BERIKUT = "Teks tagihan di pesan berikut, siap diteruskan.";
export const TEKS_TAGIHAN_PANJANG = "Teks tagihan terlalu panjang untuk chat. Salin dari halaman pesanan.";
export const TEKS_BUKAN_LABA = "CATHETEN mencatat penjualan, bukan laba, karena biaya bahan belum dicatat.";
export const TEKS_PESANAN_BATAL = "Pesanan yang dibatalkan tidak dirinci lewat chat. Lihat tab Semua di halaman Pesanan.";
export const teksUbahDiWeb = (tautan: string) => `Belum bisa diubah lewat chat. Ubah di web: ${tautan}`;
export const teksGagalJawab = (tautan: string) => `Maaf, belum bisa dijawab sekarang. Buka dasbor: ${tautan}`;

const BATAS_JAWABAN = 1024;
const MAKS_DETAIL = 5;
const MAKS_BARIS = 150;
const LABEL_BAYAR: Record<PesananRingkas["statusBayar"], string> = { belum_bayar: "Belum bayar", dp: "DP", lunas: "Lunas" };
const LABEL_SARING_BAYAR = { belum_bayar: "belum bayar", dp: "DP", lunas: "lunas", belum_lunas: "belum lunas" } as const;
const LABEL_DRAF: Record<JenisDraf, string> = {
  pesanan_baru: "Pesanan baru", ubah: "Ubah pesanan", batal: "Batalkan pesanan", info_bayar: "Pembayaran",
  ubah_pelanggan: "Perubahan pelanggan", ubah_menu: "Perubahan menu", selesai: "Tandai selesai",
};

const potong = (teks: string, batas: number) => (teks.length > batas ? `${teks.slice(0, batas - 3)}...` : teks);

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
    nama, teksRentang(dari, sampai), statusBayar && LABEL_SARING_BAYAR[statusBayar], menu && `pesanan berisi ${menu}`,
  ].filter(Boolean);
  return bagian.length ? [`Dicari: ${bagian.join("; ")}.`] : [];
}

const teksItem = (item: PesananRingkas["item"], pemisah: string) => item.map((i) => `${i.namaMenu}${pemisah}${i.jumlah}`);

function bayarRingkas(p: PesananRingkas): string {
  if (p.statusBayar === "lunas") return "lunas";
  return `${p.statusBayar === "dp" ? "DP, sisa" : "belum bayar"} ${formatUang(p.sisa)}`;
}

function barisPesanan(p: PesananRingkas): string {
  const jam = p.jamKirim ? ` ${formatJam(p.jamKirim)}` : "";
  return `- ${formatTanggal(p.tanggalKirim)}${jam} ${p.namaTampil}: ${teksItem(p.item, " ").join(", ")}; ${bayarRingkas(p)}`;
}

const barisTotalSisa = (sisa: number, banyak: number) => `Total belum dibayar: ${formatUang(sisa)} dari ${banyak} pesanan`;

type Susunan = {
  kepala?: string[];
  /** Paling banyak lima yang ditampilkan. */
  detail?: string[];
  /** Jumlah semua hasil, untuk "dan N lainnya". */
  total?: number;
  /** Tidak pernah terpotong, misalnya baris total. */
  ekor?: string[];
  tombol: string;
};

/** Bila kepanjangan, hanya kepala dan detail yang dipotong; ekor dan tautan tetap utuh. */
function susun({ kepala = [], detail = [], total = detail.length, ekor = [], tombol }: Susunan, tautan: string): string {
  const tampil = detail.slice(0, MAKS_DETAIL).map((baris) => potong(baris, MAKS_BARIS));
  const lainnya = total > tampil.length && tampil.length ? [`dan ${total - tampil.length} lainnya.`] : [];
  const penutup = [...lainnya, ...ekor, `${tombol}: ${tautan}`].join("\n");
  const isi = [...kepala, ...tampil].join("\n");
  return isi ? `${potong(isi, BATAS_JAWABAN - penutup.length - 1)}\n${penutup}` : penutup;
}

function jawabanPesanan(j: Extract<Jawaban, { jenis: "pesanan" }>, tautan: string): string {
  const dicari = barisDicari(j.saring);
  const [p] = j.pesanan;
  if (j.total === 1 && p) {
    const cara = p.cara === "diambil" ? ", diambil" : p.cara === "diantar" ? ", diantar" : "";
    return susun({
      kepala: [
        ...dicari,
        p.namaTampil,
        `${formatTanggal(p.tanggalKirim)}, jam ${p.jamKirim ? formatJam(p.jamKirim) : "?"}${cara}`,
        ...teksItem(p.item, " x "),
      ],
      ekor: [
        `Total: ${formatUang(p.total)}`,
        `Dibayar: ${formatUang(p.dibayar)}`,
        `Sisa: ${formatUang(p.sisa)}`,
        `Status: ${LABEL_BAYAR[p.statusBayar]}`,
      ],
      tombol: "Buka pesanan",
    }, tautan);
  }
  return susun({
    kepala: [...dicari, j.total ? `${j.total} pesanan cocok:` : TEKS_TANYA_KOSONG],
    detail: j.pesanan.map(barisPesanan),
    total: j.total,
    ekor: j.totalSisa === null ? [] : [barisTotalSisa(j.totalSisa, j.total)],
    tombol: "Lihat daftar pesanan",
  }, tautan);
}

function barisDraf(draf: Draf): string {
  if (draf.data.perubahanUsaha) return `- ${LABEL_DRAF[draf.jenis]}: ${draf.data.perubahanUsaha.nama}`;
  const namaGagal = draf.pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus);
  const nama = namaGagal ? "nama belum jelas" : draf.data.pelanggan.nama ?? draf.sasaran?.namaTampil ?? "tanpa nama";
  const item = draf.data.item.length
    ? draf.data.item.map((i) => {
      const selisih = i.selisih ? `${i.selisih > 0 ? "+" : ""}${i.selisih}` : "?";
      return `${i.menu ?? i.teks ?? "menu ?"} ${i.jumlah ?? selisih}`;
    })
    : teksItem(draf.sasaran?.item ?? [], " ");
  const tanggal = draf.data.kirim.tanggal ?? draf.sasaran?.tanggalKirim;
  return `- ${LABEL_DRAF[draf.jenis]}: ${[nama, item.join(", "), tanggal && formatTanggal(tanggal)].filter(Boolean).join("; ")}`;
}

function jawabanPenjualan(j: Extract<Jawaban, { jenis: "penjualan" }>, tautan: string): string {
  const { data, topik } = j;
  const bulan = bulanTahun(j.bulan);
  const milik = j.nama ? `${j.nama}, ${bulan}` : bulan;
  const laba = topik === "laba" ? [TEKS_BUKAN_LABA] : [];
  const catatan = [
    ...(j.rentang === "lintas" ? [`Penjualan dihitung per bulan. Yang ditampilkan hanya ${bulan}, bulan tanggal akhir.`] : []),
    ...(j.rentang === "sebagian" ? ["Angka Penjualan dihitung per bulan penuh, menurut tanggal kirim."] : []),
    ...(j.menu ? ["Penjualan belum bisa disaring per menu. Angka ini untuk semua menu."] : []),
  ];
  const tombol = "Lihat Penjualan";
  if (!data.jumlahPesanan) {
    const kosong = j.nama ? `Belum ada penjualan ${bulan} dari ${j.nama}.` : `Belum ada penjualan ${bulan}.`;
    return susun({ kepala: [...laba, kosong], ekor: catatan, tombol }, tautan);
  }
  if (topik === "menu_terlaris") {
    return susun({
      kepala: [`Menu terlaris ${milik}:`],
      detail: data.menuTerlaris.map((m) => `- ${m.namaMenu}: ${m.jumlah} box, ${formatUang(m.nilai)}`),
      ekor: catatan,
      tombol,
    }, tautan);
  }
  if (topik === "pelanggan_terbesar") {
    const teratas = data.pelangganTerbesar.slice(0, MAKS_DETAIL);
    return susun({
      kepala: [`Pelanggan terbesar ${milik}:`],
      detail: teratas.map((p) => `- ${p.nama}: ${formatUang(p.nilai)}, ${p.pesanan} pesanan`),
      ekor: catatan,
      tombol,
    }, tautan);
  }
  return susun({
    kepala: [
      ...laba,
      `Penjualan ${milik}: ${formatUang(data.penjualan)}`,
      `${data.jumlahPesanan} pesanan, ${data.jumlahBox} box`,
      `Uang masuk: ${formatUang(data.uangMasuk)}`,
      `Belum dibayar: ${formatUang(data.belumDibayar)}`,
    ],
    ekor: catatan,
    tombol,
  }, tautan);
}

function jawabanPelanggan(j: Extract<Jawaban, { jenis: "pelanggan" }>, tautan: string): string {
  const p = j.pelanggan;
  const alamat = p.alamat ? `Alamat: ${p.alamat}` : "Alamat belum tercatat.";
  const pesanan = p.pesanan
    ? [`Sudah pesan ${p.pesanan} kali, total ${formatUang(p.nilai)}.`, `Belum dibayar: ${formatUang(p.belumLunas)}`]
    : ["Belum ada pesanan tercatat."];
  const telepon = p.telepon ? [`Telepon: ${p.telepon}`] : [];
  const kepala = j.topik === "alamat" ? [p.nama, alamat, ...telepon] : [p.nama, ...pesanan, alamat, ...telepon];
  const ekor = j.sepanjangWaktu && j.topik !== "alamat"
    ? ["Angka pelanggan dihitung dari semua waktu, bukan hanya tanggal yang disebut."]
    : [];
  return susun({ kepala, ekor, tombol: "Lihat Pelanggan" }, tautan);
}

function jawabanMenu(j: Extract<Jawaban, { jenis: "menu" }>, tautan: string): string {
  const tombol = "Lihat Menu";
  const harga = (m: (typeof j.menu)[number]) =>
    `${m.nama}: ${formatUang(m.harga)} per ${m.satuan}${m.aktif ? "" : " (tidak aktif)"}`;
  if (!j.menu.length) return susun({ kepala: ["Belum ada menu aktif. Isi lewat halaman Menu."], tombol }, tautan);
  if (j.diminta && j.menu.length === 1) {
    const [satu] = j.menu;
    return susun({ kepala: [harga(satu), ...(satu.isi ? [`Isi: ${satu.isi}`] : [])], tombol }, tautan);
  }
  return susun({
    kepala: [j.diminta ? `Menu yang cocok dengan "${j.diminta}":` : `${j.menu.length} menu aktif:`],
    detail: j.menu.map((m) => `- ${harga(m)}`),
    tombol,
  }, tautan);
}

/** `teruskan`: banyaknya teks tagihan utuh yang muat di pesan kedua. */
function pesanUtama(j: Jawaban, tautan: string, teruskan: number): string {
  switch (j.jenis) {
    case "tidak_ada": {
      const sebutan = j.subjek === "menu" ? `menu bernama ${j.nama}` : `${j.subjek} atas nama ${j.nama}`;
      const saran = j.saran.length ? [`Maksudnya ${j.saran.join(" atau ")}? Tanyakan lagi dengan nama itu.`] : [];
      const tombol = j.tujuan === "/cek" ? "Lihat Perlu dicek"
        : j.subjek === "menu" ? "Lihat Menu" : j.subjek === "pelanggan" ? "Lihat Pelanggan" : "Lihat daftar pesanan";
      const kepala = j.tujuan === "/cek" ? `Tidak ada yang perlu dicek atas nama ${j.nama}.` : `Tidak ada ${sebutan}.`;
      return susun({ kepala: [kepala, ...saran], tombol }, tautan);
    }
    case "pilih":
      return susun({
        kepala: [`Ada ${j.pilihan.length} ${j.subjek} yang cocok dengan "${j.nama}":`],
        detail: j.pilihan.map((satu) => `- ${satu}`),
        ekor: [j.senama
          ? "Namanya sama. Buka halaman Pelanggan untuk melihat masing-masing."
          : "Tanyakan lagi dengan nama lengkapnya."],
        tombol: j.subjek === "menu" ? "Lihat Menu" : "Lihat Pelanggan",
      }, tautan);
    case "pesanan":
      return jawabanPesanan(j, tautan);
    case "belum_bayar":
      return susun({
        kepala: [
          // Saringan tanggal, menu, atau "belum bayar sama sekali" diulang agar total tidak disalahartikan.
          ...(j.saring.dari || j.saring.sampai || j.saring.menu || j.saring.statusBayar === "belum_bayar"
            ? barisDicari(j.saring)
            : []),
          j.total ? "Belum dibayar:" : "Tidak ada pesanan yang belum dibayar.",
        ],
        detail: j.pesanan.map((p) => `- ${formatTanggal(p.tanggalKirim)} ${p.namaTampil}: ${bayarRingkas(p)}`),
        total: j.total,
        ekor: [barisTotalSisa(j.totalSisa, j.total)],
        tombol: "Lihat daftar pesanan",
      }, tautan);
    case "tagihan": {
      const rentang = teksRentang(j.dari, j.sampai);
      const judul = [j.nama, rentang && `kirim ${rentang}`, j.menu && `berisi ${j.menu}`].filter(Boolean).join(", ");
      if (!j.total) {
        return susun({ kepala: [`Tidak ada sisa pembayaran untuk ${judul}.`], tombol: "Lihat daftar pesanan" }, tautan);
      }
      // Teks yang tidak ikut selalu disebut; tidak ada tagihan yang hilang diam-diam.
      const penanda = !teruskan
        ? TEKS_TAGIHAN_PANJANG
        : teruskan < j.total
          ? `Teks tagihan di pesan berikut hanya untuk ${teruskan} dari ${j.total} pesanan. Sisanya salin dari halaman pesanan.`
          : TEKS_TAGIHAN_BERIKUT;
      return susun({
        kepala: [`Tagihan ${judul}:`],
        detail: j.pesanan.map((p) =>
          `- ${formatTanggal(p.tanggalKirim)}: ${teksItem(p.item, " ").join(", ")}; total ${formatUang(p.total)}, ${bayarRingkas(p)}`),
        total: j.total,
        ekor: [barisTotalSisa(j.totalSisa, j.total), penanda],
        tombol: j.total === 1 ? "Buka pesanan" : "Lihat daftar pesanan",
      }, tautan);
    }
    case "jadwal": {
      const tanggal = formatTanggal(j.tanggal);
      const kepala = j.total
        ? j.menu
          ? `${tanggal}: ${j.total} pesanan berisi ${j.menu}, ${j.totalBox} box ${j.menu}`
          : `${tanggal}: ${j.total} pesanan, ${teksKapasitas(j.totalBox, j.kapasitas, j.kapasitasSatuan) ?? `${j.totalBox} box`}`
        : `Belum ada kiriman ${j.menu ? `${j.menu} ` : ""}${tanggal}.`;
      return susun({
        kepala: [kepala],
        detail: j.pesanan.map((p) =>
          `- ${p.jamKirim ? formatJam(p.jamKirim) : "jam ?"} ${p.namaTampil}, ${teksItem(p.item, " ").join(" + ")}, ${bayarRingkas(p)}`),
        total: j.total,
        tombol: "Lihat jadwal",
      }, tautan);
    }
    case "daftar_masak": {
      const tanggal = formatTanggal(j.tanggal);
      const menu = j.menu ? `, ${j.menu}` : "";
      return susun({
        kepala: [j.daftar.length
          ? `Daftar masak ${tanggal}${menu}: ${teksKapasitas(j.totalBox, j.kapasitas, j.kapasitasSatuan) ?? `${j.totalBox} box`}`
          : j.menu
            ? `Belum ada ${j.menu} yang perlu dimasak ${tanggal}.`
            : `Belum ada yang perlu dimasak ${tanggal}. Belum ada pesanan disetujui untuk tanggal itu.`],
        detail: j.daftar.map((m) => `- ${m.namaMenu}: ${m.jumlah} box`),
        ekor: j.perHari ? ["Daftar masak dihitung per hari. Sebut tanggalnya untuk hari lain."] : [],
        tombol: "Lihat Hari ini",
      }, tautan);
    }
    case "uang_masuk": {
      const rentang = j.hariIni ? "hari ini" : teksRentang(j.dari, j.sampai);
      const kiriman = j.kiriman
        ? [`Untuk kiriman ${rentang} (sama dengan halaman Hari ini): sudah masuk ${formatUang(j.kiriman.masuk)}, belum dibayar ${formatUang(j.kiriman.belum)}`]
        : [];
      return susun({
        kepala: [...kiriman, `Diterima ${rentang} (menurut tanggal bayar): ${formatUang(j.jumlah)}`],
        detail: j.pembayaran.map((p) => `- ${p.nama}: ${formatUang(p.jumlah)}`),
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
        kepala: [j.total ? `${j.total} pelanggan tercatat:` : "Belum ada pelanggan tercatat."],
        detail: j.pelanggan.map((p) => `- ${p.nama}: ${p.pesanan} pesanan`),
        total: j.total,
        tombol: "Lihat Pelanggan",
      }, tautan);
    case "menu":
      return jawabanMenu(j, tautan);
    case "belum_dicek": {
      const rentang = teksRentang(j.dari, j.sampai);
      const untuk = rentang ? ` untuk kirim ${rentang}` : "";
      return susun({
        kepala: [j.draf.length ? `${j.draf.length} perlu dicek${untuk}:` : `Tidak ada yang perlu dicek${untuk}.`],
        detail: j.draf.map(barisDraf),
        ekor: j.tanpaTanggal ? [`Ada ${j.tanpaTanggal} lagi yang belum punya tanggal kirim.`] : [],
        tombol: "Lihat Perlu dicek",
      }, tautan);
    }
    case "riwayat":
      return susun({
        kepala: [
          ...(j.tanggalDiabaikan ? ["Riwayat belum bisa disaring menurut tanggal. Berikut yang terbaru."] : []),
          !j.total
            ? `Belum ada riwayat${j.nama ? ` pesanan ${j.nama}` : " perubahan"}.`
            : j.nama ? `Riwayat pesanan ${j.nama}:` : "Perubahan terbaru:",
        ],
        detail: j.riwayat.map((r) => {
          const waktu = new Date(r.waktu);
          const kirim = r.tanggalKirim ? ` (kirim ${formatTanggal(r.tanggalKirim)})` : "";
          return `- ${formatTanggal(tanggalJakarta(waktu))} ${formatJam(jamJakarta(waktu))}${kirim}: ${r.keterangan}`;
        }),
        total: j.total,
        tombol: j.tujuan === "/" ? "Lihat Hari ini" : "Buka pesanan",
      }, tautan);
    case "ubah_di_web":
      return teksUbahDiWeb(tautan);
    case "pesanan_batal":
      return susun({ kepala: [TEKS_PESANAN_BATAL], tombol: "Lihat daftar pesanan" }, tautan);
    case "excel": {
      const rentang = teksRentang(j.dari, j.sampai);
      return susun({
        kepala: [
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
