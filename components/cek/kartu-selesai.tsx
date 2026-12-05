"use client";

import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePutusanDraf, type PutusanDraf } from "@/hooks/use-putusan-draf";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import type { Draf } from "@/lib/kontrak";
import { kelasFokusPutusan, KonfirmasiTolak } from "./konfirmasi-cek";
import { KutipanIsian } from "./kutipan-isian";
import { tanggalAcuanPesanan } from "@/lib/ui/data/pesanan";

/** Alasan Setujui nonaktif, atau null bila kartu masih bisa disetujui. Pemeriksaan akhir tetap di server. */
export function alasanTidakBisaSelesai(sasaran: Draf["sasaran"], hariIni: string): string | null {
  if (!sasaran) return null;
  if (sasaran.status === "selesai") return "Pesanan ini sudah ditandai selesai. Tolak kartu ini.";
  if (sasaran.status === "batal") return "Pesanan ini sudah dibatalkan. Tolak kartu ini.";
  if (sasaran.tanggalKirim > hariIni) {
    return `Pesanan ini sekarang dijadwalkan ${formatTanggal(sasaran.tanggalKirim)}, jadi belum bisa ditandai selesai. Tolak kartu ini.`;
  }
  return null;
}

/** Kartu "Tandai selesai" di Perlu dicek: hanya baca, tanpa isian yang bisa diubah. */
export function KartuSelesai({ draf, deskripsi, selesai, onUrungkan }: {
  draf: Draf;
  deskripsi: string;
  selesai: (status: PutusanDraf) => void;
  onUrungkan: (id: string) => void;
}) {
  const sasaran = draf.sasaran;
  const nama = sasaran?.namaTampil ?? draf.data.pelanggan.nama ?? "";
  const { sibuk, putuskan } = usePutusanDraf(draf.id, nama, selesai, onUrungkan);
  const alasan = alasanTidakBisaSelesai(sasaran, tanggalAcuanPesanan());
  const idAlasan = `alasan-${draf.id}`;
  const waktu = sasaran
    ? [formatTanggal(sasaran.tanggalKirim), sasaran.jamKirim && formatJam(sasaran.jamKirim)].filter(Boolean).join(", ")
    : null;

  return (
    <article aria-labelledby="judul-keputusan" className="min-w-0">
      <h2 id="judul-keputusan" className="mb-3 text-card-title font-bold wrap-anywhere">
        {nama ? `Tandai selesai: ${nama}` : "Tandai selesai"}
      </h2>
      {sasaran ? (
        <div className="grid min-w-0 gap-3 rounded-xl bg-muted p-4 md:p-5">
          <dl className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">{sasaran.cara === "diambil" ? "Ambil sendiri" : "Kirim"}</dt>
              <dd className="font-semibold wrap-anywhere">{waktu}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">Isi pesanan</dt>
              <dd className="wrap-anywhere">{sasaran.item.map((i) => `${i.namaMenu} × ${i.jumlah}`).join(", ")}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-caption text-muted-foreground">Sisa tagihan</dt>
              <dd className="font-semibold tabular-nums">{sasaran.sisa > 0 ? formatUang(sasaran.sisa) : "Lunas"}</dd>
            </div>
          </dl>
          <KutipanIsian bukti={draf.data.pelanggan.bukti} />
          <p className="text-caption text-muted-foreground">{deskripsi}</p>
        </div>
      ) : (
        <p role="alert" className="text-gagal">Pesanan yang dimaksud tidak ditemukan. Tolak kartu ini lalu kirim ulang pesannya.</p>
      )}
      {alasan && <p id={idAlasan} role="status" className="mt-3 font-semibold text-perlu-cek wrap-anywhere">{alasan}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-3 md:justify-end">
        <KonfirmasiTolak nama={nama || null} onTolak={putuskan} sibuk={sibuk} />
        <Button id="setujui-draf" type="button" disabled={sibuk || !sasaran || Boolean(alasan)}
          aria-describedby={alasan ? idAlasan : undefined}
          className={`h-touch md:h-9 ${kelasFokusPutusan}`} onClick={() => void putuskan()}>
          <Check aria-hidden="true" /> Setujui
        </Button>
      </div>
    </article>
  );
}
