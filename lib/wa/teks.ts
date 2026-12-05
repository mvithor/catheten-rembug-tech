// Teks bot (Spek 04, 12). Tata letak: baris pertama = jenis pesan huruf kapital tebal, satu blok untuk satu hal,
// hanya yang dipakai memutuskan yang ditebalkan, baris miring terakhir = yang perlu dilakukan pemilik.
import { hitungBayar } from "@/lib/layanan/pesanan-ringkas";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import { jenisDrafUsaha, type Draf, type EkstraksiV1, type JenisDraf } from "@/lib/kontrak";
import { cariMenu, TEKS_MENU_DRAF_DIPERBARUI, totalItemDraf, type MenuAktif } from "@/lib/periksa/perubahan";
import { saranJam, type HasilPeriksa } from "@/lib/periksa/periksa";
import { rencanaBayarDraf } from "@/lib/periksa/rencana-bayar";
import { ringkasSasaran, teksSaranSasaran, type PesananAktif } from "@/lib/periksa/sasaran";
import { pesanAngkaBelumDipakai, tanyaSebelumSetujui } from "@/lib/periksa/batas";
import { KOLOM_MENU_LAIN, pesanMenuLainTanpaHarga, tanyaHargaMenuLain } from "@/lib/periksa/menu-lain";
import { KOLOM_SARAN_PELANGGAN } from "@/lib/periksa/pelanggan-sama";
import { KOLOM_KAPASITAS } from "@/lib/periksa/kapasitas";
import { masalahTanggalKirim } from "@/lib/periksa/tanggal";
import { ringkasPerubahanDraf } from "@/lib/ui/data/perubahan-draf";
import { baris as susunBaris, bernomor, bersih, coret, dariKe, judulPesan, miring, poin, susunBlok, tebal } from "./format-wa";
import { BATAS_KARTU_WA, teksKartuDataUsaha } from "./teks-data-usaha";
import { teksKartuSelesai } from "./teks-selesai";
import { TEKS_WA_TIDAK_ADA_PERUBAHAN, tidakDiproses } from "./teks-hasil";

export * from "./teks-hasil";

const BATAS_KARTU = BATAS_KARTU_WA;
const JUDUL: Record<Exclude<JenisDraf, "ubah_pelanggan" | "ubah_menu" | "selesai">, string> = {
  pesanan_baru: "PERLU DICEK · Pesanan baru",
  ubah: "PERUBAHAN · Pesanan",
  batal: "PERUBAHAN · Batalkan pesanan",
  info_bayar: "PERUBAHAN · Pembayaran",
};

/** Pertanyaan pengganti untuk isian yang gagal diperiksa, dipakai bila program belum menulis pertanyaannya. */
function pertanyaanKolom(kolom: string): string | null {
  // Baris pembayaran sudah menulis "belum disebut".
  if (kolom === "bayar.status" || kolom === "bayar.rencana") return null;
  if (kolom === "sasaran") return "Pesanan yang mana?";
  if (kolom === "perubahan") return "Apa yang diubah?";
  if (kolom.startsWith("pelanggan")) return "Atas nama siapa?";
  if (kolom.startsWith("bayar")) return "Pembayarannya bagaimana?";
  if (kolom === "kirim.jam") return "Jam berapa?";
  if (kolom === "kirim.tanggal") return "Tanggal berapa?";
  if (kolom === "kirim.cara") return "Diantar atau diambil sendiri?";
  if (kolom === "kirim.alamat") return "Alamatnya di mana?";
  if (kolom.startsWith("kirim")) return "Jadwal kirimnya bagaimana?";
  if (kolom.startsWith("item")) {
    if (kolom.endsWith(".menu")) return "Menunya apa?";
    return kolom.endsWith(".jumlah") ? "Jumlahnya berapa?" : "Apa yang dipesan?";
  }
  return null;
}

type Penjelasan = {
  kode: "pilih" | "nama" | "tidak_ada";
  /** Teks polos: halaman Tambah di web menampilkannya apa adanya. */
  web: string;
  /** Teks WhatsApp berformat. */
  wa: string;
};

