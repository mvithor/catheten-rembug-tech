// Pertanyaan tentang pesanan. Angka berasal dari layanan yang sama dengan halaman Hari ini,
// Pesanan, dan rincian pesanan; di sini hanya disaring.
import { Op, type Attributes, type WhereOptions } from "sequelize";
import type { ModelDb, Order } from "@/db/models";
import type { PesananRingkas, StatusBayarTanya } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { ambilHariIni } from "../hari-ini";
import { daftarMenu } from "../menu";
import { daftarPesanan, saringTanggalKirim, teksTagihan, urutkanTerdekat } from "../pesanan";
import { ambilPesananRingkas } from "../pesanan-ringkas";
import type { Formulir, SaringTanya } from "./formulir";
import { MAKS_HASIL_TANYA, type Jawaban } from "./jawaban";
import { cariOrang } from "./nama";

export type Konteks = { accountId: string; sekarang: Date; model?: ModelDb };

export function statusCocok(statusBayar: PesananRingkas["statusBayar"], saring: StatusBayarTanya | null): boolean {
  if (!saring) return true;
  if (saring === "belum_lunas") return statusBayar !== "lunas";
  return statusBayar === saring;
}

const menagih = (saring: StatusBayarTanya | null) => saring === "belum_lunas" || saring === "belum_bayar";
const totalSisa = (pesanan: PesananRingkas[]) => pesanan.reduce((jumlah, satu) => jumlah + satu.sisa, 0);
const aktifSaja = (pesanan: PesananRingkas[]) => pesanan.filter((satu) => satu.status !== "batal");
const tautanPesanan = (pesanan: PesananRingkas[]) => (pesanan.length === 1 ? `/pesanan/${pesanan[0].id}` : "/pesanan");

/** Semua pesanan menurut halaman Pesanan (tanpa potongan halaman). */
async function semuaPesanan({ accountId, sekarang, model }: Konteks, dari: string | null, sampai: string | null) {
  const { baris } = await daftarPesanan(accountId, {
    status: "semua", dari: dari ?? undefined, sampai: sampai ?? undefined, hal: 1, per: Number.MAX_SAFE_INTEGER,
  }, model, sekarang);
  return aktifSaja(baris);
}

/** Pesanan tidak batal milik orang yang disebut, atau jawaban "tidak ada" dan "pilih". */
async function pesananOrang(konteks: Konteks, nama: string, saring: Pick<SaringTanya, "dari" | "sampai">) {
  const { accountId, sekarang, model } = konteks;
  const tidakAda = (saran: string[]): Jawaban =>
    ({ jenis: "tidak_ada", subjek: "pesanan", nama, saran, tujuan: "/pesanan" });
  const hasil = await cariOrang(accountId, nama, model);
  if (hasil.status === "pilih") {
    return { jawaban: { jenis: "pilih", subjek: "pelanggan", nama, pilihan: hasil.pilihan, tujuan: "/pelanggan" } as Jawaban };
  }
  if (hasil.status === "tidak_ada") return { jawaban: tidakAda(hasil.saran) };

  const { orang } = hasil;
  const milik: WhereOptions<Attributes<Order>> = { id: { [Op.in]: orang.idPesanan }, status: { [Op.ne]: "batal" } };
  const rentang = saring.dari || saring.sampai
    ? saringTanggalKirim(saring.dari ?? undefined, saring.sampai ?? undefined)
    : {};
  const pesanan = orang.idPesanan.length
    ? aktifSaja(await ambilPesananRingkas(accountId, { ...milik, ...rentang }, model))
    : [];
  // Tanpa saringan tanggal dan tetap kosong: orangnya tercatat tetapi tidak punya pesanan.
  if (!pesanan.length && !saring.dari && !saring.sampai) return { jawaban: tidakAda([]) };
  return {
    nama: orang.nama,
    pesanan: saring.dari || saring.sampai ? pesanan : urutkanTerdekat(pesanan, tanggalJakarta(sekarang)),
  };
}

export async function jawabPesanan(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { dari, sampai, statusBayar, topik } = formulir;
  const saring: SaringTanya = { nama: formulir.nama, dari, sampai, statusBayar, topik };
  let semua: PesananRingkas[];
  if (formulir.nama) {
    const orang = await pesananOrang(konteks, formulir.nama, formulir);
    if (orang.jawaban) return orang.jawaban;
    saring.nama = orang.nama;
    semua = orang.pesanan;
  } else {
    semua = await semuaPesanan(konteks, dari, sampai);
  }
  const cocok = semua.filter((satu) => statusCocok(satu.statusBayar, statusBayar));
  return {
    jenis: "pesanan",
    saring,
    pesanan: cocok.slice(0, MAKS_HASIL_TANYA),
    total: cocok.length,
    totalSisa: menagih(statusBayar) ? totalSisa(cocok) : null,
    tujuan: tautanPesanan(cocok),
  };
}

