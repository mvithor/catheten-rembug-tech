import { Op } from "sequelize";
import type { Attributes, Transaction } from "sequelize";
import type { Draft } from "@/db/models";
import type { EkstraksiV1 } from "@/lib/kontrak";
import { ekstrak, type BerkasAI, type HasilEkstrak } from "@/lib/ai";
import { getDb, kueriAkun } from "@/lib/db";
import {
  ambilDrafMenunggu, ambilMenuDraf, ambilPelangganDraf, ambilPesanDraf, ambilSasaranDraf, sumberMediaDraf, teksPesanDraf,
} from "@/lib/layanan/konteks-draf";
import { teksTanyaPelanggan } from "@/lib/layanan/teks-tanya";
import type { KelompokPesan, PesanDiklaim } from "@/lib/layanan/pesan-masuk";
import { gabungJawaban, periksa, type MenuAktif, type PesananAktif } from "@/lib/periksa";
import { pesanAngkaBelumDipakai } from "@/lib/periksa/batas";
import { jawabanUntukDraf, menuKoreksiAmbigu } from "@/lib/periksa/gabung";
import { jawabTanggalKirim, masalahTanggalKirim, tanyaTanggalKirim } from "@/lib/periksa/tanggal";
import { buatKlienWa, TEKS_BUKAN_PESANAN, TEKS_JUDUL_TANYA, teksKartu } from "@/lib/wa";
import { TEKS_TANPA_PERUBAHAN, teksSasaranDraf } from "@/lib/wa/teks";
import { jawabTanya } from "./jawab-tanya";
import { teksKartuLama } from "./balasan-draf";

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
    // Kartu yang sedang dikirim tidak boleh mengaktifkan ulang versi sebelum PATCH web.
    // Postgres menyimpan mikrodetik, Date hanya milidetik: cocokkan dalam rentang satu milidetik.
    const versi = draf.updatedAt ? { [Op.gte]: draf.updatedAt, [Op.lt]: new Date(draf.updatedAt.getTime() + 1) } : undefined;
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
    if (awal?.id === pertama.id) await kirimTeksTanya(kelompok, draf, menu);
    return;
  }

  const menu = await ambilMenuDraf(kueri);
  const pesananAktif = await ambilSasaranDraf(kueri, sekarang);
  const teks = teksPesanDraf(pesan);
  const barisAktif = draftAktifId ? await kueri.draf.findOne({
    where: { id: draftAktifId, nomorWa: kelompok?.nomorWa },
    attributes: ["id", "status", "jenis", "data", "pertanyaan", "orderId", "pemeriksaan", "createdAt"],
  }) : null;
  const aktif = barisAktif?.get({ plain: true });
  // Draf yang sudah diputus tidak dikirim ke AI sebagai draf aktif.
  const drafAktif = aktif && aktif.status !== "disetujui" && aktif.status !== "ditolak"
    ? { data: aktif.data, pertanyaan: aktif.pertanyaan } : undefined;
  const media = kelompok || berkasWeb ? pesan.filter(({ tipe }) => tipe === "suara" || tipe === "foto") : [];
  const berkas = berkasWeb ? [berkasWeb] : await unduhLampiran(media);
  // Balasan tanggal yang jelas boleh memperbarui kartu walaupun AI sedang tidak tersedia.
  const jawabanTanggal = kelompok && !berkas.length ? jawabanTanggalDraf(aktif, teks, sekarang) : undefined;
  const hasil = jawabanTanggal !== undefined ? null : await ekstrak({ teks, ...(berkas.length ? { berkas } : {}) }, {
    menu, pesananAktif, sekarang, ...(drafAktif ? { drafAktif } : {}),
  });

  if (hasil && !hasil.berhasil) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "gagal_baca" } as const;
    throw new Error("Pesan belum berhasil dibaca.");
  }
  if (hasil?.data.intent === "tanya_pesanan") {
    // Tanpa draf. AI hanya mengisi formulir; pencarian dan kalimat jawaban dari program.
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (!kelompok) return { status: "tanya_pesanan" } as const;
    await jawabTanya(kelompok, hasil.data.tanya, sekarang);
    return;
  }

  const ruteJawaban = jawabanTanggal !== undefined || (aktif && hasil
    && jawabanUntukDraf(aktif.data, hasil.data, teks, { pesananAktif, orderId: aktif.orderId, sekarang }));
  if (kelompok && aktif && ruteJawaban) {
    const kartu = await getDb().sequelize.transaction(async (transaction) => {
      const where = { id: aktif.id, nomorWa: kelompok.nomorWa };
      const baris = await kueri.draf.findOne({ where, transaction, lock: transaction.LOCK.UPDATE });
      const lama = baris?.get({ plain: true }) ?? null;
      if (!lama || lama.status !== "menunggu") return { jenis: "diputus", lama } as const;
      const tanggalTerbaca = jawabanTanggal !== undefined ? jawabanTanggalDraf(lama, teks, sekarang) : undefined;
      const jawaban = tanggalTerbaca ?? hasil?.data;
      // Saat draf berubah selama pesan diproses, tampilkan kartu terbaru tanpa memakai pilihan lama.
      if (!jawaban) return { jenis: "kartu", kartu: lama } as const;
      if (!tanggalTerbaca && !jawabanUntukDraf(lama.data, jawaban, teks, { pesananAktif, orderId: lama.orderId, sekarang })) {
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
      const mengubahTanggal = jawaban.kirim.tanggal !== null || jawaban.kirim.frasa_tanggal !== null;
      const hasilPeriksa = periksa({
        ekstraksi: gabungJawaban(lama.data, jawaban, menu),
        teks: teksGabungan, teksAngka: teksKoreksi,
        angkaSebelumnya: { teks: teksLama, peringatan: pesanAngkaBelumDipakai(lama.pemeriksaan ?? []) },
        teksKoreksi: jawaban.bayar.nominal === null ? undefined : teksKoreksi,
        teksTanggal: !tanggalTerbaca && mengubahTanggal ? teksKoreksi : undefined,
        tanggalSebelumnya: { masalah: tanggalTerbaca ? undefined : masalahTanggalKirim(lama.pemeriksaan ?? []) },
        menu, pesananAktif, drafMenunggu, drafId: lama.id, sekarang, janganAlihkan: true,
        sumberMedia: sumberMediaDraf([...pesanLama, ...pesan]),
        sasaranTerpilih: pesananAktif.find(({ id }) => id === lama.orderId), pelanggan,
      });
      const { data, pemeriksaan, pertanyaan, orderId } = hasilPeriksa;
      const updatedAt = new Date(Math.max(Date.now(), (lama.updatedAt?.getTime() ?? 0) + 1));
      await kueri.draf.update({ data, pemeriksaan, pertanyaan, orderId, kartuWaId: null, updatedAt }, { where, transaction, silent: true });
      await simpanPesanDraf(kueri, pesan, lama.id, jawaban.transkrip, media[0]?.id, transaction);
      return { jenis: "kartu", kartu: { id: lama.id, jenis: lama.jenis, data, pemeriksaan, orderId, updatedAt } } as const;
    });
    if (kartu.jenis === "kartu") {
      await kirimKartu(kelompok, kueri, kartu.kartu, menu, pesananAktif);
      return;
    }
    if (kartu.jenis === "diputus") {
      await balasTeks(kelompok, await teksKartuLama(kelompok.accountId, kartu.lama), "koreksi-kartu-lama");
      return;
    }
    if (kartu.jenis === "menu") {
      await balasTeks(kelompok, "Koreksi untuk menu yang mana? Kirim nama menu dan perubahan jumlahnya.", "menu-koreksi");
      return;
    }
  }

  if (!hasil) return;
  if (hasil.data.intent === "bukan_pesanan") {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (kelompok) await balasTeks(kelompok, TEKS_BUKAN_PESANAN, "bukan-pesanan");
    return { status: "bukan_pesanan" } as const;
  }

  const drafMenunggu = await ambilDrafMenunggu(kueri);
  const pelanggan = hasil.data.intent === "pesanan_baru" ? await ambilPelangganDraf(kueri) : [];
  const cek = periksa({
    ekstraksi: hasil.data, teks, menu, pesananAktif, drafMenunggu, sekarang, sumberMedia: sumberMediaDraf(pesan), pelanggan,
  });
  const { data, pemeriksaan, pertanyaan, orderId } = cek;
  const jenis = data.intent;
  if (jenis === "bukan_pesanan" || jenis === "tanya_pesanan") return;
  const penjelasan = cek.tanpaPerubahan ? TEKS_TANPA_PERUBAHAN : teksSasaranDraf(cek);
  if (kelompok && penjelasan) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    // Kunci pengiriman tetap sama jika balasan perlu dicoba ulang.
    await balasTeks(kelompok, penjelasan, "hasil-periksa");
    return;
  }
  // Web: sasaran yang tidak ada juga tidak menjadi draf. Beberapa calon tetap dipilih di Perlu dicek.
  if (!kelompok && penjelasan && !orderId && !cek.pilihanSasaran.length && jenis !== "pesanan_baru") {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    return { status: "tanpa_sasaran", pesan: penjelasan } as const;
  }
  const kartu = await getDb().sequelize.transaction(async (transaction) => {
    const draf = await kueri.draf.create({
      jenis, status: "menunggu", data, pemeriksaan, pertanyaan, orderId,
      kartuWaId: null, disetujuiPada: null, ditolakPada: null, alasanTolak: null,
      // Mulai versi draf saat sasaran dibaca agar perubahan selama ekstraksi juga terdeteksi.
      ...(jenis === "ubah" || jenis === "info_bayar" || jenis === "batal" ? { createdAt: sekarang } : {}),
      // Kartu dikirim ke nomor pengirim; jawaban teks hanya diterima dari nomor ini.
      nomorWa: kelompok?.nomorWa ?? null,
    }, { transaction });
    const draftId = draf.getDataValue("id");
    await simpanPesanDraf(kueri, pesan, draftId, data.transkrip, media[0]?.id, transaction, !kelompok);
    await kueri.panggilanAi.create(catatanAi(hasil, draftId), { transaction });
    return { id: draftId, jenis, data, pemeriksaan, orderId, updatedAt: draf.getDataValue("updatedAt") };
  });

  if (kelompok) {
    await kirimKartu(kelompok, kueri, kartu, menu, pesananAktif);
    await kirimTeksTanya(kelompok, kartu, menu);
  }
  return { status: "ok", draftId: kartu.id } as const;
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
