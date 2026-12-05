// Pertanyaan tentang pesanan. Angka berasal dari layanan yang sama dengan halaman Hari ini,
// Pesanan, dan rincian pesanan; di sini hanya disaring.
import { Op } from "sequelize";
import type { ModelDb } from "@/db/models";
import type { PesananRingkas, StatusBayarTanya } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { cariMenu, kunciRekapMenu } from "@/lib/periksa/perubahan";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { ambilHariIni } from "../hari-ini";
import { daftarMenu } from "../menu";
import { daftarPesanan, saringTanggalKirim, teksTagihan, urutkanTerdekat } from "../pesanan";
import { ambilPesananRingkas } from "../pesanan-ringkas";
import type { Formulir, SaringTanya } from "./formulir";
import { MAKS_HASIL_TANYA, type Jawaban } from "./jawaban";
import { cariOrang, namaCocok, pilihNama } from "./nama";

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

type SaringMenu = { nama: string | null; muat: (pesanan: PesananRingkas) => boolean };

// Nama menu dinormalkan, sama dengan kelompok rekap: menu di luar daftar ditulis bebas.
const menuSama = (a: string, b: string) => kunciRekapMenu(a) === kunciRekapMenu(b);
const berisi = (menu: string) => (pesanan: PesananRingkas) =>
  pesanan.item.some((item) => menuSama(item.namaMenu, menu));

/** Menu yang disebut, dicocokkan lewat nama atau alias. Yang tidak jelas tidak ditebak. */
export async function saringMenu(
  konteks: Konteks,
  sebutan: string | null,
): Promise<{ jawaban: Jawaban } | ({ jawaban?: undefined } & SaringMenu)> {
  if (!sebutan) return { nama: null, muat: () => true };
  const { accountId, model } = konteks;
  const semua = await daftarMenu(accountId, model);
  const tepat = cariMenu(sebutan, semua.filter((satu) => satu.aktif)) ?? cariMenu(sebutan, semua);
  if (tepat) return { nama: tepat.nama, muat: berisi(tepat.nama) };
  // Menu di luar daftar ("siapa pesan nasi liwet?") dicari di nama menu pesanan.
  const tercatat = (await semuaPesanan(konteks, null, null)).flatMap((satu) => satu.item)
    .find((item) => menuSama(item.namaMenu, sebutan));
  if (tercatat) return { nama: tercatat.namaMenu, muat: berisi(tercatat.namaMenu) };

  const namaDari = (satu: (typeof semua)[number]) => [satu.nama, ...satu.alias];
  const sebagian = semua.filter((satu) => namaCocok(sebutan, namaDari(satu)));
  const tujuan = "/menu";
  if (sebagian.length > 1) {
    const pilihan = sebagian.map((satu) => satu.nama);
    return { jawaban: { jenis: "pilih", subjek: "menu", nama: sebutan, pilihan, senama: false, tujuan } };
  }
  const saran = (sebagian.length ? sebagian : pilihNama(sebutan, semua, namaDari).mirip).map((satu) => satu.nama);
  return { jawaban: { jenis: "tidak_ada", subjek: "menu", nama: sebutan, saran, tujuan } };
}

/** Pesanan tidak batal milik orang yang disebut, atau jawaban "tidak ada" dan "pilih". */
export async function pesananOrang(konteks: Konteks, nama: string, saring: Pick<SaringTanya, "dari" | "sampai">) {
  const { accountId, sekarang, model } = konteks;
  const hasil = await cariOrang(accountId, nama, model);
  if (hasil.status === "pilih") {
    const { pilihan, senama } = hasil;
    return {
      jawaban: { jenis: "pilih", subjek: "pelanggan", nama, pilihan, senama, tujuan: "/pelanggan" } as Jawaban,
    };
  }
  if (hasil.status === "tidak_ada") {
    return {
      jawaban: { jenis: "tidak_ada", subjek: "pesanan", nama, saran: hasil.saran, tujuan: "/pesanan" } as Jawaban,
    };
  }

  const { orang } = hasil;
  const berentang = Boolean(saring.dari || saring.sampai);
  const pesanan = aktifSaja(await ambilPesananRingkas(accountId, {
    id: { [Op.in]: orang.idPesanan },
    status: { [Op.ne]: "batal" },
    ...saringTanggalKirim(saring.dari ?? undefined, saring.sampai ?? undefined),
  }, model));
  return { nama: orang.nama, pesanan: berentang ? pesanan : urutkanTerdekat(pesanan, tanggalJakarta(sekarang)) };
}

