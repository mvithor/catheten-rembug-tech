// Teks tanya untuk diteruskan pemilik ke pelanggan (dirangkai program, bukan AI). Fungsi murni.
import { formatTanggal } from "@/lib/format";
import type { Draf, EkstraksiV1, JenisDraf } from "@/lib/kontrak";
import { periksaBatas, tanyaSebelumSetujui } from "@/lib/periksa/batas";
import { cariMenu, type MenuAktif } from "@/lib/periksa/perubahan";
import { tanyaTanggalKirim } from "@/lib/periksa/tanggal";
import { bersih } from "@/lib/wa/format-wa";

function gabungRapi(bagian: string[]): string {
  if (bagian.length <= 2) return bagian.join(" dan ");
  return `${bagian.slice(0, -1).join(", ")}, dan ${bagian.at(-1)}`;
}

/**
 * Hanya isian yang diketahui pelanggan: tanggal, jam, cara kirim, alamat. Null bila tidak ada yang kurang.
 * Isian yang gagal diperiksa (nama) atau gagal batas (alamat, menu) tidak ikut tertulis.
 */
export function teksTanyaPelanggan(
  jenis: JenisDraf, data: EkstraksiV1, menu: MenuAktif[] = [], pemeriksaan: Draf["pemeriksaan"] = [],
): string | null {
  const tanyaTanggal = tanyaTanggalKirim(pemeriksaan);
  if (jenis === "ubah" && tanyaTanggal) return tanyaTanggal;
  if (jenis !== "pesanan_baru") return null;
  const gagal = new Set([
    ...pemeriksaan.filter((p) => !p.lulus && (p.kolom === "pelanggan.nama" || tanyaSebelumSetujui([p]))).map((p) => p.kolom),
    ...periksaBatas(data).temuan.map((t) => t.kolom),
  ]);
  const kirim = gagal.has("kirim.alamat") ? { ...data.kirim, alamat: null } : data.kirim;
  const tanya: string[] = [];
  // Alamat didahulukan karena paling enak dibuka dengan "Boleh minta".
  if (kirim.cara === "diantar" && !kirim.alamat?.trim()) tanya.push("alamat lengkap pengirimannya");
  if (!kirim.tanggal && !tanyaTanggal) tanya.push("untuk tanggal berapa");
  if (!kirim.cara) tanya.push("mau diantar atau diambil sendiri");
  if (!kirim.jam) {
    const kata = kirim.cara === "diambil" ? " diambil" : kirim.cara === "diantar" ? " diantar" : "";
    tanya.push(`jam berapa paling pas${kata}`);
  }
  if (tanya.length === 0 && !tanyaTanggal) return null;

  const sapaan = (!gagal.has("pelanggan.nama") && bersih(data.pelanggan.nama)) || "Kak";
  const item = gabungRapi(data.item.flatMap((i, urutan) => {
    if (gagal.has(`item.${urutan}.menu`)) return [];
    const nama = bersih(i.menu ?? i.teks);
    if (!nama) return [];
    // Satuan dari data menu (porsi, dus); "box" bila menu tidak dikenal.
    const satuan = cariMenu(i.menu, menu)?.satuan ?? cariMenu(i.teks, menu)?.satuan ?? "box";
    return [i.jumlah ? `${nama} ${i.jumlah} ${satuan}` : nama];
  }));
  const untuk = kirim.tanggal ? ` untuk ${formatTanggal(kirim.tanggal)}` : "";
  const pembuka = item ? `terima kasih pesanannya: ${item}${untuk}.` : `terima kasih pesanannya${untuk}.`;
  const awal = tanya[0]?.startsWith("alamat") ? "Boleh minta" : "Boleh tahu";
  const tanyaLain = tanya.length ? `${awal} ${gabungRapi(tanya)}?` : null;
  return [`${sapaan}, ${pembuka}`, tanyaTanggal, tanyaLain].filter(Boolean).join("\n");
}
