// "Tanya ke bot" (Spek 12, B1 sampai B11). AI hanya mengisi formulir; di sini formulirnya
// diarahkan ke fungsi layanan yang sama dengan halaman web. Hanya membaca database.
import type { ModelDb } from "@/db/models";
import type { TanyaPesanan } from "@/lib/kontrak";
import { jenisDrafUsaha } from "@/lib/kontrak";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { cariMenu, samakan } from "@/lib/periksa/perubahan";
import { daftarDraf } from "../draf";
import { ambilHariIni } from "../hari-ini";
import { daftarMenu } from "../menu";
import { daftarPelanggan } from "../pelanggan";
import { ambilPenjualan, susunPenjualan } from "../penjualan";
import { rapikanTanya, type Formulir } from "./formulir";
import { MAKS_HASIL_TANYA, type Jawaban } from "./jawaban";
import { labelPilihan, namaCocok, pilihNama } from "./nama";
import {
  jawabBelumBayar, jawabDaftarMasak, jawabJadwal, jawabPesanan, jawabRiwayat, jawabTagihan, pesananOrang,
  type Konteks,
} from "./pesanan";
import { ambilUangMasuk } from "./uang-masuk";

export * from "./formulir";
export * from "./jawaban";

async function jawabUangMasuk({ accountId, sekarang, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const hariIni = tanggalJakarta(sekarang);
  // "Sejak X" berakhir hari ini; "sampai X" tanpa batas awal; tanpa tanggal berarti hari ini.
  const sampai = formulir.sampai ?? (formulir.dari && formulir.dari > hariIni ? formulir.dari : hariIni);
  const dari = formulir.dari ?? (formulir.sampai ? null : hariIni);
  const [{ jumlah, dariBatal, pembayaran }, harian] = await Promise.all([
    ambilUangMasuk(accountId, dari, sampai, model),
    dari === sampai ? ambilHariIni(accountId, sampai, model) : null,
  ]);
  const pesanan = new Set(pembayaran.map(({ orderId }) => orderId));
  const satuPesanan = pesanan.size === 1 ? `/pesanan/${[...pesanan][0]}` : "/pesanan";
  return {
    jenis: "uang_masuk",
    dari,
    sampai,
    hariIni: dari === hariIni && sampai === hariIni,
    kiriman: harian?.pembayaran ?? null,
    jumlah,
    dariBatal,
    pembayaran: pembayaran.slice(0, MAKS_HASIL_TANYA).map(({ nama, jumlah }) => ({ nama, jumlah })),
    total: pembayaran.length,
    // Untuk hari ini, halaman Hari ini memuat bagian pertama jawaban.
    tujuan: dari === hariIni && sampai === hariIni ? "/" : satuPesanan,
  };
}

const hariTerakhir = (bulan: string) => {
  const [tahun, nomor] = bulan.split("-").map(Number);
  return new Date(Date.UTC(tahun, nomor, 0)).toISOString().slice(0, 10);
};

/** Penjualan per bulan, yaitu bulan tanggal akhir yang diminta. Dengan nama: pesanan orang itu saja. */
async function jawabPenjualan(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { accountId, sekarang, model } = konteks;
  const { dari, sampai, topik } = formulir;
  const hariIni = tanggalJakarta(sekarang);
  const bulan = (sampai ?? (dari && dari > hariIni ? dari : hariIni)).slice(0, 7);
  const [awal, akhir] = [`${bulan}-01`, hariTerakhir(bulan)];
  const lintas = dari ? !dari.startsWith(bulan) : Boolean(sampai);
  const sebagian = Boolean(dari || sampai) && !(dari === awal && sampai === akhir);
  const dasar = {
    jenis: "penjualan" as const,
    bulan,
    menu: formulir.menu,
    rentang: lintas ? "lintas" as const : sebagian ? "sebagian" as const : null,
    topik,
    tujuan: "/penjualan",
  };
  if (!formulir.nama) return { ...dasar, nama: null, data: await ambilPenjualan(accountId, bulan, model) };

  const orang = await pesananOrang(konteks, formulir.nama, { dari: awal, sampai: akhir });
  if (orang.jawaban) return orang.jawaban;
  // Hitungannya sama dengan halaman Penjualan, hanya pesanannya disaring ke orang ini.
  return { ...dasar, nama: orang.nama, data: susunPenjualan(bulan, orang.pesanan) };
}

async function jawabPelanggan({ accountId, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { nama, topik } = formulir;
  const semua = await daftarPelanggan(accountId, undefined, model);
  const tujuan = "/pelanggan";
  if (!nama) {
    return { jenis: "daftar_pelanggan", pelanggan: semua.slice(0, MAKS_HASIL_TANYA), total: semua.length, tujuan };
  }
  const namaDari = (satu: (typeof semua)[number]) => [satu.nama, ...(satu.namaLain ?? [])];
  const { cocok } = pilihNama(nama, semua, namaDari);
  // Yang tidak punya pesanan aktif tidak ditawarkan selama ada pilihan lain, dan tidak disarankan.
  const berpesanan = cocok.filter((satu) => satu.pesanan > 0);
  const terpilih = berpesanan.length ? berpesanan : cocok;
  if (terpilih.length === 1) {
    const sepanjangWaktu = Boolean(formulir.dari || formulir.sampai);
    return { jenis: "pelanggan", topik, sepanjangWaktu, pelanggan: terpilih[0], tujuan };
  }
  if (terpilih.length) {
    const label = labelPilihan(terpilih, (satu) => satu.nama, (satu) => satu.alamat,
      (satu) => satu.telepon || `${satu.pesanan} pesanan`);
    return { jenis: "pilih", subjek: "pelanggan", nama, ...label, tujuan };
  }
  const { mirip } = pilihNama(nama, semua.filter((satu) => satu.pesanan > 0), namaDari);
  const saran = [...new Set(mirip.map((satu) => satu.nama))];
  return { jenis: "tidak_ada", subjek: "pelanggan", nama, saran, tujuan };
}

async function jawabMenu({ accountId, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const semua = await daftarMenu(accountId, model);
  const aktif = semua.filter((satu) => satu.aktif);
  const tujuan = "/menu";
  // AI kadang menaruh nama menu di `nama`.
  const diminta = formulir.menu ?? formulir.nama;
  if (!diminta) return { jenis: "menu", diminta: null, menu: aktif, tujuan };

  const tepat = cariMenu(diminta, aktif) ?? cariMenu(diminta, semua);
  if (tepat) return { jenis: "menu", diminta, menu: semua.filter((satu) => satu.id === tepat.id), tujuan };
  // Sebutan sebagian ("bakpia"): semua menu yang memuat kata itu ditampilkan.
  const sebagian = aktif.filter((satu) => namaCocok(diminta, [satu.nama, ...satu.alias]));
  if (sebagian.length) return { jenis: "menu", diminta, menu: sebagian, tujuan };
  const saran = aktif.filter((satu) => samakan(satu.nama).includes(samakan(diminta).split(" ")[0]));
  const { mirip } = pilihNama(diminta, aktif, (satu) => [satu.nama, ...satu.alias]);
  const nama = [...new Set([...mirip, ...saran].map((satu) => satu.nama))].slice(0, 3);
  return { jenis: "tidak_ada", subjek: "menu", nama: diminta, saran: nama, tujuan };
}

async function jawabBelumDicek({ accountId, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { dari, sampai } = formulir;
  const semua = await daftarDraf(accountId, model);
  const namaDraf = (satu: (typeof semua)[number]) =>
    [satu.data.perubahanUsaha?.nama, satu.data.pelanggan.nama, satu.sasaran?.namaTampil]
      .filter((nama): nama is string => Boolean(nama));
  const pilihan = formulir.nama ? pilihNama(formulir.nama, semua, namaDraf) : null;
  const milik = pilihan?.cocok ?? semua;
  if (pilihan && !milik.length) {
    const saran = [...new Set(pilihan.mirip.flatMap((satu) => namaDraf(satu).slice(0, 1)))];
    return { jenis: "tidak_ada", subjek: "pesanan", nama: formulir.nama!, saran, tujuan: "/cek" };
  }
  // Tanggal yang disebut menyaring tanggal kirim draf.
  const kirim = (satu: (typeof semua)[number]) => satu.data.kirim.tanggal ?? satu.sasaran?.tanggalKirim ?? null;
  const berentang = Boolean(dari || sampai);
  const draf = berentang
    ? milik.filter((satu) => {
      const tanggal = kirim(satu);
      return !jenisDrafUsaha(satu.jenis) && tanggal !== null && (!dari || tanggal >= dari) && (!sampai || tanggal <= sampai);
    })
    : milik;
  return {
    jenis: "belum_dicek",
    dari,
    sampai,
    draf,
    tanpaTanggal: berentang ? milik.filter((satu) => !jenisDrafUsaha(satu.jenis) && kirim(satu) === null).length : 0,
    tujuan: draf.length === 1 ? `/cek/${draf[0].id}` : "/cek",
  };
}

function halamanUbah({ topik, menu, nama }: Formulir): string {
  if (topik === "ubah_menu") return "/menu";
  if (topik === "ubah_pelanggan") return "/pelanggan";
  if (topik === "hapus") return "/pesanan";
  return menu ? "/menu" : nama ? "/pelanggan" : "/pesanan";
}

/** Cari jawaban untuk satu formulir milik akun pengirim. */
export async function cariJawaban(
  accountId: string,
  tanya: TanyaPesanan | null | undefined,
  sekarang = new Date(),
  model?: ModelDb,
): Promise<Jawaban> {
  const konteks: Konteks = { accountId, sekarang, model };
  const formulir = rapikanTanya(tanya);
  const { jenis, nama, dari, sampai, statusBayar, topik } = formulir;
  if (jenis === "ubah_di_web") return { jenis, tujuan: halamanUbah(formulir) };
  if (topik === "batal") return { jenis: "pesanan_batal", tujuan: "/pesanan" };
  // Topik penjualan menang atas jenis yang mirip ("menu terlaris", "pelanggan terbesar", "untung").
  if (topik === "menu_terlaris" || topik === "pelanggan_terbesar" || topik === "laba") {
    return jawabPenjualan(konteks, formulir);
  }

  switch (jenis) {
    case "pesanan":
      return !nama && (statusBayar === "belum_lunas" || statusBayar === "belum_bayar")
        ? jawabBelumBayar(konteks, formulir)
        : jawabPesanan(konteks, formulir);
    case "tagihan":
      return nama ? jawabTagihan(konteks, formulir, nama) : jawabBelumBayar(konteks, formulir);
    case "jadwal": {
      // Jadwal seseorang, yang disaring status bayarnya, atau beberapa hari dijawab dari daftar pesanan.
      const beberapaHari = Boolean(dari || sampai) && dari !== sampai;
      if (!nama && !statusBayar && !beberapaHari) return jawabJadwal(konteks, formulir);
      // "Jadwal sampai Jumat" dimulai hari ini, bukan dari pesanan lama.
      const hariIni = tanggalJakarta(sekarang);
      const mulaiHariIni = !dari && sampai && sampai >= hariIni;
      return jawabPesanan(konteks, mulaiHariIni ? { ...formulir, dari: hariIni } : formulir);
    }
    case "daftar_masak":
      return nama ? jawabPesanan(konteks, formulir) : jawabDaftarMasak(konteks, formulir);
    case "uang_masuk":
      return nama ? jawabPesanan(konteks, { ...formulir, topik: "bayar" }) : jawabUangMasuk(konteks, formulir);
    case "penjualan":
      return jawabPenjualan(konteks, formulir);
    case "pelanggan":
      return jawabPelanggan(konteks, formulir);
    case "menu":
      return jawabMenu(konteks, formulir);
    case "belum_dicek":
      return jawabBelumDicek(konteks, formulir);
    case "riwayat":
      return jawabRiwayat(konteks, formulir);
    case "excel":
      return { jenis: "excel", dari, sampai, tujuan: "/penjualan" };
  }
}