export async function jawabPesanan(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { dari, sampai, statusBayar, topik } = formulir;
  const menu = await saringMenu(konteks, formulir.menu);
  if (menu.jawaban) return menu.jawaban;
  const saring: SaringTanya = { nama: formulir.nama, dari, sampai, statusBayar, topik, menu: menu.nama };
  let semua: PesananRingkas[];
  if (formulir.nama) {
    const orang = await pesananOrang(konteks, formulir.nama, formulir);
    if (orang.jawaban) return orang.jawaban;
    saring.nama = orang.nama;
    semua = orang.pesanan;
  } else {
    semua = await semuaPesanan(konteks, dari, sampai);
  }
  const cocok = semua.filter((satu) => menu.muat(satu) && statusCocok(satu.statusBayar, statusBayar));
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
  const menu = await saringMenu(konteks, formulir.menu);
  if (menu.jawaban) return menu.jawaban;
  const cocok = (await semuaPesanan(konteks, dari, sampai))
    .filter((satu) => satu.sisa > 0 && menu.muat(satu) && statusCocok(satu.statusBayar, statusBayar));
  return {
    jenis: "belum_bayar",
    saring: { nama: null, dari, sampai, statusBayar, topik, menu: menu.nama },
    pesanan: cocok.slice(0, MAKS_HASIL_TANYA),
    total: cocok.length,
    totalSisa: totalSisa(cocok),
    tujuan: tautanPesanan(cocok),
  };
}

/** Tagihan satu orang. Teksnya dari fungsi yang sama dengan halaman rincian pesanan. */
export async function jawabTagihan(konteks: Konteks, formulir: Formulir, nama: string): Promise<Jawaban> {
  const menu = await saringMenu(konteks, formulir.menu);
  if (menu.jawaban) return menu.jawaban;
  const orang = await pesananOrang(konteks, nama, formulir);
  if (orang.jawaban) return orang.jawaban;
  const tagih = orang.pesanan.filter((satu) => satu.sisa > 0 && menu.muat(satu));
  const satuan = new Map(tagih.length
    ? (await daftarMenu(konteks.accountId, konteks.model)).map((satu) => [satu.nama, satu.satuan])
    : []);
  return {
    jenis: "tagihan",
    nama: orang.nama,
    menu: menu.nama,
    dari: formulir.dari,
    sampai: formulir.sampai,
    pesanan: tagih.slice(0, MAKS_HASIL_TANYA),
    total: tagih.length,
    totalSisa: totalSisa(tagih),
    teks: tagih.slice(0, MAKS_HASIL_TANYA).flatMap((satu) => teksTagihan(satu, satuan) ?? []),
    tujuan: tautanPesanan(tagih),
  };
}

export async function jawabJadwal(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { accountId, sekarang, model } = konteks;
  const hariIni = tanggalJakarta(sekarang);
  const tanggal = formulir.dari ?? hariIni;
  const menu = await saringMenu(konteks, formulir.menu);
  if (menu.jawaban) return menu.jawaban;
  const hari = await ambilHariIni(accountId, tanggal, model);
  const jadwal = hari.jadwal.filter(menu.muat);
  const dihitung = (item: PesananRingkas["item"][number]) => !menu.nama || menuSama(item.namaMenu, menu.nama);
  return {
    jenis: "jadwal",
    tanggal,
    menu: menu.nama,
    pesanan: jadwal.slice(0, MAKS_HASIL_TANYA),
    total: jadwal.length,
    totalBox: jadwal.flatMap((satu) => satu.item).filter(dihitung).reduce((jumlah, item) => jumlah + item.jumlah, 0),
    // Kapasitas berlaku untuk semua box sehari, jadi tidak dibandingkan dengan box satu menu.
    kapasitas: menu.nama ? null : hari.kapasitasBoxHarian ?? null,
    kapasitasSatuan: hari.kapasitasSatuan,
    tujuan: tanggal === hariIni ? "/" : "/pesanan",
  };
}

