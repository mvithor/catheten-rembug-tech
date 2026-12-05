import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatUang } from "@/lib/format";
import { bacaAngkaPesan } from "./angka";
import { cariMenu, gabungItem, kunciMenu, lengkapiId, type ItemPesanan, type MenuAktif } from "./perubahan";
import { adaTandaBayarTambahan, rencanaBayarDraf } from "./rencana-bayar";
import type { PesananAktif } from "./sasaran";

export const PESAN_ANGKA_COCOK = "Angka cocok dengan pesan.";

type AngkaPesan = ReturnType<typeof bacaAngkaPesan>[number];
export type AngkaSebelumnya = { teks: string; peringatan?: string };

const labelAngka = ({ jenis, nilai, satuan }: AngkaPesan) =>
  jenis === "jumlah" ? `${nilai} ${satuan}` : formatUang(nilai);
const satuanBaku = (satuan: string) => /^(?:box|boks|kotak)$/.test(satuan) ? "box" : satuan;

// "Bukan 150 box, tapi 10 box" menegaskan bahwa angka pertama tidak perlu diterapkan.
const TOLAK_ANGKA = /\b(?:bukan|abaikan)\s+(?:(?:jumlah|harga|dp|pembayaran)(?:nya)?\s+)?$/i;
const PERUBAHAN_JUMLAH = /^[\s.,;]*(?:(?:ditambah|tambah|nambah|plus|dikurangi|kurangi|kurang)\s+|[+-]\s*)$/i;
const PERINTAH_SELISIH = /(?:\b(?:ditambah|tambah|nambah|menambah|tambahan|plus|dikurangi|kurangi|kurang)\b(?:[ \t]+[\p{L}]+){0,4}\s+|[+-]\s*)$/iu;
const PENANDA_JUMLAH_UTUH = /\b(?:lama|semula|awalnya|sebelumnya|tetap|jadi|menjadi|dadi)\b/i;

