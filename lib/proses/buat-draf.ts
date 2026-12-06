import { Op } from "sequelize";
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import type { EkstraksiV1 } from "@/lib/kontrak";
import { ekstrak, type BerkasAI, type HasilEkstrak } from "@/lib/ai";
import { getDb, kueriAkun } from "@/lib/db";
import { jenisDrafUsaha } from "@/lib/kontrak";
import {
  ambilDrafMenunggu, ambilMenuDraf, ambilPelangganDraf, ambilPesanDraf, ambilSasaranDraf, ambilSasaranKartu, HARI_MUNDUR_SELESAI,
  sumberMediaDraf, tanggalMundur, teksPesanDraf,
} from "@/lib/layanan/konteks-draf";
import { kapasitasUntuk } from "@/lib/layanan/kapasitas";
import { pesanDiteruskan, rujukanMedia, suaraDitunda } from "@/lib/layanan/penanda-pesan";
import { teksTanyaPelanggan } from "@/lib/layanan/teks-tanya";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { gabungJawaban, periksa, type MenuAktif, type PesananAktif } from "@/lib/periksa";
import { pesanAngkaBelumDipakai } from "@/lib/periksa/batas";
import { pulihkanIntentPesanan } from "@/lib/periksa/data-usaha";
import { jawabanUntukDraf, menuKoreksiAmbigu } from "@/lib/periksa/gabung";
import { menuUntukDraf } from "@/lib/periksa/perubahan";
import { cariSasaran, cariSasaranSelesai, namaCocok, namaDalamBukti } from "@/lib/periksa/sasaran";
import { jawabTanggalKirim, masalahTanggalKirim, tanggalJakarta, tanyaTanggalKirim } from "@/lib/periksa/tanggal";
import { buatKlienWa, TEKS_BUKAN_PESANAN, TEKS_JUDUL_TANYA, teksKartu } from "@/lib/wa";
import {
  penjelasanSasaran, penjelasanSudahLunas, penjelasanSudahSelesai, penjelasanTanpaPerubahan, TEKS_KARTU_TANPA_PERUBAHAN,
} from "@/lib/wa/teks";
import { judulPesan, miring, susunBlok } from "@/lib/wa/format-wa";
import { tidakDiproses } from "@/lib/wa/teks-hasil";
import { TEKS_BANYAK_PESANAN, teksKartuSenama } from "@/lib/wa/teks-pilah";
import { kenaliKataAksi, type KataAksi } from "./kata-aksi";
import { jawabTanya } from "./jawab-tanya";
import { ambilDrafLama, teksKartuLama } from "./balasan-draf";
import { siapkanDrafDataUsaha } from "./buat-draf-data-usaha";
import { siapkanDrafSelesai } from "./buat-draf-selesai";

type Kueri = ReturnType<typeof kueriAkun>;
type IsiKartu = Pick<Attributes<Draft>, "id" | "jenis" | "data" | "pemeriksaan" | "orderId" | "updatedAt">;
type DrafJawabanTanggal = Pick<Attributes<Draft>, "jenis" | "status" | "orderId" | "pemeriksaan" | "createdAt">;

function jawabanTanggalDraf(draf: DrafJawabanTanggal | null | undefined, teks: string, sekarang: Date): EkstraksiV1 | null | undefined {
  if (!draf || draf.status !== "menunggu" || !(draf.jenis === "pesanan_baru" || (draf.jenis === "ubah" && draf.orderId))) return;
  const tanya = tanyaTanggalKirim(draf.pemeriksaan ?? []);
  if (!tanya) return;
  const tanggal = jawabTanggalKirim(teks, tanya, sekarang, draf.createdAt ?? sekarang);
  if (tanggal == null) return tanggal;
  return {
    versi: "1", intent: draf.jenis, menjawab_draf: true, transkrip: null,
    pelanggan: { nama: null, bukti: null }, item: [],
    kirim: { tanggal, frasa_tanggal: teks, bukti: teks, jam: null, bagian_hari: null, cara: null, alamat: null },
    bayar: { status: null, nominal: null, bukti: null }, ragu: [], pertanyaan: [],
  };
}

/** Pesanan selesai (14 hari terakhir) yang cocok dengan nama dan tanggal pesan ubah atau batal. Hanya bila tepat satu. */
async function cariPesananSelesai(kueri: Kueri, data: EkstraksiV1, teks: string | null | undefined, sekarang: Date, transaction?: Transaction) {
  if (!data.pelanggan.nama) return null;
  const selesai = await ambilSasaranDraf(kueri, sekarang, transaction, {
    status: ["selesai"], dari: tanggalMundur(tanggalJakarta(sekarang), HARI_MUNDUR_SELESAI),
  });
  const calon = cariSasaranSelesai({ ekstraksi: data, teks, selesai, sekarang });
  return calon.length === 1 ? calon[0] : null;
}

function catatanAi(hasil: HasilEkstrak, draftId: string | null) {
  const { model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat } = hasil;
  return { model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat, draftId, tujuan: "ekstraksi" as const };
}