/** Penjelasan saat sasaran ubah, batal, atau info bayar tidak bisa dipilih. Null untuk pesanan baru atau sasaran jelas. */
export function penjelasanSasaran(hasil: HasilPeriksa): Penjelasan | null {
  const { data, orderId, pilihanSasaran, saranSasaran, pemeriksaan } = hasil;
  if (orderId || data.intent === "pesanan_baru") return null;
  if (pilihanSasaran.length > 1) {
    const tampil = pilihanSasaran.slice(0, 5).map((p) => ringkasSasaran(p, true).slice(0, 135));
    const lainnya = pilihanSasaran.length > tampil.length ? `dan ${pilihanSasaran.length - tampil.length} lainnya` : null;
    const ulang = "Kirim ulang dengan tanggal pesanan lama atau sebut “yang jam …”.";
    return {
      kode: "pilih",
      web: ["Pesanan yang mana?", ...tampil.map((t) => `• ${t}`), ...(lainnya ? [lainnya] : []), ulang].join("\n"),
      wa: susunBlok(
        judulPesan("PERLU JAWABAN", "Pesanan yang mana"),
        susunBaris(...tampil.map(poin), lainnya),
        miring("Kirim ulang dengan tanggal pesanan lama, atau sebut “yang jam …”."),
      ),
    };
  }
  const nama = data.pelanggan.nama;
  if (!nama || pemeriksaan.some((p) => p.kolom === "pelanggan.nama" && !p.lulus)) {
    return {
      kode: "nama",
      web: "Pesanan itu atas nama siapa? Kirim ulang perintah dengan nama pelanggan.",
      wa: susunBlok(judulPesan("PERLU JAWABAN", "Nama"), "Pesanan itu atas nama siapa?", miring("Kirim ulang perintah dengan nama pelanggan.")),
    };
  }
  const tidakAda = `Tidak ada pesanan aktif atas nama ${nama}.`;
  const tidakAdaWa = `Tidak ada pesanan aktif atas nama ${tebal(nama)}.`;
  return {
    kode: "tidak_ada",
    web: [tidakAda, ...(saranSasaran.length ? [teksSaranSasaran(saranSasaran)] : [])].join("\n"),
    wa: saranSasaran.length
      ? susunBlok(
        judulPesan("PERLU JAWABAN", "Nama"), tidakAdaWa,
        `Maksudnya ${saranSasaran.slice(0, 3).map((p) => tebal(p.namaTampil)).join(" atau ")}?\n${
          saranSasaran.slice(0, 3).map((p) => `${formatTanggal(p.tanggalKirim)} · ${p.item.map((i) => `${bersih(i.namaMenu)} ${i.jumlah}`).join(" + ")}`).join("\n")}`,
        miring("Balas dengan nama yang benar."),
      )
      : susunBlok(susunBaris(judulPesan("TIDAK DIPROSES", "Pesanan tidak ditemukan"), tidakAdaWa)),
  };
}

/** Bentuk teks polos, untuk web. */
export const teksSasaranDraf = (hasil: HasilPeriksa): string | null => penjelasanSasaran(hasil)?.web ?? null;

/** Butir 8: pesanan yang cocok sudah selesai, jadi revisi dan batal ditolak dengan penjelasan yang jujur. */
export function penjelasanSudahSelesai(selesai: Pick<PesananAktif, "namaTampil" | "tanggalKirim">) {
  const sebut = `Pesanan ${selesai.namaTampil} (${formatTanggal(selesai.tanggalKirim)}) sudah selesai, jadi tidak bisa diubah.`;
  return {
    web: `${sebut} Pembayaran masih bisa dicatat.`,
    wa: susunBlok(
      susunBaris(
        judulPesan("TIDAK DIPROSES", "Pesanan sudah selesai"),
        `Pesanan ${tebal(selesai.namaTampil)} (${tebal(formatTanggal(selesai.tanggalKirim))}) sudah selesai, jadi tidak bisa diubah.`,
      ),
      miring("Pembayaran masih bisa dicatat."),
    ),
  };
}