export function peringatanKelengkapanAngka(
  data: EkstraksiV1, teksBaru: string, menu: MenuAktif[], sasaran: PesananAktif | null, itemAkhir: ItemPesanan[], total: number | null,
  riwayat?: AngkaSebelumnya,
): string | null {
  const { intent, item, bayar } = data;
  if (intent === "bukan_pesanan" || intent === "tanya_pesanan") return null;
  const itemLama = sasaran?.item ?? [];
  const jumlah = new Set(itemLama.map((satu) => satu.jumlah));
  const selisihJumlah = new Set<number>();
  const harga = new Set(itemLama.map((satu) => satu.hargaSatuan));
  const totalPesanan = new Set([sasaran?.total, total]);
  const dibayar = sasaran?.dibayar ?? (sasaran?.statusBayar === "lunas" ? sasaran.total : 0);
  const pembayaran = new Set([bayar.status === "belum_bayar" ? null : bayar.nominal]);
  if (sasaran) {
    pembayaran.add(dibayar);
    pembayaran.add(sasaran.total - dibayar);
  }
  if (total !== null) {
    const { jumlah: tambah } = rencanaBayarDraf(data, total, dibayar);
    if (tambah > 0) {
      pembayaran.add(tambah);
      pembayaran.add(dibayar + tambah);
    }
  }
  const awalPerMenu = new Map(gabungItem(lengkapiId(itemLama, menu)).map((satu) => [kunciMenu(satu), satu.jumlah]));
  for (const satu of lengkapiId(itemAkhir, menu)) {
    jumlah.add(satu.jumlah);
    harga.add(satu.hargaSatuan);
    const selisih = Math.abs(satu.jumlah - (awalPerMenu.get(kunciMenu(satu)) ?? 0));
    selisihJumlah.add(selisih);
    jumlah.add(selisih);
  }
  const jumlahDraf = new Set<number>();
  for (const satu of item) {
    if (satu.jumlah !== null) {
      jumlahDraf.add(satu.jumlah);
      jumlah.add(satu.jumlah);
    }
    if (intent === "ubah" && satu.jumlah === null && satu.selisih !== null) {
      selisihJumlah.add(Math.abs(satu.selisih));
      jumlah.add(Math.abs(satu.selisih));
    }
    const hargaSatuan = satu.harga_satuan ?? (intent === "pesanan_baru"
      ? (cariMenu(satu.menu, menu) ?? cariMenu(satu.teks, menu))?.harga : undefined);
    if (hargaSatuan !== undefined) harga.add(hargaSatuan);
  }

  // Hanya angka yang masih tertunda dibawa dari pesan lama. Angka yang sempat dipakai
  // boleh diganti oleh koreksi berikutnya tanpa membuka kembali peringatan.
  const lamaTertunda = new Set(bacaAngkaPesan(riwayat?.peringatan ?? "").map(labelAngka));
  const teksLama = riwayat && lamaTertunda.size ? riwayat.teks + "\n" : "";
  const teks = teksLama + teksBaru;
  const angka = bacaAngkaPesan(teks);
  const bagianJumlah = new Set<AngkaPesan>();
  // "20 box. Tambah 5 box" juga menjelaskan jumlah akhir 25 pada draf baru.
  for (let i = 1; i < angka.length; i++) {
    const awal = angka[i - 1];
    const akhir = angka[i];
    if (awal.jenis !== "jumlah" || akhir.jenis !== "jumlah") continue;
    const pemisah = teks.slice(awal.akhir, akhir.awal);
    if (!PERUBAHAN_JUMLAH.test(pemisah)) continue;
    const tanda = /kurang|^-/.test(pemisah.trim().toLowerCase()) ? -1 : 1;
    if (jumlahDraf.has(awal.nilai + tanda * akhir.nilai)) {
      bagianJumlah.add(awal);
      bagianJumlah.add(akhir);
    }
  }

  const belum = new Map<string, AngkaPesan>();
  const nilaiPerJenis = { jumlah, harga, bayar: pembayaran, total: totalPesanan, uang: new Set([...harga, ...pembayaran, ...totalPesanan]) };
  for (let i = 0; i < angka.length; i++) {
    const satu = angka[i];
    const awalKonteks = Math.max(angka[i - 1]?.akhir ?? 0, satu.awal - 48);
    const awalan = teks.slice(awalKonteks, satu.awal);
    if (TOLAK_ANGKA.test(awalan)) {
      for (const [kunci, dulu] of belum) {
        if (dulu.nilai !== satu.nilai) continue;
        const satuanSama = satuanBaku(dulu.satuan) === satuanBaku(satu.satuan);
        if (satuanSama && (dulu.jenis === satu.jenis || [dulu.jenis, satu.jenis].includes("uang"))) belum.delete(kunci);
      }
      continue;
    }
    if (satu.awal < teksLama.length && !lamaTertunda.has(labelAngka(satu))) continue;
    const { nilai } = satu;
    const akhiran = teks.slice(satu.akhir, satu.akhir + 8);
    // Jawaban harga tanpa kata "harga" ("30rb") terbaca sebagai uang; dipakai bila dikutip sebagai harga item.
    const kutipanHarga = item.some((i) => i.harga_satuan === nilai && i.bukti_harga
      && i.bukti_harga.toLowerCase().replace(/\s+/g, "").includes(teks.slice(satu.awal, satu.akhir).toLowerCase().replace(/\s+/g, "")));
    let dipakai = nilaiPerJenis[satu.jenis].has(nilai) || bagianJumlah.has(satu) || kutipanHarga;
    if (intent === "ubah" && satu.jenis === "jumlah" && !PENANDA_JUMLAH_UTUH.test(awalan)
      && (PERINTAH_SELISIH.test(awalan) || /^[ \t]+lagi\b/i.test(akhiran))) {
      // Tambahan 35 harus menambah 35 sekalipun pesanan lama kebetulan juga berisi 35.
      dipakai = selisihJumlah.has(nilai) || bagianJumlah.has(satu);
    }
    if (intent === "ubah" && satu.jenis === "bayar" && adaTandaBayarTambahan(teks.slice(awalKonteks, satu.akhir) + akhiran)) {
      dipakai = Boolean(bayar.tambahan && bayar.nominal === nilai);
    }
    if (!dipakai) belum.set(`${satu.jenis}:${nilai}:${satuanBaku(satu.satuan)}`, satu);
  }

  const belumDipakai = [...new Set([...belum.values()].map(labelAngka))];
  if (!belumDipakai.length) return null;
  return `Belum dipakai dari pesan: ${belumDipakai.join(", ")}. Periksa sebelum setuju.`;
}
