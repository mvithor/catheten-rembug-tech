import { Op } from "sequelize";
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import { ekstrak, type BerkasAI, type HasilEkstrak } from "@/lib/ai";
import { getDb, kueriAkun } from "@/lib/db";
import {
  ambilDrafMenunggu, ambilMenuDraf, ambilPesanDraf, ambilSasaranDraf, teksPesanDraf,
} from "@/lib/layanan/konteks-draf";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import { cariPesananTanya } from "@/lib/layanan/tanya-pesanan";
import { teksTanyaPelanggan } from "@/lib/layanan/teks-tanya";
import { MAKS_PERCOBAAN_PESAN, type KelompokPesan, type PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { gabungJawaban, periksa, type MenuAktif, type PesananAktif } from "@/lib/periksa";
import {
  buatKlienWa, TEKS_BUKAN_PESANAN, TEKS_GAGAL_BACA, TEKS_JUDUL_TANYA, teksJawabanTanya, teksKartu,
} from "@/lib/wa";

type Kueri = ReturnType<typeof kueriAkun>;
type IsiKartu = Pick<Attributes<Draft>, "id" | "jenis" | "data" | "pemeriksaan" | "orderId">;

function catatanAi(hasil: HasilEkstrak, draftId: string | null) {
  const { model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat } = hasil;
  return { model, latensiMs, tokenMasuk, tokenKeluar, berhasil, galat, draftId, tujuan: "ekstraksi" as const };
}

async function kirimKartu(
  kelompok: KelompokPesan, kueri: Kueri, draf: IsiKartu, menu: MenuAktif[], pesananAktif: PesananAktif[],
) {
  const sasaran = pesananAktif.find((p) => p.id === draf.orderId);
  const isi = teksKartu({ jenis: draf.jenis, data: draf.data, pemeriksaan: draf.pemeriksaan, sasaran, menu });
  // Kunci sama untuk percobaan ulang dari kelompok pesan yang sama.
  const klien = buatKlienWa();
  const kirim = await klien.kirimKartu(kelompok.nomorWa, isi, draf.id, `kartu:${kelompok.pesan[0].id}`);
  if (!kirim.ok) throw new Error("Kartu draf gagal dikirim.");
  if (kirim.wamid) {
    await kueri.draf.update({ kartuWaId: kirim.wamid }, { where: { id: draf.id, status: "menunggu" } });
  }
}

/** Teks tanya untuk pelanggan, dikirim ke nomor pengirim pesan. Gagal kirim tidak membatalkan kartu. */
async function kirimTeksTanya(
  kelompok: KelompokPesan, jenis: IsiKartu["jenis"], data: IsiKartu["data"], menu: MenuAktif[],
) {
  const tanya = teksTanyaPelanggan(jenis, data, menu);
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

async function unduhLampiran(media: PesanDiklaim[]): Promise<BerkasAI[]> {
  if (!media.length) return [];
  const klien = buatKlienWa();
  const berkas: BerkasAI[] = [];
  for (const pesan of media) {
    const hasil = await klien.unduhMedia({ wamid: pesan.waMessageId ?? "", mediaUrl: pesan.mediaUrl });
    if (!hasil.ok) throw new Error("Lampiran tidak dapat diunduh.");
    const jenis = pesan.tipe === "suara" ? "audio/" : "image/";
    const mimeType = hasil.mimeType?.toLowerCase().startsWith(jenis)
      ? hasil.mimeType
      : pesan.tipe === "suara" ? "audio/ogg" : "image/jpeg";
    berkas.push({ data: hasil.data, mimeType });
  }
  return berkas;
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

export async function buatDrafDariWhatsApp(kelompok: KelompokPesan, sekarang = new Date(), draftAktifId?: string) {
  const { accountId, pesan } = kelompok;
  const pertama = pesan[0];
  if (!pertama || pertama.tipe === "tombol") return;
  await buatDraf(kueriAkun(accountId), pesan, sekarang, { kelompok, draftAktifId });
}

/** Berkas web (suara/foto) diteruskan langsung ke AI; tidak diunduh atau disimpan. */
export function buatDrafDariWeb(kueri: Kueri, pesan: PesanDiklaim, berkas?: BerkasAI) {
  return buatDraf(kueri, [pesan], pesan.diterimaPada, undefined, berkas);
}

async function buatDraf(
  kueri: Kueri, pesan: PesanDiklaim[], sekarang: Date,
  whatsapp?: { kelompok: KelompokPesan; draftAktifId?: string }, berkasWeb?: BerkasAI,
) {
  const pertama = pesan[0];
  const kelompok = whatsapp?.kelompok;
  const draftAktifId = whatsapp?.draftAktifId;
  const tertaut = pertama.draftId;
  if (kelompok && tertaut) {
    const baris = await kueri.draf.findOne({ where: { id: tertaut, status: "menunggu" } });
    if (!baris) return;
    const draf = baris.get({ plain: true });
    if (draf.kartuWaId) return;
    const menu = await ambilMenuDraf(kueri);
    const pesananAktif = draf.jenis === "pesanan_baru" ? [] : await ambilSasaranDraf(kueri, sekarang);
    await kirimKartu(kelompok, kueri, draf, menu, pesananAktif);
    // Teks tanya hanya untuk kelompok yang membuat draf, bukan jawaban yang digabung.
    // Kuncinya sama dengan jalur draf baru, jadi tidak terkirim dua kali.
    const [awal] = await ambilPesanDraf(kueri, draf.id);
    if (awal?.id === pertama.id) await kirimTeksTanya(kelompok, draf.jenis, draf.data, menu);
    return;
  }

  const menu = await ambilMenuDraf(kueri);
  const pesananAktif = await ambilSasaranDraf(kueri, sekarang);
  const teks = teksPesanDraf(pesan);
  const barisAktif = draftAktifId ? await kueri.draf.findOne({
    where: { id: draftAktifId, status: "menunggu" },
    attributes: ["id", "jenis", "data", "pertanyaan"],
  }) : null;
  const aktif = barisAktif?.get({ plain: true });
  const drafAktif = aktif?.pertanyaan.length ? { data: aktif.data, pertanyaan: aktif.pertanyaan } : undefined;
  const media = kelompok || berkasWeb ? pesan.filter(({ tipe }) => tipe === "suara" || tipe === "foto") : [];
  let berkas: BerkasAI[];
  try {
    berkas = berkasWeb ? [berkasWeb] : await unduhLampiran(media);
  } catch {
    if (kelompok && pertama.percobaan >= MAKS_PERCOBAAN_PESAN) {
      await balasTeks(kelompok, TEKS_GAGAL_BACA, "gagal-baca");
    }
    throw new Error("Lampiran tidak dapat dibaca.");
  }
  const hasil = await ekstrak({ teks, ...(berkas.length ? { berkas } : {}) }, {
    menu, pesananAktif, sekarang, ...(drafAktif ? { drafAktif } : {}),
  });

  if (!hasil.berhasil) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "gagal_baca" } as const;
    if (pertama.percobaan >= MAKS_PERCOBAAN_PESAN) await balasTeks(kelompok, TEKS_GAGAL_BACA, "gagal-baca");
    throw new Error("Pesan belum berhasil dibaca.");
  }
  if (hasil.data.intent === "tanya_pesanan") {
    // Tanpa draf. AI hanya mengisi formulir; pencarian dan kalimat jawaban dari program.
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "tanya_pesanan" } as const;
    const { accountId } = kelompok;
    const cari = await cariPesananTanya(accountId, hasil.data.tanya, sekarang);
    const [satu] = cari.pesanan;
    const tujuan = cari.total === 1 && satu ? `/pesanan/${satu.id}` : "/pesanan";
    await balasTeks(kelompok, teksJawabanTanya({ ...cari, tautan: await buatTautanMasuk(accountId, { tujuan }) }), "tanya-pesanan");
    return;
  }

  const jenis = hasil.data.intent;
  if (kelompok && aktif && drafAktif && hasil.data.menjawab_draf && jenis === aktif.jenis) {
    const jawaban = hasil.data;
    const kartu = await getDb().sequelize.transaction(async (transaction) => {
      const where = { id: aktif.id, status: "menunggu" as const };
      const baris = await kueri.draf.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
      await kueri.panggilanAi.create(catatanAi(hasil, baris ? aktif.id : null), { transaction });
      if (!baris) return null;
      const lama = baris.get({ plain: true });
      const pesanLama = await ambilPesanDraf(kueri, lama.id, transaction);
      const drafMenunggu = lama.jenis === "pesanan_baru" ? await ambilDrafMenunggu(kueri, transaction) : [];
      const hasilPeriksa = periksa({
        ekstraksi: gabungJawaban(lama.data, jawaban),
        teks: teksPesanDraf([...pesanLama, ...pesan]),
        menu, pesananAktif, drafMenunggu, drafId: lama.id, sekarang,
      });
      const { data, pemeriksaan, pertanyaan, orderId } = hasilPeriksa;
      await kueri.draf.update({ data, pemeriksaan, pertanyaan, orderId, kartuWaId: null }, { where, transaction });
      await simpanPesanDraf(kueri, pesan, lama.id, jawaban.transkrip, media[0]?.id, transaction);
      return { id: lama.id, jenis: lama.jenis, data, pemeriksaan, orderId };
    });
    if (kartu) await kirimKartu(kelompok, kueri, kartu, menu, pesananAktif);
    return;
  }

  if (jenis === "bukan_pesanan") {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (kelompok) await balasTeks(kelompok, TEKS_BUKAN_PESANAN, "bukan-pesanan");
    return { status: "bukan_pesanan" } as const;
  }

  const drafMenunggu = jenis === "pesanan_baru" ? await ambilDrafMenunggu(kueri) : [];
  const { data, pemeriksaan, pertanyaan, orderId } = periksa({
    ekstraksi: hasil.data, teks, menu, pesananAktif, drafMenunggu, sekarang,
  });
  const id = await getDb().sequelize.transaction(async (transaction) => {
    const draf = await kueri.draf.create({
      jenis, status: "menunggu", data, pemeriksaan, pertanyaan, orderId,
      kartuWaId: null, disetujuiPada: null, ditolakPada: null, alasanTolak: null,
      // Kartu dikirim ke nomor pengirim; jawaban teks hanya diterima dari nomor ini.
      nomorWa: kelompok?.nomorWa ?? null,
    }, { transaction });
    const draftId = draf.getDataValue("id");
    await simpanPesanDraf(kueri, pesan, draftId, data.transkrip, media[0]?.id, transaction, !kelompok);
    await kueri.panggilanAi.create(catatanAi(hasil, draftId), { transaction });
    return draftId;
  });

  if (kelompok) {
    await kirimKartu(kelompok, kueri, { id, jenis, data, pemeriksaan, orderId }, menu, pesananAktif);
    await kirimTeksTanya(kelompok, jenis, data, menu);
  }
  return { status: "ok", draftId: id } as const;
}

/** Mengirim ulang kartu terbaru draf yang masih menunggu ke nomor pengirim. False bila draf sudah diputus. */
export async function kirimUlangKartu(kelompok: KelompokPesan, draftId: string, sekarang = new Date()) {
  const kueri = kueriAkun(kelompok.accountId);
  const baris = await kueri.draf.findOne({ where: { id: draftId, status: "menunggu" } });
  if (!baris) return false;
  const draf = baris.get({ plain: true });
  const menu = await ambilMenuDraf(kueri);
  const pesananAktif = draf.jenis === "pesanan_baru" ? [] : await ambilSasaranDraf(kueri, sekarang);
  await kirimKartu(kelompok, kueri, draf, menu, pesananAktif);
  return true;
}
