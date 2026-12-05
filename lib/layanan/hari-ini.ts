// "Hari ini" (Spek 05). Dipakai route web dan perintah WhatsApp, sehingga angkanya sama.
import { Op } from "sequelize";
import type { ModelDb } from "@/db/models";
import type { Draf, HariIni, PesananRingkas } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { formatUang } from "@/lib/format";
import { kunciRekapMenu } from "@/lib/periksa/perubahan";
import { tanggalJakarta } from "@/lib/periksa/tanggal";
import { satuanKapasitas } from "@/lib/periksa/kapasitas";
import { ambilKapasitas } from "./kapasitas";
import { ambilPesananRingkas } from "./pesanan-ringkas";

// Pita tanggal: kemarin sampai tujuh hari ke depan.
const PITA_SEBELUM = 1;
const PITA_SESUDAH = 7;
const BANYAK_PERUBAHAN = 5;

type DrafTunggu = Pick<Draf, "id" | "jenis" | "data" | "pemeriksaan">;

const JUDUL_CEK: Record<Draf["jenis"], string> = {
  pesanan_baru: "Cek pesanan",
  ubah: "Cek perubahan",
  batal: "Cek pembatalan",
  info_bayar: "Cek pembayaran",
  ubah_pelanggan: "Cek data pelanggan",
  ubah_menu: "Cek perubahan menu",
  selesai: "Tandai selesai",
};

function geserHari(tanggal: string, hari: number) {
  const hasil = new Date(`${tanggal}T00:00:00Z`);
  hasil.setUTCDate(hasil.getUTCDate() + hari);
  return hasil.toISOString().slice(0, 10);
}

const jumlahkan = <T>(daftar: T[], nilai: (satu: T) => number) => daftar.reduce((total, satu) => total + nilai(satu), 0);

/** Hitungan murni. `pesanan` tidak memuat yang batal. */
export function susunHariIni(
  tanggal: string,
  pesanan: PesananRingkas[],
  draf: DrafTunggu[],
  perubahan: HariIni["perubahan"],
): HariIni {
  const padaTanggal = (hari: string) => pesanan.filter((baris) => baris.tanggalKirim === hari);
  const jadwal = padaTanggal(tanggal);
  const besok = padaTanggal(geserHari(tanggal, 1));

  const perluTindakan: HariIni["perluTindakan"] = draf.map((satu) => ({
    jenis: "cek",
    judul: `${JUDUL_CEK[satu.jenis]} ${satu.data.perubahanUsaha?.nama ?? satu.data.pelanggan.nama ?? "tanpa nama"}`,
    keterangan: satu.pemeriksaan.filter((cek) => !cek.lulus).map((cek) => cek.pesan).join(" ") || "Menunggu persetujuan.",
    draftId: satu.id,
  }));
  for (const baris of jadwal.filter(({ sisa }) => sisa > 0)) {
    perluTindakan.push({
      jenis: "tagih",
      judul: `${baris.statusBayar === "dp" ? "Sisa bayar" : "Tagihan"} ${baris.namaTampil}`,
      keterangan: `${formatUang(baris.sisa)} untuk ${baris.item.map((item) => `${item.namaMenu} ${item.jumlah}`).join(", ")}.`,
      orderId: baris.id,
    });
  }
  if (besok.length) {
    perluTindakan.push({
      jenis: "besok",
      judul: "Siapkan pesanan besok",
      keterangan: `${jumlahkan(besok, (baris) => baris.totalBox)} box dari ${besok.length} pesanan.`,
    });
  }

  // Kunci rekap dinormalkan: menu di luar daftar ditulis bebas oleh pelanggan.
  const masak = new Map<string, { namaMenu: string; jumlah: number }>();
  for (const { namaMenu, jumlah } of jadwal.flatMap((baris) => baris.item)) {
    const kunci = kunciRekapMenu(namaMenu);
    const ada = masak.get(kunci);
    if (ada) ada.jumlah += jumlah;
    else masak.set(kunci, { namaMenu, jumlah });
  }

  return {
    tanggal,
    pita: Array.from({ length: PITA_SEBELUM + PITA_SESUDAH + 1 }, (_, urutan) => {
      const hari = geserHari(tanggal, urutan - PITA_SEBELUM);
      return {
        tanggal: hari,
        totalBox: jumlahkan(padaTanggal(hari), (baris) => baris.totalBox),
        menunggu: draf.filter((satu) => !satu.data.perubahanUsaha && satu.data.kirim.tanggal === hari).length,
      };
    }),
    perluTindakan,
    jadwal,
    daftarMasak: [...masak.values()],
    pembayaran: {
      nilai: jumlahkan(jadwal, (baris) => baris.total),
      masuk: jumlahkan(jadwal, (baris) => baris.dibayar),
      belum: jumlahkan(jadwal, (baris) => baris.sisa),
    },
    perubahan,
  };
}

/** `tanggal` "YYYY-MM-DD"; bawaan hari ini WIB. */
export async function ambilHariIni(
  accountId: string,
  tanggal = tanggalJakarta(new Date()),
  model?: ModelDb,
): Promise<HariIni> {
  const kueri = kueriAkun(accountId, model);
  const [pesanan, draf, riwayat, kapasitas] = await Promise.all([
    ambilPesananRingkas(accountId, {
      status: { [Op.ne]: "batal" },
      tanggalKirim: { [Op.between]: [geserHari(tanggal, -PITA_SEBELUM), geserHari(tanggal, PITA_SESUDAH)] },
    }, model),
    kueri.draf.findAll({ where: { status: "menunggu" }, order: [["createdAt", "ASC"]] }),
    kueri.riwayatPesanan.findAll({ order: [["createdAt", "DESC"]], limit: BANYAK_PERUBAHAN }),
    ambilKapasitas(kueri, { dari: tanggal, sampai: tanggal }),
  ]);

  const hasil = susunHariIni(
    tanggal,
    pesanan,
    draf.map((satu) => satu.get({ plain: true })),
    riwayat.map((satu) => ({
      keterangan: satu.getDataValue("keterangan"),
      waktu: satu.getDataValue("createdAt").toISOString(),
    })),
  );
  return {
    ...hasil,
    kapasitasBoxHarian: kapasitas?.batas ?? null,
    // Kapasitas menghitung semua item; label "box" hanya bila semua item hari itu box.
    kapasitasSatuan: satuanKapasitas(kapasitas?.satuanLainPerTanggal?.[tanggal]),
  };
}
