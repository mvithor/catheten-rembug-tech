import type { Attributes } from "sequelize";
import type { Draft } from "@/db/models";
import { jenisDrafUsaha, type JenisDrafUsaha } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { buatTautanMasuk } from "@/lib/layanan/masuk";
import { jamJakarta } from "@/lib/periksa/tanggal";
import { baris, judulPesan, susunBlok } from "@/lib/wa/format-wa";
import { TEKS_WA_KARTU_TIDAK_BERLAKU, teksDrafSudahDitolak, teksPesananSudahTersimpan, teksUbahSudahTersimpan, tidakDiproses } from "@/lib/wa/teks";
import { teksSelesaiSudahTersimpan } from "@/lib/wa/teks-selesai";

type DrafLama = Pick<Attributes<Draft>, "jenis" | "status" | "orderId" | "disetujuiPada" | "ditolakPada" | "updatedAt">;

export async function ambilDrafLama(accountId: string, draftId: string): Promise<DrafLama | null> {
  const baris = await kueriAkun(accountId).draf.findOne({
    where: { id: draftId }, attributes: ["jenis", "status", "orderId", "disetujuiPada", "ditolakPada", "updatedAt"],
  });
  return baris?.get({ plain: true }) ?? null;
}

export async function teksUsahaTersimpan(accountId: string, jenis: JenisDrafUsaha, sudah = false) {
  const pelanggan = jenis === "ubah_pelanggan";
  const tautan = await buatTautanMasuk(accountId, { tujuan: pelanggan ? "/pelanggan" : "/menu" });
  const data = pelanggan ? "Data pelanggan" : "Menu";
  return susunBlok(
    baris(judulPesan(sudah ? "SUDAH TERSIMPAN" : "TERSIMPAN", data), sudah ? "Sudah disimpan tadi. Tidak ada yang berubah." : null),
    `Lihat di web: ${tautan}`,
  );
}

export async function teksKartuLama(accountId: string, draf: DrafLama | null, aksi?: "setujui" | "ubah" | "tolak") {
  if (draf && jenisDrafUsaha(draf.jenis)) {
    if (draf.status === "ditolak") return tidakDiproses("Sudah ditolak", "Perubahan ini sudah ditolak.");
    if (draf.status === "disetujui") return teksUsahaTersimpan(accountId, draf.jenis, true);
  }
  if (draf?.status === "ditolak") return teksDrafSudahDitolak(jamJakarta(draf.ditolakPada ?? draf.updatedAt));
  if (draf?.status !== "disetujui" || !draf.orderId) return TEKS_WA_KARTU_TIDAK_BERLAKU;
  const tautan = await buatTautanMasuk(accountId, { tujuan: `/pesanan/${draf.orderId}` });
  if (aksi === "ubah") return teksUbahSudahTersimpan(tautan);
  const pesanan = await kueriAkun(accountId).pesanan.findOne({
    where: { id: draf.orderId }, attributes: ["namaTampil"],
  });
  const nama = pesanan?.getDataValue("namaTampil");
  if (draf.jenis === "selesai") {
    return teksSelesaiSudahTersimpan({
      nama: nama && nama !== "Tanpa nama" ? nama : null, jam: jamJakarta(draf.disetujuiPada ?? draf.updatedAt), tautan,
    });
  }
  return teksPesananSudahTersimpan({
    nama: nama && nama !== "Tanpa nama" ? nama : null,
    jam: jamJakarta(draf.disetujuiPada ?? draf.updatedAt),
    tautan,
  });
}