function isiKartu(draf: Omit<IsiKartu, "id" | "updatedAt">, menu: MenuAktif[], pesananAktif: PesananAktif[]) {
  const sasaran = pesananAktif.find((p) => p.id === draf.orderId);
  return teksKartu({ jenis: draf.jenis, data: draf.data, pemeriksaan: draf.pemeriksaan,
    sasaran, menu: menuUntukDraf(menu, draf.data, sasaran?.item) });
}

async function kirimKartu(
  kelompok: KelompokPesan, kueri: Kueri, draf: IsiKartu, menu: MenuAktif[], pesananAktif: PesananAktif[],
) {
  const isi = isiKartu(draf, menu, pesananAktif);
  // Kunci sama untuk percobaan ulang dari kelompok pesan yang sama.
  const klien = buatKlienWa();
  const kunci = `kartu:${kelompok.pesan[0].id}`;
  // Kartu data usaha dan selesai tidak punya isian yang bisa diubah di web.
  const kirim = jenisDrafUsaha(draf.jenis) || draf.jenis === "selesai"
    ? await klien.kirimKartu(kelompok.nomorWa, isi, draf.id, kunci, { bolehUbah: false })
    : await klien.kirimKartu(kelompok.nomorWa, isi, draf.id, kunci);
  if (!kirim.ok) throw new Error("Kartu draf gagal dikirim.");
  if (kirim.wamid) {
    // Kartu yang sedang dikirim tidak boleh mengaktifkan ulang versi sebelum PATCH web.
    // Postgres menyimpan mikrodetik, Date hanya milidetik: cocokkan dalam rentang satu milidetik.
    const versi = draf.updatedAt ? { [Op.gte]: draf.updatedAt, [Op.lt]: new Date(draf.updatedAt.getTime() + 1) } : undefined;
    // updated_at ikut bergeser ke waktu kartu tercatat terkirim (Sequelize mengisinya, tidak silent):
    // penyapu menunda "ya" yang ditulis sebelum waktu ini. Identitas versi kartu tetap kartuWaId.
    await kueri.draf.update(
      { kartuWaId: kirim.wamid },
      { where: { id: draf.id, status: "menunggu", ...(versi ? { updatedAt: versi } : {}) } },
    );
  }
}

/** Teks tanya untuk pelanggan, dikirim ke nomor pengirim pesan. Gagal kirim tidak membatalkan kartu. */
async function kirimTeksTanya(
  kelompok: KelompokPesan, { jenis, data, pemeriksaan }: Pick<IsiKartu, "jenis" | "data" | "pemeriksaan">,
  menu: MenuAktif[],
) {
  const tanya = teksTanyaPelanggan(jenis, data, menu, pemeriksaan);
  if (!tanya) return;
  const kunci = kelompok.pesan[0].id;
  try {
    const klien = buatKlienWa();
    const judul = await klien.kirimTeks(kelompok.nomorWa, TEKS_JUDUL_TANYA, `tanya-judul:${kunci}`);
    if (!judul.ok) throw new Error("judul");
    const isi = await klien.kirimTeks(kelompok.nomorWa, tanya, `tanya:${kunci}`);
    if (!isi.ok) throw new Error("isi");
  } catch (galat) {
    console.error("Teks tanya pelanggan gagal dikirim.", galat instanceof Error ? galat.message : "");
  }
}

async function balasTeks(kelompok: KelompokPesan, teks: string, tujuan: string) {
  const klien = buatKlienWa();
  const hasil = await klien.kirimTeks(kelompok.nomorWa, teks, `${tujuan}:${kelompok.pesan[0].id}`);
  if (!hasil.ok) throw new Error("Balasan WhatsApp gagal dikirim.");
}

// Lampiran yang sama dipakai pemilah lalu ekstraksi dalam satu sapuan: diunduh sekali per pesan.
// Yang disimpan adalah janjinya, jadi permintaan bersamaan untuk pesan yang sama tetap satu unduhan.
const lampiranTerunduh = new WeakMap<PesanDiklaim, Promise<BerkasAI>>();

async function unduhSatu(pesan: PesanDiklaim): Promise<BerkasAI> {
  const hasil = await buatKlienWa().unduhMedia({ wamid: pesan.waMessageId ?? "", mediaUrl: rujukanMedia(pesan) });
  if (!hasil.ok) throw new Error("Lampiran tidak dapat diunduh.");
  const jenis = pesan.tipe === "suara" ? "audio/" : "image/";
  const mimeType = hasil.mimeType?.toLowerCase().startsWith(jenis)
    ? hasil.mimeType
    : pesan.tipe === "suara" ? "audio/ogg" : "image/jpeg";
  return { data: hasil.data, mimeType };
}

export function unduhLampiran(media: PesanDiklaim[]): Promise<BerkasAI[]> {
  return Promise.all(media.map((pesan) => {
    let janji = lampiranTerunduh.get(pesan);
    if (!janji) {
      janji = unduhSatu(pesan);
      lampiranTerunduh.set(pesan, janji);
      // Unduhan yang gagal tidak disimpan: percobaan berikutnya mengunduh lagi.
      janji.catch(() => lampiranTerunduh.delete(pesan));
    }
    return janji;
  }));
}