/** Penjelasan "tidak ada yang berubah" untuk WhatsApp dan web. */
export const penjelasanTanpaPerubahan = { web: "Tidak ada yang berubah pada pesanan.", wa: TEKS_WA_TIDAK_ADA_PERUBAHAN };

const PANJANG_KUTIPAN = 40;

/** Kutipan bukti siap tampil: spasi dirapikan, tanda format WhatsApp dibuang, dipotong sekitar 40 karakter. */
export function rapikanKutipan(bukti: string | null | undefined): string | null {
  const rapi = bersih(bukti);
  if (!rapi) return null;
  return rapi.length > PANJANG_KUTIPAN ? `${rapi.slice(0, PANJANG_KUTIPAN - 1).trimEnd()}…` : rapi;
}

type Baris = { teks: string; kutipan?: string | null; /** Baris daftar item yang boleh diringkas bila kartu kepanjangan. */ daftar?: boolean };
type Blok = { baris: Baris[] };
const polos = (teks: string): Baris => ({ teks });
const dengan = (teks: string, bukti: string | null | undefined): Baris => ({ teks, kutipan: rapikanKutipan(bukti) });
const blok = (...isi: (Baris | null | false | undefined)[]): Blok => ({ baris: isi.filter((b): b is Baris => Boolean(b)) });

type Pemeriksaan = Draf["pemeriksaan"];
/** Isian yang diragukan. Isian yang sekadar belum disebut bukan keraguan, jadi kutipannya tidak ditampilkan. */
const KEKOSONGAN = /^(?:Nama|Menu|Jam|Cara|Alamat|Tanggal|Pembayaran|Jumlah|Pesanan) belum (?:disebut|jelas)|^Hanya disebut/;
const gagalDi = (pemeriksaan: Pemeriksaan, cocok: (kolom: string) => boolean) =>
  pemeriksaan.some((p) => !p.lulus && !KEKOSONGAN.test(p.pesan) && cocok(p.kolom));

/** Alamat sangat panjang dipotong di kartu supaya peringatan dan pertanyaan tetap muat. */
const alamatKartu = (alamat: string) => { const rapi = bersih(alamat); return rapi.length > 120 ? `${rapi.slice(0, 119).trimEnd()}…` : rapi; };
const satuanMenu = (nama: string | null | undefined, menu: MenuAktif[] = []) => (nama ? cariMenu(nama, menu)?.satuan : undefined) ?? "box";
const tulisCara = (cara: EkstraksiV1["kirim"]["cara"] | PesananAktif["cara"]) => cara === "diambil" ? "Ambil sendiri" : cara === "diantar" ? "Diantar" : "Kirim";

function barisKirim(kirim: EkstraksiV1["kirim"]) {
  const bagian = [
    tulisCara(kirim.cara),
    kirim.tanggal ? tebal(formatTanggal(kirim.tanggal)) : "tanggal belum ada",
    kirim.jam ? `jam ${tebal(formatJam(kirim.jam))}` : kirim.bagian_hari ? `${kirim.bagian_hari}, jam belum ada` : null,
  ].filter(Boolean);
  return bagian.join(", ");
}

/** "DP *Rp300.000*", "lunas", "belum bayar". Dipakai di samping total. */
function nilaiBayar({ status, nominal }: EkstraksiV1["bayar"]): string {
  const uang = nominal === null ? null : tebal(formatUang(nominal));
  if (status === "dp") return uang ? `DP ${uang}` : "DP, nominal belum disebut";
  if (status === "lunas") return uang ? `lunas ${uang}` : "lunas";
  if (status === "belum_bayar") return "belum bayar";
  return uang ? `bayar ${uang}` : "pembayaran belum disebut";
}


type Kartu = {
  kepala: Baris[];
  isi: Blok[];
  cek: string[];
  belumJelas: string[];
  penutup: string | null;
};

