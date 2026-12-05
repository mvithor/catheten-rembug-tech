import { Op } from "sequelize";
import type { Attributes } from "sequelize";
import type { Draft } from "@/db/models";
import { ekstrak, type HasilEkstrak } from "@/lib/ai";
import { getDb, kueriAkun } from "@/lib/db";
import { ambilMenuDraf, ambilSasaranDraf, teksPesanDraf } from "@/lib/layanan/konteks-draf";
import { MAKS_PERCOBAAN_PESAN, type KelompokPesan } from "@/lib/layanan/pesan-masuk";
import { periksa, type MenuAktif, type PesananAktif } from "@/lib/periksa";
import {
  buatKlienKirimdev, konfigurasiDariLingkungan, TEKS_BUKAN_PESANAN, TEKS_GAGAL_BACA, teksKartu,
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
  const klien = buatKlienKirimdev(konfigurasiDariLingkungan());
  const kirim = await klien.kirimKartu(kelompok.nomorWa, isi, draf.id, `kartu:${kelompok.pesan[0].id}`);
  if (!kirim.ok) throw new Error("Kartu draf gagal dikirim.");
  if (kirim.wamid) {
    await kueri.draf.update({ kartuWaId: kirim.wamid }, { where: { id: draf.id, status: "menunggu" } });
  }
}

async function balasTeks(kelompok: KelompokPesan, teks: string, tujuan: string) {
  const klien = buatKlienKirimdev(konfigurasiDariLingkungan());
  const hasil = await klien.kirimTeks(kelompok.nomorWa, teks, `${tujuan}:${kelompok.pesan[0].id}`);
  if (!hasil.ok) throw new Error("Balasan WhatsApp gagal dikirim.");
}

export async function buatDrafDariWhatsApp(kelompok: KelompokPesan, sekarang = new Date()) {
  const { accountId, pesan } = kelompok;
  const pertama = pesan[0];
  if (!pertama) return;
  const kueri = kueriAkun(accountId);

  const tertaut = pertama.draftId;
  if (tertaut) {
    const baris = await kueri.draf.findOne({ where: { id: tertaut, status: "menunggu" } });
    if (!baris) return;
    const draf = baris.get({ plain: true });
    if (draf.kartuWaId) return;
    if (draf.jenis === "pesanan_baru") return kirimKartu(kelompok, kueri, draf, [], []);
    const menu = await ambilMenuDraf(kueri);
    const pesananAktif = await ambilSasaranDraf(kueri, sekarang);
    return kirimKartu(kelompok, kueri, draf, menu, pesananAktif);
  }

  const menu = await ambilMenuDraf(kueri);
  const pesananAktif = await ambilSasaranDraf(kueri, sekarang);
  const teks = teksPesanDraf(pesan);
  const hasil = await ekstrak({ teks }, { menu, pesananAktif, sekarang });

  if (!hasil.berhasil) {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    if (pertama.percobaan >= MAKS_PERCOBAAN_PESAN) await balasTeks(kelompok, TEKS_GAGAL_BACA, "gagal-baca");
    throw new Error("Pesan belum berhasil dibaca.");
  }
  const jenis = hasil.data.intent;
  if (jenis === "bukan_pesanan") {
    await kueri.panggilanAi.create(catatanAi(hasil, null));
    return balasTeks(kelompok, TEKS_BUKAN_PESANAN, "bukan-pesanan");
  }

  const { data, pemeriksaan, pertanyaan, orderId } = periksa({ ekstraksi: hasil.data, teks, menu, pesananAktif, sekarang });
  const id = await getDb().sequelize.transaction(async (transaction) => {
    const draf = await kueri.draf.create({
      jenis, status: "menunggu", data, pemeriksaan, pertanyaan, orderId,
      kartuWaId: null, disetujuiPada: null, ditolakPada: null, alasanTolak: null,
    }, { transaction });
    const draftId = draf.getDataValue("id");
    await kueri.pesanMasuk.update({ draftId }, {
      where: { id: { [Op.in]: pesan.map((satu) => satu.id) } }, transaction,
    });
    await kueri.panggilanAi.create(catatanAi(hasil, draftId), { transaction });
    return draftId;
  });

  await kirimKartu(kelompok, kueri, { id, jenis, data, pemeriksaan, orderId }, menu, pesananAktif);
}