async function simpanPesanDraf(
  kueri: Kueri, pesan: PesanDiklaim[], draftId: string, transkrip: string | null,
  mediaId: string | undefined, transaction: Transaction, dariWeb = false,
) {
  await kueri.pesanMasuk.update(dariWeb ? { draftId, status: "selesai" } : { draftId }, {
    where: { id: { [Op.in]: pesan.map((satu) => satu.id) } }, transaction,
  });
  // AI memberi satu transkrip untuk kelompok. Simpan sekali agar bukti tidak terulang.
  if (mediaId && transkrip) await kueri.pesanMasuk.update({ transkrip }, { where: { id: mediaId }, transaction });
}

/**
 * Pesan suara satu kata ("setujui", "tolak") atas kartu aktif. Pemanggil memutus draf seperti teks,
 * kecuali `ditunda`: suara datang setelah pesan baru, jadi pemilik diminta memeriksa kartu terbaru.
 */
export type AksiSuara = { status: "aksi"; aksi: KataAksi; draftId: string; ditunda: boolean };

export async function buatDrafDariWhatsApp(
  kelompok: KelompokPesan, sekarang = new Date(), draftAktifId?: string,
): Promise<AksiSuara | undefined> {
  const { accountId, pesan } = kelompok;
  const pertama = pesan[0];
  if (!pertama || pertama.tipe === "tombol") return;
  const hasil = await buatDraf(kueriAkun(accountId), pesan, sekarang, { kelompok, draftAktifId });
  return hasil?.status === "aksi" ? hasil : undefined;
}

type HasilBuatDraf =
  | { status: "aksi"; aksi: KataAksi; draftId: string; ditunda: boolean }
  | { status: "gagal_baca" | "tanya_pesanan" | "bukan_pesanan" | "banyak_pesanan" }
  | { status: "tanpa_sasaran"; pesan: string }
  | { status: "ok"; draftId: string }
  | undefined;

/** Kartu pesanan baru atau perubahan yang masih menunggu, dari nomor yang sama, atas nama tersebut. */
async function drafMenungguBernama(kueri: Kueri, nomorWa: string, nama: string, kecuali?: string) {
  const baris = await kueri.draf.findAll({
    where: { status: "menunggu", nomorWa, jenis: { [Op.in]: ["pesanan_baru", "ubah"] } }, attributes: ["id", "data"],
  });
  return baris.map((satu) => satu.get({ plain: true }))
    .filter(({ id, data }) => id !== kecuali && data.pelanggan.nama && namaCocok(nama, [data.pelanggan.nama]))
    .map(({ id }) => id);
}

const suaraTunggal = (pesan: PesanDiklaim[]) => pesan.length === 1 && pesan[0].tipe === "suara";

/** Kata aksi dari transkrip suara tunggal yang bukan terusan. */
function aksiDariSuara(pesan: PesanDiklaim[], transkrip: string | null | undefined, draftId: string) {
  if (!suaraTunggal(pesan) || pesanDiteruskan(pesan[0])) return null;
  const aksi = kenaliKataAksi(transkrip);
  return aksi ? { status: "aksi", aksi, draftId, ditunda: suaraDitunda(pesan[0]) } as const : null;
}

/** Berkas web (suara/foto) diteruskan langsung ke AI; tidak diunduh atau disimpan. */
export function buatDrafDariWeb(kueri: Kueri, pesan: PesanDiklaim, berkas?: BerkasAI) {
  return buatDraf(kueri, [pesan], pesan.diterimaPada, undefined, berkas);
}

type DrafAktifKonteks = Pick<Attributes<Draft>, "id" | "status" | "jenis" | "data" | "pertanyaan" | "orderId" | "pemeriksaan" | "createdAt">;

/** Semua yang dibaca sebelum AI dipanggil: menu, pesanan aktif, draf aktif, dan lampiran. */
async function bacaKonteks(
  kueri: Kueri, pesan: PesanDiklaim[], sekarang: Date, kelompok?: KelompokPesan, draftAktifId?: string, berkasWeb?: BerkasAI,
) {
  const menu = menuUntukDraf(await ambilMenuDraf(kueri));
  const pesananAktif = await ambilSasaranDraf(kueri, sekarang);
  const teks = teksPesanDraf(pesan);
  const barisAktif = draftAktifId ? await kueri.draf.findOne({
    where: { id: draftAktifId, nomorWa: kelompok?.nomorWa },
    attributes: ["id", "status", "jenis", "data", "pertanyaan", "orderId", "pemeriksaan", "createdAt"],
  }) : null;
  const aktif: DrafAktifKonteks | undefined = barisAktif?.get({ plain: true });
  // Draf yang sudah diputus tidak dikirim ke AI sebagai draf aktif.
  const drafAktif = aktif && !jenisDrafUsaha(aktif.jenis) && aktif.jenis !== "selesai" && aktif.status !== "disetujui" && aktif.status !== "ditolak"
    ? { data: aktif.data, pertanyaan: aktif.pertanyaan } : undefined;
  const media = kelompok || berkasWeb ? pesan.filter(({ tipe }) => tipe === "suara" || tipe === "foto") : [];
  const berkas = berkasWeb ? [berkasWeb] : await unduhLampiran(media);
  // Balasan tanggal yang jelas boleh memperbarui kartu walaupun AI sedang tidak tersedia.
  const jawabanTanggal = kelompok && !berkas.length ? jawabanTanggalDraf(aktif, teks, sekarang) : undefined;
  return { menu, pesananAktif, teks, aktif, drafAktif, media, berkas, jawabanTanggal };
}

