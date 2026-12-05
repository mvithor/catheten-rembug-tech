import type { Draf } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { ringkasPerubahanUsaha } from "@/lib/ui/data/perubahan-usaha";
import { baris, bersih, dariKe, judulPesan, miring, susunBlok, tebal } from "./format-wa";

export const BATAS_KARTU_WA = 1024;

const JUDUL = {
  alamat: "Data pelanggan", telepon: "Data pelanggan", nama_lain: "Data pelanggan",
  harga: "Harga menu", nonaktif: "Status menu", tambah: "Menu baru",
} as const;

/** Kartu perubahan data pelanggan atau menu: yang dicatat, nilai lama dicoret, nilai baru ditebalkan. */
export function teksKartuDataUsaha(data: Draf["data"], pemeriksaan: Draf["pemeriksaan"]) {
  const { perubahanUsaha } = data;
  if (!perubahanUsaha) {
    return tidakProses("Perubahan data tidak tersedia.", "Tolak kartu ini, lalu kirim ulang pesannya.");
  }
  const { label, lama, baru, catatan } = ringkasPerubahanUsaha(perubahanUsaha);
  const media = pemeriksaan.find(({ kolom, lulus }) => kolom === "media" && !lulus);
  // Harga ditulis "Rp35.000 → Rp37.000 per box", satuan sekali di ujung.
  const perubahan = perubahanUsaha.aksi === "harga"
    ? `${dariKe(formatUang(perubahanUsaha.lama), formatUang(perubahanUsaha.baru))} per ${bersih(perubahanUsaha.satuan)}`
    : `${label}: ${dariKe(lama, baru)}`;
  const keterangan = perubahanUsaha.aksi === "harga"
    ? `Berlaku untuk pesanan baru. Pesanan yang sudah tercatat tetap ${formatUang(perubahanUsaha.lama)}.\n${catatan}`
    : catatan;
  return susunBlok(
    baris(judulPesan("PERUBAHAN", JUDUL[perubahanUsaha.aksi]), media && miring(media.pesan)),
    baris(tebal(perubahanUsaha.nama), perubahan),
    keterangan,
    miring("Periksa, lalu ketuk tombol."),
  );
}

function tidakProses(isi: string, tindakan: string) {
  return susunBlok(baris(judulPesan("TIDAK DIPROSES", "Kartu rusak"), isi), miring(tindakan));
}