/** Merakit kartu. Kutipan dan baris daftar yang berlebih dibuang lebih dulu; peringatan dan pertanyaan tetap utuh. */
function rakit({ kepala, isi, cek, belumJelas, penutup }: Kartu, pakaiKutipan: boolean, maksDaftar = Infinity) {
  const teksBlok = (b: Blok) => {
    // Hanya `maksDaftar` baris daftar pertama yang dicetak; sisanya diringkas "dan N lainnya" tepat di bawah daftar.
    const keluar: string[] = [];
    let urut = 0;
    let lewat = 0;
    let akhirDaftar = -1;
    for (const { teks, kutipan, daftar } of b.baris) {
      if (daftar && ++urut > Math.max(maksDaftar, 1)) { lewat++; continue; }
      keluar.push(teks, ...(pakaiKutipan && kutipan ? [miring(`dari: "${kutipan}"`)] : []));
      if (daftar) akhirDaftar = keluar.length;
    }
    if (lewat > 0) keluar.splice(akhirDaftar, 0, `dan ${lewat} lainnya`);
    return susunBaris(...keluar);
  };
  return susunBlok(
    teksBlok({ baris: kepala }),
    ...isi.map(teksBlok),
    cek.length > 0 && susunBaris(tebal("Cek dulu"), ...cek.map(poin)),
    belumJelas.length > 0 && susunBaris(tebal("Belum jelas"), bernomor(belumJelas)),
    penutup && miring(penutup),
  );
}

/** Kartu paling panjang 1024 karakter: kutipan dibuang dulu, lalu daftar item diringkas, bukan isinya dipotong acak. */
function muatkan(kartu: Kartu) {
  const coba = [rakit(kartu, true), rakit(kartu, false)];
  for (const teks of coba) if (teks.length <= BATAS_KARTU) return teks;
  const panjangDaftar = Math.max(0, ...kartu.isi.map((b) => b.baris.filter((satu) => satu.daftar).length));
  for (let maks = panjangDaftar - 1; maks >= 1; maks--) {
    const teks = rakit(kartu, false, maks);
    if (teks.length <= BATAS_KARTU) return teks;
  }
  // Terakhir: potong di batas baris, supaya tanda format tidak menggantung.
  const teks = rakit(kartu, false, 1);
  const terpotong = teks.slice(0, BATAS_KARTU - 2);
  return `${terpotong.slice(0, terpotong.lastIndexOf("\n")).trimEnd()}\n…`;
}