function ekstrakPesan(
  { teks, berkas, menu, pesananAktif, drafAktif }: Awaited<ReturnType<typeof bacaKonteks>>, sekarang: Date,
) {
  return ekstrak({ teks, ...(berkas.length ? { berkas } : {}) }, {
    menu, pesananAktif, sekarang, ...(drafAktif ? { drafAktif } : {}),
  });
}

// Bacaan AI yang dimulai lebih dulu untuk satu sub-kelompok, dikunci pesan pertamanya. Null: AI tidak
// diperlukan saat disiapkan (mis. balasan tanggal); buatDraf lalu memutuskan sendiri.
const bacaanDisiapkan = new WeakMap<PesanDiklaim, { sekarang: Date; hasil: Promise<HasilEkstrak | null> }>();

/**
 * Memulai bacaan AI satu sub-kelompok tanpa menyimpan atau membalas apa pun, supaya beberapa sub-kelompok
 * dapat dibaca bersamaan. Hasilnya dipakai buatDrafDariWhatsApp untuk kelompok yang sama, yang tetap
 * menyimpan dan mengirim kartu secara berurutan. Tidak pernah melempar: galat muncul saat hasil dipakai.
 */
export async function siapkanBacaan(kelompok: KelompokPesan, draftAktifId?: string, sekarang = new Date()) {
  const { pesan } = kelompok;
  const pertama = pesan[0];
  // Jalur tanpa AI (tombol, percobaan ulang tertaut, suara satu kata yang transkripnya mungkin tersimpan).
  if (!pertama || pertama.tipe === "tombol" || pertama.draftId || (draftAktifId && suaraTunggal(pesan))) return;
  const janji = (async () => {
    const konteks = await bacaKonteks(kueriAkun(kelompok.accountId), pesan, sekarang, kelompok, draftAktifId);
    return konteks.jawabanTanggal !== undefined ? null : ekstrakPesan(konteks, sekarang);
  })();
  bacaanDisiapkan.set(pertama, { sekarang, hasil: janji });
  await janji.catch(() => undefined);
}