/** "Siapa yang belum bayar?" Total dihitung dari semua hasil, bukan hanya yang ditampilkan. */
export async function jawabBelumBayar(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { dari, sampai, topik } = formulir;
  const statusBayar = formulir.statusBayar === "belum_bayar" ? "belum_bayar" as const : "belum_lunas" as const;
  const cocok = (await semuaPesanan(konteks, dari, sampai))
    .filter((satu) => satu.sisa > 0 && statusCocok(satu.statusBayar, statusBayar));
  return {
    jenis: "belum_bayar",
    saring: { nama: null, dari, sampai, statusBayar, topik },
    pesanan: cocok.slice(0, MAKS_HASIL_TANYA),
    total: cocok.length,
    totalSisa: totalSisa(cocok),
    tujuan: tautanPesanan(cocok),
  };
}

/** Tagihan satu orang. Teksnya dari fungsi yang sama dengan halaman rincian pesanan. */
export async function jawabTagihan(konteks: Konteks, formulir: Formulir, nama: string): Promise<Jawaban> {
  const orang = await pesananOrang(konteks, nama, formulir);
  if (orang.jawaban) return orang.jawaban;
  const tagih = orang.pesanan.filter((satu) => satu.sisa > 0);
  const satuan = new Map(tagih.length
    ? (await daftarMenu(konteks.accountId, konteks.model)).map((menu) => [menu.nama, menu.satuan])
    : []);
  return {
    jenis: "tagihan",
    nama: orang.nama,
    dari: formulir.dari,
    sampai: formulir.sampai,
    pesanan: tagih.slice(0, MAKS_HASIL_TANYA),
    total: tagih.length,
    totalSisa: totalSisa(tagih),
    teks: tagih.slice(0, MAKS_HASIL_TANYA).flatMap((satu) => teksTagihan(satu, satuan) ?? []),
    tujuan: tautanPesanan(tagih),
  };
}

export async function jawabJadwal({ accountId, sekarang, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const hariIni = tanggalJakarta(sekarang);
  const tanggal = formulir.dari ?? formulir.sampai ?? hariIni;
  const { jadwal } = await ambilHariIni(accountId, tanggal, model);
  return {
    jenis: "jadwal",
    tanggal,
    pesanan: jadwal.slice(0, MAKS_HASIL_TANYA),
    total: jadwal.length,
    totalBox: jadwal.reduce((jumlah, satu) => jumlah + satu.totalBox, 0),
    tujuan: tanggal === hariIni ? "/" : "/pesanan",
  };
}

/** Daftar masak per hari, seperti Hari ini. Rentang beberapa hari dijawab untuk satu hari. */
export async function jawabDaftarMasak({ accountId, sekarang, model }: Konteks, formulir: Formulir): Promise<Jawaban> {
  const hariIni = tanggalJakarta(sekarang);
  const { dari, sampai } = formulir;
  const perHari = Boolean(dari && sampai && dari !== sampai);
  const tanggal = perHari && dari! <= hariIni && hariIni <= sampai! ? hariIni : dari ?? sampai ?? hariIni;
  const { daftarMasak } = await ambilHariIni(accountId, tanggal, model);
  return {
    jenis: "daftar_masak",
    tanggal,
    perHari,
    daftar: daftarMasak,
    totalBox: daftarMasak.reduce((jumlah, satu) => jumlah + satu.jumlah, 0),
    tujuan: "/",
  };
}

/** Perubahan pesanan dari order_events. Tanpa nama: "Perubahan terbaru" di Hari ini. */
export async function jawabRiwayat(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { accountId, sekarang, model } = konteks;
  const nama = formulir.nama;
  if (!nama) {
    const { perubahan } = await ambilHariIni(accountId, tanggalJakarta(sekarang), model);
    return {
      jenis: "riwayat",
      nama: null,
      total: perubahan.length,
      riwayat: perubahan.map((satu) => ({ ...satu, tanggalKirim: null })),
      tujuan: "/",
    };
  }
  // Pesanan batal ikut: pembatalan juga bagian riwayat.
  const hasil = await cariOrang(accountId, nama, model);
  if (hasil.status === "pilih") {
    return { jenis: "pilih", subjek: "pelanggan", nama, pilihan: hasil.pilihan, tujuan: "/pelanggan" };
  }
  if (hasil.status === "tidak_ada" || !hasil.orang.idPesanan.length) {
    const saran = hasil.status === "tidak_ada" ? hasil.saran : [];
    return { jenis: "tidak_ada", subjek: "pesanan", nama, saran, tujuan: "/pesanan" };
  }
  const id = hasil.orang.idPesanan;
  const [baris, pesanan] = await Promise.all([
    kueriAkun(accountId, model).riwayatPesanan.findAll({
      where: { orderId: { [Op.in]: id } }, order: [["createdAt", "DESC"]],
    }),
    ambilPesananRingkas(accountId, { id: { [Op.in]: id } }, model),
  ]);
  const tanggalKirim = new Map(pesanan.map((satu) => [satu.id, satu.tanggalKirim]));
  return {
    jenis: "riwayat",
    nama: hasil.orang.nama,
    total: baris.length,
    riwayat: baris.slice(0, MAKS_HASIL_TANYA).map((satu) => ({
      keterangan: satu.getDataValue("keterangan"),
      waktu: satu.getDataValue("createdAt").toISOString(),
      // Tanggal kirim hanya perlu bila pesanannya lebih dari satu.
      tanggalKirim: pesanan.length > 1 ? tanggalKirim.get(satu.getDataValue("orderId")) ?? null : null,
    })),
    tujuan: tautanPesanan(pesanan),
  };
}
