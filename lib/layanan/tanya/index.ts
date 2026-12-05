// "Tanya ke bot" (Spek 12, B1 sampai B11). AI hanya mengisi formulir; di sini formulirnya
// diarahkan ke fungsi layanan yang sama dengan halaman web. Hanya membaca database.
import type { ModelDb } from "@/db/models";
import type { TanyaPesanan } from "@/lib/kontrak";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { cariMenu, samakan } from "@/lib/periksa/perubahan";
import { daftarDraf } from "../draf";
import { ambilHariIni } from "../hari-ini";
import { daftarMenu } from "../menu";
import { daftarPelanggan } from "../pelanggan";
import { ambilPenjualan } from "../penjualan";
import { rapikanTanya, type Formulir } from "./formulir";
import { MAKS_HASIL_TANYA, type Jawaban } from "./jawaban";
import { namaCocok, pilihNama } from "./nama";
import {
  jawabBelumBayar, jawabDaftarMasak, jawabJadwal, jawabPesanan, jawabRiwayat, jawabTagihan, type Konteks,
} from "./pesanan";
import { ambilUangMasuk } from "./uang-masuk";

export * from "./formulir";
export * from "./jawaban";

async function jawabUangMasuk({ accountId, sekarang, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const hariIni = tanggalJakarta(sekarang);
  const dari = formulir.dari ?? formulir.sampai ?? hariIni;
  const sampai = formulir.sampai ?? dari;
  const [{ jumlah, dariBatal, pembayaran }, harian] = await Promise.all([
    ambilUangMasuk(accountId, dari, sampai, model),
    dari === sampai ? ambilHariIni(accountId, dari, model) : null,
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

async function jawabPenjualan({ accountId, sekarang, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { dari, sampai, topik } = formulir;
  const bulan = (dari ?? sampai ?? tanggalJakarta(sekarang)).slice(0, 7);
  // Penjualan dihitung per bulan. Rentang yang bukan sebulan penuh diberi keterangan.
  const sebagian = Boolean(dari || sampai)
    && !(dari === `${bulan}-01` && sampai?.startsWith(bulan) && sampai >= `${bulan}-28`);
  return {
    jenis: "penjualan",
    bulan,
    sebagian,
    topik,
    data: await ambilPenjualan(accountId, bulan, model),
    tujuan: "/penjualan",
  };
}

async function jawabPelanggan({ accountId, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { nama, topik } = formulir;
  const semua = await daftarPelanggan(accountId, undefined, model);
  const tujuan = "/pelanggan";
  if (!nama) {
    return { jenis: "daftar_pelanggan", pelanggan: semua.slice(0, MAKS_HASIL_TANYA), total: semua.length, tujuan };
  }
  const { cocok, mirip } = pilihNama(nama, semua, (satu) => [satu.nama, ...(satu.namaLain ?? [])]);
  if (cocok.length === 1) return { jenis: "pelanggan", topik, pelanggan: cocok[0], tujuan };
  if (cocok.length) {
    const pilihan = cocok.map((satu) => (satu.alamat ? `${satu.nama} (${satu.alamat})` : satu.nama));
    return { jenis: "pilih", subjek: "pelanggan", nama, pilihan, tujuan };
  }
  return { jenis: "tidak_ada", subjek: "pelanggan", nama, saran: mirip.map((satu) => satu.nama), tujuan };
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
  const semua = await daftarDraf(accountId, model);
  const namaDraf = (satu: (typeof semua)[number]) =>
    [satu.data.pelanggan.nama, satu.sasaran?.namaTampil].filter((nama): nama is string => Boolean(nama));
  const pilihan = formulir.nama ? pilihNama(formulir.nama, semua, namaDraf) : null;
  const draf = pilihan?.cocok ?? semua;
  if (pilihan && !draf.length) {
    const saran = [...new Set(pilihan.mirip.flatMap((satu) => namaDraf(satu).slice(0, 1)))];
    return { jenis: "tidak_ada", subjek: "pesanan", nama: formulir.nama!, saran, tujuan: "/cek" };
  }
  return { jenis: "belum_dicek", draf, tujuan: draf.length === 1 ? `/cek/${draf[0].id}` : "/cek" };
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
  // Topik penjualan menang atas jenis yang mirip ("menu terlaris", "pelanggan terbesar").
  if (topik === "menu_terlaris" || topik === "pelanggan_terbesar") return jawabPenjualan(konteks, formulir);

  switch (jenis) {
    case "pesanan":
      return !nama && (statusBayar === "belum_lunas" || statusBayar === "belum_bayar")
        ? jawabBelumBayar(konteks, formulir)
        : jawabPesanan(konteks, formulir);
    case "tagihan":
      return nama ? jawabTagihan(konteks, formulir, nama) : jawabBelumBayar(konteks, formulir);
    case "jadwal":
      // Jadwal seseorang, yang disaring status bayarnya, atau beberapa hari dijawab dari daftar pesanan.
      return nama || statusBayar || (dari && sampai && dari !== sampai)
        ? jawabPesanan(konteks, formulir)
        : jawabJadwal(konteks, formulir);
    case "daftar_masak":
      return nama ? jawabPesanan(konteks, formulir) : jawabDaftarMasak(konteks, formulir);
    case "uang_masuk":
      return nama ? jawabPesanan(konteks, { ...formulir, topik: "bayar" }) : jawabUangMasuk(konteks, formulir);
    case "penjualan":
      return nama ? jawabPelanggan(konteks, formulir) : jawabPenjualan(konteks, formulir);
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