async function buatDraf(
  kueri: Kueri, pesan: PesanDiklaim[], sekarang: Date,
  whatsapp?: { kelompok: KelompokPesan; draftAktifId?: string; dialihkan?: boolean }, berkasWeb?: BerkasAI,
): Promise<HasilBuatDraf> {
  const pertama = pesan[0];
  const kelompok = whatsapp?.kelompok;
  const draftAktifId = whatsapp?.draftAktifId;
  const tertaut = pertama.draftId;
  // Percobaan ulang suara satu kata memakai transkrip tersimpan: AI tidak dipanggil dan tidak dicatat lagi.
  const transkripTersimpan = kelompok && suaraTunggal(pesan) && (tertaut || draftAktifId)
    ? (await kueri.pesanMasuk.findOne({ where: { id: pertama.id }, attributes: ["transkrip"] }))?.getDataValue("transkrip")
    : null;
  const aksiTersimpan = aksiDariSuara(pesan, transkripTersimpan, tertaut ?? draftAktifId ?? "");
  if (kelompok && aksiTersimpan) return aksiTersimpan;
  if (kelompok && tertaut) {
    const baris = await kueri.draf.findOne({ where: { id: tertaut, status: "menunggu" } });
    if (!baris) {
      // Draf sudah diputus (mis. di web) sebelum percobaan ulang: jelaskan, jangan diam.
      await balasTeks(kelompok, await teksKartuLama(kelompok.accountId, await ambilDrafLama(kelompok.accountId, tertaut)), "kartu-lama");
      return;
    }
    const draf = baris.get({ plain: true });
    if (draf.kartuWaId) return;
    if (jenisDrafUsaha(draf.jenis)) {
      await kirimKartu(kelompok, kueri, draf, [], []);
      return;
    }
    const menu = await ambilMenuDraf(kueri);
    const pesananAktif = await ambilSasaranKartu(kueri, draf.jenis, sekarang);
    await kirimKartu(kelompok, kueri, draf, menu, pesananAktif);
    // Teks tanya hanya untuk kelompok yang membuat draf, bukan jawaban yang digabung.
    // Kuncinya sama dengan jalur draf baru, jadi tidak terkirim dua kali.
    const [awal] = await ambilPesanDraf(kueri, draf.id);
    if (awal?.id === pertama.id) await kirimTeksTanya(kelompok, draf, menu);
    return;
  }

  const konteks = await bacaKonteks(kueri, pesan, sekarang, kelompok, draftAktifId, berkasWeb);
  const { menu, pesananAktif, teks, aktif, media, jawabanTanggal } = konteks;
  // Bacaan AI yang disiapkan lebih dulu (paralel) dipakai sekali; konteks di atas selalu dibaca ulang.
  // Bacaan dari tanggal yang berbeda (rentetan melewati tengah malam) dibuang: "besok" sudah bergeser.
  const disiapkan = whatsapp?.dialihkan ? undefined : bacaanDisiapkan.get(pertama);
  bacaanDisiapkan.delete(pertama);
  const bacaan = disiapkan && tanggalJakarta(disiapkan.sekarang) === tanggalJakarta(sekarang) ? await disiapkan.hasil : null;
  const hasilAsli = jawabanTanggal !== undefined ? null : bacaan ?? await ekstrakPesan(konteks, sekarang);
  const hasil = hasilAsli?.berhasil ? { ...hasilAsli, data: pulihkanIntentPesanan(hasilAsli.data, teks) } : hasilAsli;

  if (hasil && !hasil.berhasil) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "gagal_baca" } as const;
    throw new Error("Pesan belum berhasil dibaca.");
  }
  // Suara yang seluruhnya satu kata aksi atas kartu aktif diperlakukan seperti teks "setujui"/"tolak".
  // Transkrip disimpan sebelum putusan, jadi panggilan AI tercatat sekali per pesan.
  const aksiSuara = kelompok && aktif && hasil ? aksiDariSuara(pesan, hasil.data.transkrip, aktif.id) : null;
  if (aktif && hasil && aksiSuara) {
    await getDb().sequelize.transaction(async (transaction) => {
      await kueri.panggilanAi.create(catatanAi(hasil, aktif.id), { transaction });
      await kueri.pesanMasuk.update({ transkrip: hasil.data.transkrip }, { where: { id: pertama.id }, transaction });
    });
    return aksiSuara;
  }
  // Satu pesan berisi beberapa pesanan: bot tidak menebak pembagiannya, tidak membuat kartu, dan tidak
  // menerapkan sebagian isinya ke kartu yang menunggu. Berlaku juga untuk Tambah di web.
  if (hasil?.data.banyak_pesanan && hasil.data.intent !== "bukan_pesanan" && hasil.data.intent !== "tanya_pesanan"
    && hasil.data.intent !== "selesai" && !jenisDrafUsaha(hasil.data.intent)) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "banyak_pesanan" } as const;
    await balasTeks(kelompok, TEKS_BANYAK_PESANAN, "banyak-pesanan");
    return;
  }
  // Koreksi yang menyebut nama pelanggan dari kartu lain yang masih menunggu ("pak hendro jadinya 80 box")
  // ditujukan ke kartu itu, bukan dicari di pesanan tersimpan. Dibaca ulang dengan kartu itu sebagai draf aktif.
  if (kelompok && hasil && !whatsapp?.dialihkan && hasil.data.intent === "ubah" && hasil.data.pelanggan.nama
    && namaDalamBukti(hasil.data.pelanggan.nama, hasil.data.pelanggan.bukti ?? "", [teks, hasil.data.transkrip].filter(Boolean).join("\n"))
    && !cariSasaran({ ekstraksi: hasil.data, teks, pesananAktif, sekarang }).length) {
    const lain = await drafMenungguBernama(kueri, kelompok.nomorWa, hasil.data.pelanggan.nama, aktif?.id);
    if (lain.length === 1) {
      await kueri.panggilanAi.create(catatanAi(hasil, lain[0]));
      return buatDraf(kueri, pesan, sekarang, { kelompok, draftAktifId: lain[0], dialihkan: true });
    }
    if (lain.length > 1) {
      await kueri.panggilanAi.create(catatanAi(hasil, null));
      await balasTeks(kelompok, teksKartuSenama(lain.length, hasil.data.pelanggan.nama), "kartu-senama");
      return;
    }
  }
  if (hasil?.data.intent === "tanya_pesanan") {
    // Tanpa draf. AI hanya mengisi formulir; pencarian dan kalimat jawaban dari program.
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "tanya_pesanan" } as const;
    await jawabTanya(kelompok, hasil.data.tanya, sekarang);
    return;
  }

  const ruteJawaban = jawabanTanggal !== undefined || (aktif && hasil
    && !jenisDrafUsaha(aktif.jenis) && !jenisDrafUsaha(hasil.data.intent)
    // Kartu selesai tidak punya isian untuk dikoreksi; pesan berikutnya diproses sendiri.
    && aktif.jenis !== "selesai" && hasil.data.intent !== "selesai"
    && jawabanUntukDraf(aktif.data, hasil.data, teks, {
      // Draf info bayar boleh menunjuk pesanan selesai; daftar sasarannya sama dengan kartu.
      pesananAktif: aktif.jenis === "info_bayar" ? await ambilSasaranKartu(kueri, "info_bayar", sekarang) : pesananAktif,
      orderId: aktif.orderId, sekarang,
    }));
  if (kelompok && aktif && ruteJawaban) {
    const kartu = await getDb().sequelize.transaction(async (transaction) => {
      await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
      const where = { id: aktif.id, nomorWa: kelompok.nomorWa };
      const baris = await kueri.draf.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
      const lama = baris?.get({ plain: true }) ?? null;
      if (!lama || lama.status !== "menunggu") return { jenis: "diputus", lama } as const;
      const tanggalTerbaca = jawabanTanggal !== undefined ? jawabanTanggalDraf(lama, teks, sekarang) : undefined;
      const jawaban = tanggalTerbaca ?? hasil?.data;
      // Saat draf berubah selama pesan diproses, tampilkan kartu terbaru tanpa memakai pilihan lama.
      const sasaranLama = lama.jenis === "info_bayar" ? await ambilSasaranKartu(kueri, lama.jenis, sekarang, transaction) : pesananAktif;
      if (!jawaban) return { jenis: "kartu", kartu: lama, katalog: await ambilMenuDraf(kueri, transaction), sasaran: sasaranLama } as const;
      if (!tanggalTerbaca && !jawabanUntukDraf(lama.data, jawaban, teks, { pesananAktif: sasaranLama, orderId: lama.orderId, sekarang })) {
        return { jenis: "terpisah" } as const;
      }
      if (hasil) await kueri.panggilanAi.create(catatanAi(hasil, aktif.id), { transaction });
      if (menuKoreksiAmbigu(lama.data, jawaban)) return { jenis: "menu" } as const;
      const pesanLama = await ambilPesanDraf(kueri, lama.id, transaction);
      const drafMenunggu = await ambilDrafMenunggu(kueri, transaction);
      const pelanggan = lama.jenis === "pesanan_baru" ? await ambilPelangganDraf(kueri, transaction) : [];
      const teksKoreksi = [teks, jawaban.transkrip].filter(Boolean).join("\n");
      const teksLama = teksPesanDraf(pesanLama) || lama.data.transkrip || "";
      const teksGabungan = [teksLama, teksKoreksi].filter(Boolean).join("\n");
      const sasaranTerpilih = sasaranLama.find(({ id }) => id === lama.orderId);
      const katalog = await ambilMenuDraf(kueri, transaction);
      const mengubahTanggal = jawaban.kirim.tanggal !== null || jawaban.kirim.frasa_tanggal !== null;
      const hasilPeriksa = periksa({
        ekstraksi: gabungJawaban(lama.data, jawaban, menuUntukDraf(katalog, lama.data, sasaranTerpilih?.item)),
        teks: teksGabungan, teksAngka: teksKoreksi,
        angkaSebelumnya: { teks: teksLama, peringatan: pesanAngkaBelumDipakai(lama.pemeriksaan ?? []) },
        teksKoreksi: jawaban.bayar.nominal === null ? undefined : teksKoreksi,
        teksTanggal: !tanggalTerbaca && mengubahTanggal ? teksKoreksi : undefined,
        tanggalSebelumnya: { masalah: tanggalTerbaca ? undefined : masalahTanggalKirim(lama.pemeriksaan ?? []) },
        menu: katalog, itemDrafLama: lama.data, pesananAktif: sasaranLama, drafMenunggu, drafId: lama.id, sekarang, janganAlihkan: true,
        sumberMedia: sumberMediaDraf([...pesanLama, ...pesan]),
        sasaranTerpilih, pelanggan, kapasitas: await kapasitasUntuk(lama.jenis, kueri, sekarang, transaction),
        // Nama yang diisi dari pesanan yang dituju (kartu dari balasan kartu tersimpan) tidak punya bukti di pesan.
        namaManual: !lama.data.pelanggan.bukti && !jawaban.pelanggan.nama && Boolean(lama.data.pelanggan.nama)
          && !lama.pemeriksaan?.some((satu) => satu.kolom === "pelanggan.nama" && !satu.lulus),
      });
      const { pemeriksaan, pertanyaan, orderId } = hasilPeriksa;
      const data = { ...hasilPeriksa.data, ...(lama.data.menuDiperbarui && { menuDiperbarui: lama.data.menuDiperbarui }) };
      // Kartu yang sudah terkirim dan isinya sama tidak dikirim ulang; pemilik diberi penjelasan.
      // Peringatan "dari foto/suara" diabaikan: suara "oke" tidak mengubah isi kartu.
      const tanpaMedia = (daftar: typeof pemeriksaan) => daftar.filter(({ kolom }) => kolom !== "media");
      if (lama.kartuWaId && orderId === lama.orderId
        && isiKartu({ ...lama, data, pemeriksaan: tanpaMedia(pemeriksaan), orderId }, katalog, sasaranLama)
          === isiKartu({ ...lama, pemeriksaan: tanpaMedia(lama.pemeriksaan ?? []) }, katalog, sasaranLama)) {
        return { jenis: "tetap" } as const;
      }
      const updatedAt = new Date(Math.max(Date.now(), (lama.updatedAt?.getTime() ?? 0) + 1));
      await kueri.draf.update({ data, pemeriksaan, pertanyaan, orderId, kartuWaId: null, updatedAt }, { where, transaction, silent: true });
      await simpanPesanDraf(kueri, pesan, lama.id, jawaban.transkrip, media[0]?.id, transaction);
      return {
        jenis: "kartu", katalog, sasaran: sasaranLama, kartu: { id: lama.id, jenis: lama.jenis, data, pemeriksaan, orderId, updatedAt },
      } as const;
    });
    if (kartu.jenis === "kartu") {
      await kirimKartu(kelompok, kueri, kartu.kartu, kartu.katalog, kartu.sasaran);
      return;
    }
    if (kartu.jenis === "tetap") {
      await balasTeks(kelompok, TEKS_KARTU_TANPA_PERUBAHAN, "kartu-tetap");
      return;
    }
    if (kartu.jenis === "diputus") {
      await balasTeks(kelompok, await teksKartuLama(kelompok.accountId, kartu.lama), "koreksi-kartu-lama");
      return;
    }
    if (kartu.jenis === "menu") {
      await balasTeks(kelompok, susunBlok(
        judulPesan("PERLU JAWABAN", "Menu"), "Koreksi untuk menu yang mana?", miring("Kirim nama menu dan perubahan jumlahnya."),
      ), "menu-koreksi");
      return;
    }
  }

  if (!hasil) return;
  if (hasil.data.intent === "bukan_pesanan") {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (kelompok) await balasTeks(kelompok, TEKS_BUKAN_PESANAN, "bukan-pesanan");
    return { status: "bukan_pesanan" } as const;
  }

  if (hasil.data.intent === "selesai") {
    // Dari web, Tandai selesai ada di detail pesanan; halaman Tambah hanya mencatat pesanan.
    if (!kelompok) {
      await kueri.panggilanAi.create(catatanAi(hasil, null));
      return { status: "bukan_pesanan" } as const;
    }
    const cek = await siapkanDrafSelesai(kueri, hasil.data, teks, sekarang);
    if ("pesan" in cek) {
      await kueri.panggilanAi.create(catatanAi(hasil, null));
      await balasTeks(kelompok, cek.pesan, "hasil-periksa");
      return;
    }
    const kartu = await simpanKartu(kueri, pesan, hasil, { ...cek, jenis: "selesai" }, media[0]?.id, sekarang, kelompok);
    await kirimKartu(kelompok, kueri, kartu, menu, [cek.sasaran]);
    return { status: "ok", draftId: kartu.id } as const;
  }

  if (jenisDrafUsaha(hasil.data.intent)) {
    if (!kelompok) {
      await kueri.panggilanAi.create(catatanAi(hasil, null));
      return { status: "bukan_pesanan" } as const;
    }
    const cek = await siapkanDrafDataUsaha(kueri, hasil.data, teks, sumberMediaDraf(pesan));
    if ("pesan" in cek) {
      await kueri.panggilanAi.create(catatanAi(hasil, null));
      await balasTeks(kelompok, tidakDiproses("Perubahan data", cek.pesan), "hasil-periksa");
      return;
    }
    const kartu = await simpanKartu(kueri, pesan, hasil, { ...cek, jenis: hasil.data.intent }, media[0]?.id, sekarang, kelompok);
    await kirimKartu(kelompok, kueri, kartu, [], []);
    return { status: "ok", draftId: kartu.id } as const;
  }

  const dibuat = await getDb().sequelize.transaction(async (transaction) => {
    // Harga bisa berganti selama ekstraksi. Periksa katalog terbaru sebelum menyimpan draf.
    await kueri.akun.findOne({ attributes: ["id"], transaction, lock: transaction.LOCK.NO_KEY_UPDATE });
    const [katalog, drafMenunggu, pelanggan, kapasitas, sasaranBayar] = await Promise.all([
      ambilMenuDraf(kueri, transaction), ambilDrafMenunggu(kueri, transaction),
      hasil.data.intent === "pesanan_baru" ? ambilPelangganDraf(kueri, transaction) : [],
      kapasitasUntuk(hasil.data.intent, kueri, sekarang, transaction),
      // Info bayar juga boleh menunjuk pesanan selesai; ubah dan batal tidak.
      hasil.data.intent === "info_bayar" ? ambilSasaranKartu(kueri, "info_bayar", sekarang, transaction) : null,
    ]);
    // Perubahan tanpa nama yang membalas (geser) kartu yang sudah disetujui ditujukan ke pesanan kartu itu.
    const drafDibalas = kelompok && pertama.drafKonteks?.status === "disetujui" && !hasil.data.pelanggan.nama
      && (hasil.data.intent === "ubah" || hasil.data.intent === "batal" || hasil.data.intent === "info_bayar")
      ? await kueri.draf.findOne({ where: { id: pertama.drafKonteks.id, nomorWa: kelompok.nomorWa }, attributes: ["orderId"], transaction })
      : null;
    const idDibalas = drafDibalas?.getDataValue("orderId");
    const sasaranTerpilih = idDibalas ? (sasaranBayar ?? pesananAktif).find(({ id }) => id === idDibalas) : undefined;
    const cek = periksa({
      ekstraksi: hasil.data, teks, menu: katalog, pesananAktif: sasaranBayar ?? pesananAktif, drafMenunggu, sekarang,
      sumberMedia: sumberMediaDraf(pesan), pelanggan, kapasitas, ...(sasaranTerpilih ? { sasaranTerpilih } : {}),
    });
    const { pemeriksaan, pertanyaan, orderId } = cek;
    // Kartu dari balasan pada kartu tersimpan tidak menyebut nama: pakai nama pesanan yang dituju,
    // supaya Perlu dicek dan Hari ini tidak menampilkan "tanpa nama".
    const data = sasaranTerpilih && orderId === sasaranTerpilih.id && !cek.data.pelanggan.nama
      && sasaranTerpilih.namaTampil !== "Tanpa nama"
      ? { ...cek.data, pelanggan: { ...cek.data.pelanggan, nama: sasaranTerpilih.namaTampil } } : cek.data;
    const jenis = data.intent;
    if (jenis === "bukan_pesanan" || jenis === "tanya_pesanan") return;
    let penjelasan = cek.tanpaPerubahan ? penjelasanTanpaPerubahan : penjelasanSasaran(cek);
    if (penjelasan && "kode" in penjelasan && penjelasan.kode === "tidak_ada" && (jenis === "ubah" || jenis === "batal")) {
      // Pesanan yang cocok bisa sudah selesai: dijawab apa adanya, bukan "tidak ada".
      const selesai = await cariPesananSelesai(kueri, cek.data, teks, sekarang, transaction);
      if (selesai) penjelasan = penjelasanSudahSelesai(selesai);
    }
    // Kabar bayar untuk pesanan yang sudah lunas: dijawab apa adanya, tanpa kartu yang tidak bisa disetujui.
    const dibayarPenuh = jenis === "info_bayar" && orderId
      ? (sasaranBayar ?? pesananAktif).find((p) => p.id === orderId
        && (p.statusBayar === "lunas" || (p.dibayar != null && p.dibayar >= p.total)))
      : undefined;
    if (!penjelasan && dibayarPenuh) penjelasan = penjelasanSudahLunas(dibayarPenuh);
    // Di web, pesanan lunas atau tanpa perubahan juga dijawab tanpa draf yang tidak bisa disetujui.
    const tanpaDraf = Boolean(dibayarPenuh) || cek.tanpaPerubahan;
    if (penjelasan && (kelompok || tanpaDraf || (!orderId && !cek.pilihanSasaran.length && jenis !== "pesanan_baru"))) {
      await kueri.panggilanAi.create(catatanAi(hasil, null), { transaction });
      return { status: "tanpa_sasaran", pesan: kelompok ? penjelasan.wa : penjelasan.web } as const;
    }
    const kartu = await simpanKartu(
      kueri, pesan, hasil, { jenis, data, pemeriksaan, pertanyaan, orderId }, media[0]?.id, sekarang, kelompok, transaction,
    );
    return { status: "ok", kartu, katalog, sasaran: sasaranBayar ?? pesananAktif } as const;
  });
  if (!dibuat) return;
  if (dibuat.status === "tanpa_sasaran") {
    if (!kelompok) return dibuat;
    await balasTeks(kelompok, dibuat.pesan, "hasil-periksa");
    return;
  }
  const { kartu, katalog, sasaran } = dibuat;
  if (kelompok) {
    await kirimKartu(kelompok, kueri, kartu, katalog, sasaran);
    await kirimTeksTanya(kelompok, kartu, menuUntukDraf(katalog, kartu.data));
  }
  return { status: "ok", draftId: kartu.id } as const;
}

