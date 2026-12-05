"use client";

import { TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { useId, useState } from "react";
import { cn } from "cn";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { useData } from "@/hooks/use-data";
import { formatJam, formatTanggal, formatUang } from "@/lib/format";
import { KETERANGAN_SELESAI, type PesananDetail } from "@/lib/kontrak";
import { muatDetailPesanan, waktuWib } from "@/lib/ui/data/pesanan";
import { ChipBayar, ChipStatusPesanan, tombolUtama } from "./bersama";
import { DialogPembayaran, DialogUbahPesanan, LABEL_BAYAR } from "./dialog-aksi-pesanan";
import { DialogBatalPesanan, teksPengingatBatal } from "./dialog-batal-pesanan";
import { AlasanUbahTerkunci, DialogSelesaiPesanan, UbahTerkunci } from "./dialog-selesai-pesanan";
import { DialogTagihan } from "./dialog-tagihan";
import { hariBulan, isiPesanan, LABEL_SUMBER, potongKutipan } from "./logika";

const kartu = "rounded-2xl bg-card p-5 md:rounded-xl md:p-0";

function waktuSingkat(waktu: string) {
  const { tanggal, jam } = waktuWib(waktu);
  return `${hariBulan(tanggal)}, ${formatJam(jam)}`;
}

function keteranganKirim({ cara, alamat }: PesananDetail) {
  if (cara === "diambil") return "Ambil sendiri";
  if (cara === "diantar") return alamat ? `Kirim ke ${alamat}` : "Kirim, alamat belum diisi";
  return "Cara kirim belum disebut";
}

export function Rincian({ pesanan, menunggu, onTersimpan }: { pesanan: PesananDetail; menunggu: boolean; onTersimpan: () => void }) {
  const baris = "flex justify-between gap-4 py-3";
  return (
    <section aria-labelledby="rincian" className={kartu}>
      <h2 id="rincian" className="sr-only text-section font-bold md:not-sr-only md:mb-1">Rincian dan pembayaran</h2>
      <dl className="divide-y">
        {pesanan.item.map((item, indeks) => (
          <div key={indeks} className={cn(baris, "first:pt-0 md:first:pt-3")}>
            <dt className="wrap-anywhere">{item.namaMenu} × {item.jumlah} box</dt>
            <dd className="shrink-0 font-semibold">{formatUang(item.jumlah * item.hargaSatuan)}</dd>
          </div>
        ))}
        {pesanan.item.length > 1 && (
          <div className={baris}>
            <dt>Total</dt>
            <dd className="font-semibold">{formatUang(pesanan.total)}</dd>
          </div>
        )}
        <div className={baris}>
          <dt>Sudah dibayar</dt>
          <dd className="font-semibold">{formatUang(pesanan.dibayar)}</dd>
        </div>
        {pesanan.status !== "batal" && (
          <div className={cn(baris, "pb-0 font-bold md:pb-3")}>
            <dt>Sisa</dt>
            <dd>{formatUang(pesanan.sisa)}</dd>
          </div>
        )}
      </dl>
      {pesanan.status === "batal" && pesanan.dibayar > 0 && (
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-perlu-cek-bg p-3 font-semibold text-perlu-cek">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          {teksPengingatBatal(pesanan.dibayar)}
        </p>
      )}
      {pesanan.pembayaran.length > 0 && (
        <ul className="mt-3 text-caption text-muted-foreground">
          {pesanan.pembayaran.map((bayar, urutan) => (
            <li key={urutan}>
              {[
                `${formatUang(bayar.jumlah)} pada ${hariBulan(bayar.tanggal)}`,
                bayar.cara && LABEL_BAYAR[bayar.cara],
                bayar.catatan,
              ].filter(Boolean).join(", ")}
            </li>
          ))}
        </ul>
      )}
      {pesanan.sisa > 0 && pesanan.status !== "batal" && (
        <DialogPembayaran pesanan={pesanan} menunggu={menunggu} onTersimpan={onTersimpan} className="mt-4 w-full md:w-auto" />
      )}
    </section>
  );
}

function PesanAsli({ pesanan }: { pesanan: PesananDetail }) {
  const dibuat = pesanan.riwayat.find((r) => r.jenis === "dibuat");
  return (
    <section aria-labelledby="pesan-asli">
      <h2 id="pesan-asli" className="mb-3 text-section font-bold">Pesan asli</h2>
      {pesanan.kutipan ? (
        <figure className="rounded-xl bg-card p-5 md:bg-background">
          <figcaption className="mb-1 text-caption font-semibold text-muted-foreground">
            {LABEL_SUMBER[pesanan.sumber]}{dibuat && `, dicatat ${waktuSingkat(dibuat.waktu)}`}
          </figcaption>
          <blockquote className="leading-7 break-words">
            &ldquo;
            {potongKutipan(pesanan.kutipan.teksAsli, pesanan.kutipan.bukti).map((potongan, urutan) =>
              potongan.sorot
                ? <mark key={urutan} className="box-decoration-clone rounded-sm bg-pucuk-300 px-0.5 py-0.5 text-foreground">{potongan.teks}</mark>
                : <span key={urutan}>{potongan.teks}</span>)}
            &rdquo;
          </blockquote>
        </figure>
      ) : (
        <p className="text-muted-foreground">Pesan asli tidak tersimpan untuk pesanan ini.</p>
      )}
    </section>
  );
}

function Riwayat({ pesanan }: { pesanan: PesananDetail }) {
  const judul = {
    dibuat: `Dibuat dari ${LABEL_SUMBER[pesanan.sumber].toLowerCase()}`,
    ubah: "Pesanan diubah",
    bayar: "Pembayaran dicatat",
    batal: "Pesanan dibatalkan",
  };
  return (
    <section aria-labelledby="riwayat" className={cn(kartu, "lg:col-start-2 lg:row-span-3 lg:row-start-1")}>
      <h2 id="riwayat" className="mb-4 text-section font-bold">Riwayat perubahan</h2>
      {pesanan.riwayat.length === 0 ? (
        <p className="text-muted-foreground">Belum ada riwayat tercatat untuk pesanan ini.</p>
      ) : (
        <ol>
          {pesanan.riwayat.map((r, urutan) => (
            <li key={urutan} className="relative pb-5 pl-6 last:pb-0">
              <span aria-hidden="true" className="absolute top-1.5 left-0 size-2.5 rounded-full bg-input" />
              {urutan < pesanan.riwayat.length - 1 && (
                <span aria-hidden="true" className="absolute top-5 bottom-0 left-1 w-0.5 bg-border" />
              )}
              <p className="font-bold">{r.keterangan === KETERANGAN_SELESAI ? "Pesanan selesai" : judul[r.jenis]}</p>
              <p>{r.keterangan}</p>
              <p className="text-caption text-muted-foreground">{waktuSingkat(r.waktu)}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Isi({ pesanan, menunggu, onTersimpan }: { pesanan: PesananDetail; menunggu: boolean; onTersimpan: () => void }) {
  const dibuat = pesanan.riwayat.find((r) => r.jenis === "dibuat");
  const waktuKirim = [formatTanggal(pesanan.tanggalKirim), pesanan.jamKirim ? formatJam(pesanan.jamKirim) : "Jam belum diisi"].join(", ");
  const aktif = pesanan.status !== "batal";
  const teksTagihan = aktif && pesanan.sisa > 0 ? pesanan.teksTagihan : null;
  const idAlasanUbah = useId();

  return (
    <div className={cn("min-w-0", aktif && "pb-20 md:pb-0")}>
      <div className="md:flex md:flex-wrap md:items-start md:justify-between md:gap-4">
        <div className="min-w-0">
          <h1 className="text-card-title font-bold wrap-anywhere md:text-title">{pesanan.namaTampil}</h1>
          <p className="text-caption text-muted-foreground md:hidden">{isiPesanan(pesanan.item, " box")}</p>
          <p className="hidden text-muted-foreground md:block">{waktuKirim}. {keteranganKirim(pesanan)}.</p>
        </div>
        {aktif && (
          <div className="fixed inset-x-0 bottom-(--bottom-bar-height) z-30 flex gap-2 border-t bg-card px-5 py-3 md:static md:border-0 md:p-0">
            {teksTagihan && <DialogTagihan pesanan={pesanan} teksTagihan={teksTagihan}
              label={<><span className="md:hidden">Salin tagihan</span><span className="hidden md:inline">Salin teks tagihan</span></>}
              className="min-w-0 flex-1 gap-1.5 px-2 md:flex-initial md:px-4" />}
            {pesanan.status === "selesai"
              ? <UbahTerkunci idAlasan={idAlasanUbah} className="min-w-0 flex-1 px-2 md:flex-initial md:px-4" />
              : <DialogUbahPesanan pesanan={pesanan} menunggu={menunggu} onTersimpan={onTersimpan}
                className="min-w-0 flex-1 px-2 md:flex-initial md:px-4" />}
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ChipBayar pesanan={pesanan} />
        {pesanan.status === "aktif" && <ChipStatusPesanan status={pesanan.status} />}
        <span className="hidden text-caption text-muted-foreground md:inline">
          Dari {LABEL_SUMBER[pesanan.sumber].toLowerCase()}{dibuat && `, ${waktuSingkat(dibuat.waktu)}`}
        </span>
      </div>
      {pesanan.status === "selesai" && <AlasanUbahTerkunci id={idAlasanUbah} className="mt-2" />}

      <div className="mt-7 grid gap-7 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:content-start lg:items-start lg:gap-x-10">
        <div className={cn(kartu, "md:hidden")}>
          <p className="font-bold">{waktuKirim}</p>
          <p className="text-tinta-700">{keteranganKirim(pesanan)}</p>
          <Link href="/pelanggan" className="mt-2 inline-flex min-h-touch items-center font-bold text-primary underline underline-offset-4">
            Daftar pelanggan
          </Link>
        </div>
        <Rincian pesanan={pesanan} menunggu={menunggu} onTersimpan={onTersimpan} />
        <PesanAsli pesanan={pesanan} />
        <div className="hidden flex-wrap items-center justify-between gap-4 rounded-xl bg-muted p-5 md:flex">
          <div className="min-w-0 wrap-anywhere">
            <h2 className="text-section font-bold">Pelanggan</h2>
            <p className="text-muted-foreground">{pesanan.namaTampil}{pesanan.alamat && `, ${pesanan.alamat}`}</p>
          </div>
          <Button asChild variant="ghost" className="h-9 gap-2 bg-card px-4 font-semibold hover:bg-santan-50">
            <Link href="/pelanggan"><Users aria-hidden="true" strokeWidth={1.75} />Daftar pelanggan</Link>
          </Button>
        </div>
        <Riwayat pesanan={pesanan} />
      </div>

      {pesanan.status === "aktif" && (
        <div className="mt-6 flex flex-col gap-3 md:flex-row md:flex-wrap">
          <DialogSelesaiPesanan pesanan={pesanan} menunggu={menunggu} onTersimpan={onTersimpan} className="w-full md:w-auto" />
          <DialogBatalPesanan pesanan={pesanan} menunggu={menunggu} onTersimpan={onTersimpan} className="w-full md:w-auto" />
        </div>
      )}
    </div>
  );
}

export function DetailPesanan({ id }: { id: string }) {
  const { data, galat, memuat, muatUlang } = useData((signal) => muatDetailPesanan(id, signal), { kunci: id });
  const [sebelumMutasi, setSebelumMutasi] = useState<PesananDetail>();

  const galatTampil = galat && <ErrorState message={`Detail pesanan belum bisa dimuat. ${galat.message}`} onRetry={muatUlang} />;
  if (galat && !data) return galatTampil;
  if (memuat || data === undefined) return <LoadingState message="Memuat pesanan…" />;
  if (data === null) {
    return (
      <EmptyState
        title="Pesanan tidak ditemukan"
        description="Alamatnya salah atau pesanan itu tidak ada di data ini."
        action={<Button asChild className={tombolUtama}><Link href="/pesanan">Ke daftar pesanan</Link></Button>}
      />
    );
  }
  return (
    <>
      {galatTampil && <div className="mb-5">{galatTampil}</div>}
      {!galat && sebelumMutasi === data && <p role="status" className="mb-3 text-muted-foreground">Memuat perubahan pesanan…</p>}
      <Isi pesanan={data} menunggu={Boolean(galat) || sebelumMutasi === data} onTersimpan={() => {
        setSebelumMutasi(data);
        muatUlang();
      }} />
    </>
  );
}
