import type { EkstraksiV1 } from "@/lib/kontrak";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import {
  gabungItem, hargaBentrok, kunciMenu, lengkapiId, menuDuaHarga, teksHargaBentrok, terapkanPerubahan, totalItem, type MenuAktif,
} from "@/lib/periksa/perubahan";
import type { PesananAktif } from "@/lib/periksa/sasaran";
import { PESAN_LEBIH_SISA, rencanaBayarDraf } from "@/lib/periksa/rencana-bayar";

const KOSONG = "Belum dicatat";
const tulisCara = (cara: PesananAktif["cara"]) => cara === "diambil" ? "Ambil sendiri" : cara === "diantar" ? "Kirim" : KOSONG;

export function ringkasPerubahanDraf(data: EkstraksiV1, sasaran: PesananAktif, menu: MenuAktif[], jamSaran?: string) {
  const { kirim } = data;
  // Sama dengan Setujui: ID yang kosong dilengkapi sebelum digabung dan diterapkan.
  const lengkap = lengkapiId(sasaran.item, menu);
  const item = terapkanPerubahan(lengkap, data.item, menu);
  const total = totalItem(item);
  const sisaItem = [...item];
  const baris = (label: string, lama: string, baru = lama) => ({ label, lama, baru });
  const jumlah = (nilai: number) => String(nilai);
  const harga = (nilai: number) => formatUang(nilai);
  const waktu = (nilai: string | null | undefined, format: (nilai: string) => string) => nilai ? format(nilai) : KOSONG;
  const lamaBayar = sasaran.statusBayar === "dp" && sasaran.dibayar !== undefined ? `DP ${harga(sasaran.dibayar)}`
    : sasaran.statusBayar === "lunas" ? "Lunas" : sasaran.statusBayar === "belum_bayar" ? "Belum bayar" : KOSONG;
  const sudahDibayar = sasaran.dibayar ?? 0;
  const rencana = rencanaBayarDraf(data, total, sudahDibayar);
  const baruBayar = rencana.jumlah > 0
    ? `Tambah pembayaran ${harga(rencana.jumlah)} (total dibayar ${harga(sudahDibayar + rencana.jumlah)})` : lamaBayar;
  const nominalBaru = data.bayar.nominal;
  const catatanBayar = rencana.peringatan === PESAN_LEBIH_SISA && data.bayar.tambahan && nominalBaru !== null
    ? `Tambahan pembayaran ${harga(nominalBaru)} melebihi sisa pembayaran.` : rencana.peringatan ?? rencana.catatan;

  function barisMenu(lama: PesananAktif["item"][number] | null, baru: PesananAktif["item"][number] | null) {
    const label = lama?.namaMenu ?? baru!.namaMenu;
    return [baris(label, lama ? jumlah(lama.jumlah) : "0", baru ? jumlah(baru.jumlah) : "0"),
      baris(`Harga satuan ${label}`, lama ? harga(lama.hargaSatuan) : KOSONG, baru ? harga(baru.hargaSatuan) : KOSONG)];
  }

  const lamaGabung = gabungItem(lengkap);
  const bentrok = menuDuaHarga(lengkap) ?? hargaBentrok(lengkap, data.item, menu);
  const catatan = [data.item.length && bentrok ? teksHargaBentrok(bentrok) : null, catatanBayar]
    .filter(Boolean).join(" ");

  const daftarMenu = lamaGabung.flatMap((lama) => {
    const indeks = sisaItem.findIndex((baru) => kunciMenu(lama) === kunciMenu(baru));
    const baru = indeks < 0 ? null : sisaItem.splice(indeks, 1)[0];
    return barisMenu(lama, baru);
  });
  return {
    total,
    catatanBayar: catatan || undefined,
    baris: [
      baris("Pelanggan", sasaran.namaTampil),
      ...daftarMenu,
      ...sisaItem.flatMap((baru) => barisMenu(null, baru)),
      baris("Tanggal kirim", waktu(sasaran.tanggalKirim, formatTanggal), waktu(kirim.tanggal ?? sasaran.tanggalKirim, formatTanggal)),
      baris("Jam kirim", waktu(sasaran.jamKirim, formatJam), waktu(kirim.jam ?? jamSaran ?? sasaran.jamKirim, formatJam)),
      baris("Cara", tulisCara(sasaran.cara), tulisCara(kirim.cara ?? sasaran.cara)),
      baris("Alamat", sasaran.alamat ?? KOSONG, kirim.alamat ?? sasaran.alamat ?? KOSONG),
      baris("Pembayaran", lamaBayar, baruBayar),
      baris("Total", harga(sasaran.total), harga(total)),
    ],
  };
}

export function tulisanPerubahan({ lama, baru }: { lama: string; baru: string }) {
  return lama === baru ? `${lama} (tidak berubah)` : `${lama} → ${baru}`;
}