function simpanKartu(
  kueri: Kueri, pesan: PesanDiklaim[], hasil: HasilEkstrak,
  { jenis, data, pemeriksaan, pertanyaan, orderId }: Omit<IsiKartu, "id" | "updatedAt"> & { pertanyaan: string[] },
  mediaId: string | undefined, sekarang: Date, kelompok: KelompokPesan | undefined, transaction?: Transaction,
) {
  const simpan = async (transaction: Transaction) => {
    const draf = await kueri.draf.create({
      jenis, status: "menunggu", data, pemeriksaan, pertanyaan, orderId,
      kartuWaId: null, disetujuiPada: null, ditolakPada: null, alasanTolak: null,
      // Mulai versi draf saat sasaran dibaca agar perubahan selama ekstraksi juga terdeteksi.
      ...(jenis === "ubah" || jenis === "info_bayar" || jenis === "batal" || jenis === "selesai" ? { createdAt: sekarang } : {}),
      // Kartu dikirim ke nomor pengirim; jawaban teks hanya diterima dari nomor ini.
      nomorWa: kelompok?.nomorWa ?? null,
    }, { transaction });
    const draftId = draf.getDataValue("id");
    await simpanPesanDraf(kueri, pesan, draftId, data.transkrip, mediaId, transaction, !kelompok);
    await kueri.panggilanAi.create(catatanAi(hasil, draftId), { transaction });
    return { id: draftId, jenis, data, pemeriksaan, orderId, updatedAt: draf.getDataValue("updatedAt") };
  };
  return transaction ? simpan(transaction) : getDb().sequelize.transaction(simpan);
}

/** Mengirim ulang kartu terbaru draf yang masih menunggu ke nomor pengirim. False bila draf sudah diputus. */
export async function kirimUlangKartu(kelompok: KelompokPesan, draftId: string, sekarang = new Date()) {
  const kueri = kueriAkun(kelompok.accountId);
  const baris = await kueri.draf.findOne({ where: { id: draftId, status: "menunggu" } });
  if (!baris) return false;
  const draf = baris.get({ plain: true });
  if (jenisDrafUsaha(draf.jenis)) {
    await kirimKartu(kelompok, kueri, draf, [], []);
    return true;
  }
  const menu = await ambilMenuDraf(kueri);
  const pesananAktif = await ambilSasaranKartu(kueri, draf.jenis, sekarang);
  await kirimKartu(kelompok, kueri, draf, menu, pesananAktif);
  return true;
}