/** Kartu draf, paling panjang 1024 karakter. `sasaran` diisi untuk ubah, batal, dan info bayar. */
export function teksKartu(masukan: {
  jenis: JenisDraf;
  data: Draf["data"];
  pemeriksaan: Draf["pemeriksaan"];
  sasaran?: PesananAktif | null;
  menu?: MenuAktif[];
}): string {
  const { jenis, pemeriksaan, sasaran } = masukan;
  const menu = masukan.menu ?? [];
  if (jenisDrafUsaha(jenis)) return teksKartuDataUsaha(masukan.data, pemeriksaan);
  if (jenis === "selesai") return teksKartuSelesai(sasaran, masukan.data.pelanggan.nama, menu);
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
  const nama = namaGagal ? null : data.pelanggan.nama ?? sasaran?.namaTampil ?? null;
  const ganda = pemeriksaan.find((p) => p.kolom === "ganda" && !p.lulus);
  const angkaTertinggal = pesanAngkaBelumDipakai(pemeriksaan);
  const masalahTanggal = masalahTanggalKirim(pemeriksaan);
  const tanyaTanggal = masalahTanggal?.tanya ?? null;
  const media = pemeriksaan.find((p) => p.kolom === "media" && !p.lulus);
  const peringatan = pemeriksaan.filter((p) => !p.lulus && (p.kolom === "saran.nama"
    || p.kolom === "sasaran.ganda" || p.kolom.startsWith("harga.") || p.kolom === KOLOM_SARAN_PELANGGAN
    || p.kolom.startsWith(`${KOLOM_MENU_LAIN}.`) || p.kolom === KOLOM_KAPASITAS));
  // Menu di luar daftar tanpa harga: harga ditanyakan, tidak disimpan Rp0.
  const tanyaHarga = data.item.flatMap((i, indeks) => i.teks && pemeriksaan.some((p) => !p.lulus
    && p.kolom === `item.${indeks}.menu` && p.pesan === pesanMenuLainTanpaHarga(i.teks!)) ? [tanyaHargaMenuLain(i.teks)] : []);
  const ringkasan = jenis === "ubah" && sasaran ? ringkasPerubahanDraf(data, sasaran, menu, saranJam(kirim) ?? undefined) : null;

  // Kutipan "dari:" hanya untuk isian yang ditandai pemeriksaan, atau yang dibaca dari suara atau foto.
  const kutipItem = (i: number) => Boolean(media) || gagalDi(pemeriksaan, (k) => k.startsWith(`item.${i}.`)
    || k === `harga.${i}` || k === `${KOLOM_MENU_LAIN}.${i}`);
  const kutipKirim = Boolean(media) || gagalDi(pemeriksaan, (k) => k === "kirim" || k.startsWith("kirim."));
  const kutipBayar = Boolean(media) || gagalDi(pemeriksaan, (k) => k === "bayar" || k.startsWith("bayar."));
  const kartu: Kartu = { kepala: [], isi: [], cek: [], belumJelas: [], penutup: null };
  const judul = jenis === "ubah" && sasaran ? `PERUBAHAN · ${bersih(sasaran.namaTampil)}` : JUDUL[jenis];
  kartu.kepala.push(polos(tebal(judul)));
  if (media) kartu.kepala.push(polos(miring(media.pesan)));
  if (jenis === "ubah" && sasaran) kartu.kepala.push(polos(`Pesanan ${tebal(formatTanggal(sasaran.tanggalKirim))}`));

  const barisItem = (i: number) => {
    const satu = data.item[i];
    const harga = satu.harga_satuan ?? (data.menuDiperbarui ? cariMenu(satu.menu, menu)?.harga : null);
    const jumlah = satu.jumlah !== null ? String(satu.jumlah) : satu.selisih ? `${satu.selisih > 0 ? "+" : ""}${satu.selisih}` : "?";
    const satuan = satuanMenu(satu.menu ?? satu.teks, menu);
    const nama = bersih(satu.menu ?? satu.teks) || "menu belum jelas";
    const teks = `${nama} × ${tebal(`${jumlah} ${satuan}`)}${harga != null ? ` · ${formatUang(harga)}` : ""}`;
    return kutipItem(i) ? dengan(teks, satu.bukti) : polos(teks);
  };
  const itemBaris = data.item.map((_, i) => ({ ...barisItem(i), daftar: true }));

  if (jenis === "pesanan_baru") {
    const total = data.menuDiperbarui || data.item.some((i) => i.harga_satuan != null) || menu.length
      ? totalItemDraf(data.item, menu) : null;
    kartu.isi.push(
      { baris: [
        polos(nama ? tebal(nama) : `Atas nama: ${tebal("belum jelas")}`),
        ...itemBaris,
        kutipKirim ? dengan(barisKirim(kirim), kirim.bukti) : polos(barisKirim(kirim)),
        ...(kirim.alamat ? [polos(alamatKartu(kirim.alamat))] : []),
      ] },
      blok((kutipBayar ? dengan : (teks: string) => polos(teks))(
        total !== null ? `Total ${tebal(formatUang(total))} · ${nilaiBayar(bayar)}` : `Pembayaran: ${nilaiBayar(bayar)}`, bayar.bukti)),
    );
  } else if (ringkasan && sasaran) {
    const bukti = data.item.map((i, urut) => [i.menu ?? i.teks, i, urut] as const);
    const uang = (lama: string, baru: string) => dariKe(lama, baru);
    const dibayarLama = sasaran.dibayar;
    const rencana = rencanaBayarDraf(data, ringkasan.total, dibayarLama ?? 0);
    const baris: Baris[] = [];
    for (const b of ringkasan.baris) {
      if (b.label === "Pelanggan") continue;
      if (b.label === "Tanggal kirim" && tanyaTanggal) { baris.push(polos(`Tanggal: ${dariKe(b.lama, "belum dipilih")}`)); continue; }
      if (b.lama === b.baru) continue;
      const itemSatu = bukti.find(([nm]) => nm === b.label);
      const nilaiKutip = itemSatu ? (kutipItem(itemSatu[2]) ? itemSatu[1].bukti : null)
        : b.label === "Pembayaran" ? (kutipBayar ? bayar.bukti : null)
          : ["Tanggal kirim", "Jam kirim", "Cara", "Alamat"].includes(b.label) ? (kutipKirim ? kirim.bukti : null) : null;
      if (b.label === "Total") { baris.push(polos(`Total: ${uang(b.lama, b.baru)}`)); continue; }
      if (b.label === "Pembayaran") {
        baris.push(dengan(rencana.jumlah > 0 ? `Bayar tambahan: ${tebal(formatUang(rencana.jumlah))} (total dibayar ${formatUang((dibayarLama ?? 0) + rencana.jumlah)})`
          : `Pembayaran: ${dariKe(b.lama === "Belum dicatat" ? null : b.lama, b.baru)}`, nilaiKutip));
        continue;
      }
      if (b.label.startsWith("Harga satuan ")) { baris.push(polos(`Harga ${bersih(b.label.slice(13))}: ${uang(b.lama === "Belum dicatat" ? "" : b.lama, b.baru)}`)); continue; }
      if (itemSatu || !["Tanggal kirim", "Jam kirim", "Cara", "Alamat"].includes(b.label)) {
        const satuan = satuanMenu(b.label, menu);
        const hapus = b.baru === "0";
        baris.push(dengan(`${bersih(b.label)}: ${hapus ? `${coret(b.lama)} → ${tebal("dihapus")}`
          : dariKe(b.lama === "0" ? "" : `${b.lama}`, `${b.baru} ${satuan}`)}`, nilaiKutip));
        continue;
      }
      const label = b.label === "Tanggal kirim" ? "Tanggal" : b.label === "Jam kirim" ? "Jam" : b.label;
      baris.push(dengan(`${label}: ${dariKe(b.lama === "Belum dicatat" ? null : b.lama, b.baru)}`, nilaiKutip));
    }
    if (dibayarLama !== undefined) {
      const sisaLama = hitungBayar(sasaran.total, dibayarLama).sisa;
      const sisaBaru = hitungBayar(ringkasan.total, dibayarLama + Math.max(rencana.jumlah, 0)).sisa;
      if (sisaLama !== sisaBaru) baris.push(polos(`Sisa: ${dariKe(formatUang(sisaLama), sisaBaru > 0 ? formatUang(sisaBaru) : `${formatUang(0)}, lunas`)}`));
    }
    kartu.isi.push({ baris });
    if (baris.length) kartu.isi.push(blok(polos("Yang lain tetap.")));
    if (ringkasan.catatanBayar) kartu.cek.push(ringkasan.catatanBayar);
  } else if (jenis === "ubah") {
    // Sasaran belum ketemu: hanya nilai baru yang disebut.
    kartu.isi.push({ baris: [polos(nama ? tebal(nama) : `Atas nama: ${tebal("belum jelas")}`), ...itemBaris] });
    if (kirim.tanggal || kirim.jam || kirim.cara || kirim.bagian_hari || kirim.alamat) {
      kartu.isi.push(blok(kutipKirim ? dengan(barisKirim(kirim), kirim.bukti) : polos(barisKirim(kirim)),
        kirim.alamat ? polos(alamatKartu(kirim.alamat)) : null));
    }
    if (bayar.status || bayar.nominal !== null) kartu.isi.push(blok(polos(`Pembayaran: ${nilaiBayar(bayar)}`)));
  } else {
    // Batal dan info bayar: pesanan yang dituju.
    const dibayar = sasaran?.dibayar;
    const sebut = nama ?? "belum jelas";
    const bagian: Baris[] = [polos(sasaran ? `${tebal(sasaran.namaTampil)} · ${tebal(formatTanggal(sasaran.tanggalKirim))}`
      : `Atas nama: ${tebal(sebut)}`)];
    if (jenis === "batal") {
      if (sasaran) {
        bagian.push(polos(`${sasaran.item.map((i) => `${bersih(i.namaMenu)} × ${tebal(`${i.jumlah} ${satuanMenu(i.namaMenu, menu)}`)}`).join(", ")} · ${formatUang(sasaran.total)}`));
      }
      if (dibayar) {
        bagian.push(polos(sasaran?.statusBayar === "lunas" || dibayar >= (sasaran?.total ?? Infinity)
          ? `Sudah lunas ${tebal(formatUang(dibayar))}` : `Sudah DP ${tebal(formatUang(dibayar))}`));
      }
      kartu.isi.push({ baris: bagian }, blok(polos("Setelah disetujui, pesanan keluar dari daftar masak dan tagihan.")));
      kartu.penutup = "Ketuk Setujui untuk membatalkan.";
    } else {
      const rencana = sasaran && dibayar !== undefined ? rencanaBayarDraf(data, sasaran.total, dibayar) : null;
      const jumlah = rencana && rencana.jumlah > 0 ? rencana.jumlah : bayar.nominal;
      const teksBayar = jumlah ? `Bayar ${bayar.status === "dp" ? "DP " : ""}${tebal(formatUang(jumlah))}` : `Pembayaran: ${nilaiBayar(bayar)}`;
      bagian.push(kutipBayar ? dengan(teksBayar, bayar.bukti) : polos(teksBayar));
      if (sasaran && dibayar !== undefined && rencana && rencana.jumlah >= 0) {
        const sisaLama = hitungBayar(sasaran.total, dibayar).sisa;
        const sisaBaru = hitungBayar(sasaran.total, dibayar + rencana.jumlah).sisa;
        bagian.push(polos(`Sisa: ${dariKe(formatUang(sisaLama), sisaBaru > 0 ? formatUang(sisaBaru) : `${formatUang(0)}, lunas`)}`));
      }
      kartu.isi.push({ baris: bagian });
      if (rencana?.peringatan) kartu.cek.push(rencana.peringatan);
    }
  }

  // Peringatan dikumpulkan di "Cek dulu": mungkin ganda lebih dulu karena paling menentukan.
  const bolehTebalGanda = (pesan: string) => pesan.replace(/^Mungkin ganda\./, `${tebal("Mungkin ganda")}.`);
  kartu.cek.unshift(
    ...(ganda ? [ganda.pesan] : []),
    ...peringatan.map(({ pesan }) => pesan),
    ...(data.menuDiperbarui ? [TEKS_MENU_DRAF_DIPERBARUI] : []),
    ...(angkaTertinggal ? [angkaTertinggal] : []),
  );
  kartu.cek = kartu.cek.map(bersih).map((pesan) => (pesan.startsWith("Mungkin ganda.") ? bolehTebalGanda(pesan) : pesan));

  // Pertanyaan yang harus dijawab: tulisan program lebih dulu. Isian yang gagal tanpa pertanyaan program
  // (mis. bukti tidak ditemukan di pesan) dilengkapi pertanyaan pengganti.
  const DITANYA = /^(?:kirim\.(?:jam|tanggal|cara|alamat)|bayar\.status|pelanggan\.nama|item\.\d+\.(?:menu|jumlah))$/;
  const pengganti = pemeriksaan.filter((p) => !p.lulus && !(data.pertanyaan.length && DITANYA.test(p.kolom)))
    .map((p) => pertanyaanKolom(p.kolom));
  const pertanyaan = [...new Set([...data.pertanyaan, ...pengganti])].filter((q): q is string => q !== null);
  const sudahDitanya = (teks: string) => Boolean(tanyaTanggal && (tanyaTanggal === teks || tanyaTanggal.includes(teks)));
  kartu.belumJelas = [...new Set([...(tanyaTanggal ? [tanyaTanggal] : []), ...pertanyaan.filter((t) => !sudahDitanya(t)), ...tanyaHarga])]
    .map(bersih);

  kartu.penutup ??= angkaTertinggal
    ? "Balas dengan koreksi angka, atau ketuk Ubah."
    : kartu.belumJelas.length
    ? "Balas dengan jawabannya, atau ketuk tombol."
    : ganda ? "Bila sama dengan pesanan lama, ketuk Tolak."
    : "Periksa, lalu ketuk tombol.";
  return muatkan(kartu);
}

// Jawaban "Tanya ke bot" ada di teks-jawab.ts. Pesan penolakan halaman Tambah ada di teks-hasil.ts.
export { tidakDiproses };