/** Daftar masak per hari, seperti Hari ini. Rentang beberapa hari dijawab untuk satu hari. */
export async function jawabDaftarMasak(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { accountId, sekarang, model } = konteks;
  const hariIni = tanggalJakarta(sekarang);
  const { dari, sampai } = formulir;
  // Rentang satu ujung ("mulai besok") juga lebih dari satu hari.
  const perHari = Boolean(dari || sampai) && dari !== sampai;
  const memuatHariIni = (!dari || dari <= hariIni) && (!sampai || hariIni <= sampai);
  const tanggal = perHari && memuatHariIni ? hariIni : dari ?? sampai ?? hariIni;
  const menu = await saringMenu(konteks, formulir.menu);
  if (menu.jawaban) return menu.jawaban;
  const hari = await ambilHariIni(accountId, tanggal, model);
  const daftar = hari.daftarMasak
    .filter((satu) => !menu.nama || menuSama(satu.namaMenu, menu.nama))
    // Urutan sama dengan halaman Hari ini: jumlah terbanyak dulu.
    .sort((a, b) => b.jumlah - a.jumlah);
  return {
    jenis: "daftar_masak",
    tanggal,
    perHari,
    menu: menu.nama,
    daftar,
    totalBox: daftar.reduce((jumlah, satu) => jumlah + satu.jumlah, 0),
    kapasitas: menu.nama ? null : hari.kapasitasBoxHarian ?? null,
    kapasitasSatuan: hari.kapasitasSatuan,
    tujuan: "/",
  };
}

/** Perubahan pesanan dari order_events. Tanpa nama: "Perubahan terbaru" di Hari ini. */
export async function jawabRiwayat(konteks: Konteks, formulir: Formulir): Promise<Jawaban> {
  const { accountId, sekarang, model } = konteks;
  const nama = formulir.nama;
  // Riwayat belum disaring menurut tanggal; jawabannya mengatakan itu.
  const tanggalDiabaikan = Boolean(formulir.dari || formulir.sampai);
  if (!nama) {
    const { perubahan } = await ambilHariIni(accountId, tanggalJakarta(sekarang), model);
    return {
      jenis: "riwayat",
      nama: null,
      total: perubahan.length,
      tanggalDiabaikan,
      riwayat: perubahan.map((satu) => ({ ...satu, tanggalKirim: null })),
      tujuan: "/",
    };
  }
  const hasil = await cariOrang(accountId, nama, model, true);
  if (hasil.status === "pilih") {
    const { pilihan, senama } = hasil;
    return { jenis: "pilih", subjek: "pelanggan", nama, pilihan, senama, tujuan: "/pelanggan" };
  }
  if (hasil.status === "tidak_ada") {
    return { jenis: "tidak_ada", subjek: "pesanan", nama, saran: hasil.saran, tujuan: "/pesanan" };
  }
  // Setelah orangnya jelas, riwayat pesanannya yang batal ikut: pembatalan juga perubahan.
  const id = [...hasil.orang.idPesanan, ...hasil.orang.idBatal];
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
    tanggalDiabaikan,
    riwayat: baris.slice(0, MAKS_HASIL_TANYA).map((satu) => ({
      keterangan: satu.getDataValue("keterangan"),
      waktu: satu.getDataValue("createdAt").toISOString(),
      // Tanggal kirim hanya perlu bila pesanannya lebih dari satu.
      tanggalKirim: pesanan.length > 1 ? tanggalKirim.get(satu.getDataValue("orderId")) ?? null : null,
    })),
    tujuan: tautanPesanan(pesanan),
  };
}
