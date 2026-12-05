// Teks tanya untuk diteruskan pemilik ke pelanggan (dirangkai program, bukan AI). Fungsi murni.
import { formatTanggal } from "@/lib/format";
import type { EkstraksiV1, JenisDraf } from "@/lib/kontrak";
import { cariMenu, type MenuAktif } from "@/lib/periksa/perubahan";

function gabungRapi(bagian: string[]): string {
  if (bagian.length <= 2) return bagian.join(" dan ");
  return `${bagian.slice(0, -1).join(", ")}, dan ${bagian.at(-1)}`;
}

/** Hanya isian yang diketahui pelanggan: tanggal, jam, cara kirim, alamat. Null bila tidak ada yang kurang. */
export function teksTanyaPelanggan(jenis: JenisDraf, data: EkstraksiV1, menu: MenuAktif[] = []): string | null {
  if (jenis !== "pesanan_baru") return null;
  const { kirim } = data;
  const tanya: string[] = [];
  // Alamat didahulukan karena paling enak dibuka dengan "Boleh minta".
  if (kirim.cara === "diantar" && !kirim.alamat?.trim()) tanya.push("alamat lengkap pengirimannya");
  if (!kirim.tanggal) tanya.push("untuk tanggal berapa");
  if (!kirim.cara) tanya.push("mau diantar atau diambil sendiri");
  if (!kirim.jam) {
    const kata = kirim.cara === "diambil" ? " diambil" : kirim.cara === "diantar" ? " diantar" : "";
    tanya.push(`jam berapa paling pas${kata}`);
  }
  if (tanya.length === 0) return null;

  const sapaan = data.pelanggan.nama?.trim() || "Kak";
  const item = gabungRapi(data.item.flatMap((i) => {
    const nama = (i.menu ?? i.teks)?.trim();
    if (!nama) return [];
    // Satuan dari data menu (porsi, dus); "box" bila menu tidak dikenal.
    const satuan = cariMenu(i.menu, menu)?.satuan ?? cariMenu(i.teks, menu)?.satuan ?? "box";
    return [i.jumlah ? `${nama} ${i.jumlah} ${satuan}` : nama];
  }));
  const untuk = kirim.tanggal ? ` untuk ${formatTanggal(kirim.tanggal)}` : "";
  const pembuka = item ? `terima kasih pesanannya: ${item}${untuk}.` : `terima kasih pesanannya${untuk}.`;
  const awal = tanya[0].startsWith("alamat") ? "Boleh minta" : "Boleh tahu";
  return `${sapaan}, ${pembuka}\n${awal} ${gabungRapi(tanya)}? 🙏`;
}
