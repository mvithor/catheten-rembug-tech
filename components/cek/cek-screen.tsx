"use client";

import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/dashboard/states";
import { StatusChip } from "@/components/dashboard/status-chip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useData } from "@/hooks/use-data";
import { namaTampilDraf } from "@/lib/ui/data/nama-draf";
import { INTERVAL_HARIAN_MS, usePerubahanHarian } from "@/hooks/use-harian";
import type { PutusanDraf } from "@/hooks/use-putusan-draf";
import { jenisDrafUsaha, type Draf } from "@/lib/kontrak";
import { ambilDraf, ambilMenuCek, labelSumber } from "@/lib/ui/data/harian";
import { formatTanggal } from "@/lib/ui/format";
import { bukanGanda } from "./ganda-tanya";
import { KartuKeputusan } from "./kartu-keputusan";

const labelJenis = {
  pesanan_baru: "Pesanan baru", ubah: "Perubahan", batal: "Pembatalan", info_bayar: "Pembayaran",
  ubah_pelanggan: "Perubahan pelanggan", ubah_menu: "Perubahan menu", selesai: "Tandai selesai",
};
/** Kartu Tandai selesai tidak menyangkut jadwal: putusannya hanya mengubah status pesanan. */
const keputusanKartuSelesai = {
  disetujui: "Pesanan terkait sudah ditandai selesai.",
  ditolak: "Kartu ditolak. Status pesanan tidak berubah.",
  digantikan: "Kartu ini sudah digantikan oleh catatan yang lebih baru.",
};
const keputusanSelesai = {
  disetujui: "Pesanan sudah masuk jadwal dan daftar masak.",
  ditolak: "Pesanan ditolak dan tidak masuk jadwal.",
  digantikan: "Pesanan ini sudah digantikan oleh catatan yang lebih baru.",
};
const deskripsiSetujui = {
  pesanan_baru: "Pesanan akan masuk jadwal dan daftar masak.",
  ubah: "Perubahan akan dicatat pada pesanan terkait.",
  batal: "Pesanan terkait akan dibatalkan.",
  info_bayar: "Pembayaran akan dicatat pada pesanan terkait.",
  ubah_pelanggan: "Nilai baru akan disimpan di data pelanggan.",
  ubah_menu: "Perubahan akan disimpan di Menu dan harga.",
  selesai: "Pesanan terkait akan ditandai selesai. Pembayaran tetap bisa dicatat sesudahnya.",
};
const hasilSetujui = {
  pesanan_baru: keputusanSelesai.disetujui,
  ubah: "Perubahan sudah dicatat pada pesanan terkait.",
  batal: "Pesanan terkait sudah dibatalkan.",
  info_bayar: "Pembayaran sudah dicatat pada pesanan terkait.",
  ubah_pelanggan: "Data pelanggan diperbarui.",
  ubah_menu: "Daftar menu diperbarui.",
  selesai: "Pesanan terkait sudah ditandai selesai.",
};
const namaPelanggan = (draf: Draf) => namaTampilDraf(draf);
const namaKeputusan = (draf: Draf) => jenisDrafUsaha(draf.jenis) ? labelJenis[draf.jenis] : "Pesanan " + namaPelanggan(draf);

function Antrean({ antrean, terpilih }: { antrean: Draf[]; terpilih?: string }) {
  return (
    <nav aria-label="Antrean Perlu dicek" className="min-w-0 rounded-xl lg:bg-muted lg:p-1.5">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-1">
        {antrean.map((draf) => {
          const jumlah = new Set([
            ...draf.pemeriksaan.filter((cek) => !cek.lulus && bukanGanda(cek)).map(({ kolom }) => kolom),
            ...draf.data.ragu.map(({ kolom }) => kolom),
          ]).size;
          const aktif = draf.id === terpilih;
          const tanggal = draf.data.kirim.tanggal ?? draf.sasaran?.tanggalKirim;
          const usaha = jenisDrafUsaha(draf.jenis);
          return (
            <li key={draf.id} className="min-w-0">
              <Link
                href={"/cek/" + draf.id}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "block min-h-touch rounded-tab px-3 py-2 transition-colors wrap-anywhere hover:bg-santan-50 active:bg-accent",
                  aktif && "bg-card shadow-current",
                  !aktif && "bg-muted lg:bg-transparent",
                )}
              >
                <div className="flex flex-wrap items-start justify-between gap-x-1">
                  <strong>{namaPelanggan(draf)}</strong>
                  {jumlah > 0 && (
                    <span className="hidden items-center gap-1 rounded-sm bg-perlu-cek-bg px-1.5 py-0.5 text-xs font-semibold text-perlu-cek lg:inline-flex">
                      <TriangleAlert aria-hidden="true" className="size-3" /> {jumlah} kolom
                    </span>
                  )}
                </div>
                {!usaha && (
                  <p className="hidden text-caption text-tinta-700 lg:block">
                    {draf.data.item.map(({ menu, teks, jumlah }) => [menu ?? teks, jumlah ? "× " + jumlah : null].filter(Boolean).join(" ")).join(", ") || labelJenis[draf.jenis]}
                  </p>
                )}
                <p className="text-caption text-muted-foreground">
                  {usaha ? labelJenis[draf.jenis] : tanggal ? formatTanggal(tanggal) : "Tanggal belum disebut"}
                  <span className="hidden lg:inline"> · {labelSumber[draf.sumber]}</span>
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function CekScreen() {
  const router = useRouter();
  const { id } = useParams<{ id?: string }>();
  const [diputus, setDiputus] = useState<Set<string>>(() => new Set());
  const [terakhir, setTerakhir] = useState<{ draf: Draf; status: PutusanDraf }>();
  const isi = useRef<HTMLDivElement>(null);
  const { data, galat, memuat, muatUlang } = useData(async (signal) => {
    const [antrean, menu] = await Promise.all([ambilDraf(signal), ambilMenuCek(signal)]);
    return { draf: antrean.draf, menu };
  }, { kunci: "antrean-draf", segarkanMs: INTERVAL_HARIAN_MS });
  usePerubahanHarian(muatUlang);

  const antrean = data?.draf.filter(({ id, status }) => status === "menunggu" && !diputus.has(id)) ?? [];
  const idAktif = id && !diputus.has(id) ? id : undefined;
  const pilihan = idAktif ? data?.draf.find((draf) => draf.id === idAktif) : antrean[0];
  const indeks = pilihan ? antrean.findIndex(({ id }) => id === pilihan.id) : -1;

  useEffect(() => {
    if (terakhir) isi.current?.focus();
  }, [terakhir]);

  function selesai(status: PutusanDraf) {
    if (!pilihan) return;
    setDiputus((sebelum) => new Set(sebelum).add(pilihan.id));
    setTerakhir({ draf: pilihan, status });
    if (id) {
      const berikutnya = antrean[indeks + 1] ?? antrean.find((draf) => draf.id !== pilihan.id);
      router.replace(berikutnya ? "/cek/" + berikutnya.id : "/cek", { scroll: false });
    }
  }

  function urungkan(idDraf: string) {
    setDiputus((sebelum) => {
      const berikut = new Set(sebelum);
      berikut.delete(idDraf);
      return berikut;
    });
    setTerakhir((sebelum) => sebelum?.draf.id === idDraf ? undefined : sebelum);
  }

  return (
    <>
      <PageTitle>Perlu dicek</PageTitle>
      {memuat && (
        <LoadingState message="Memuat antrean Perlu dicek…" className="bg-transparent p-0 md:bg-transparent md:p-0">
          <div className="grid gap-5 lg:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
            <div className="grid grid-cols-2 content-start gap-2 lg:grid-cols-1">
              <Skeleton className="h-14 animate-none rounded-xl bg-card md:bg-muted" />
              <Skeleton className="h-14 animate-none rounded-xl bg-card md:bg-muted" />
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-card p-5 md:bg-muted">
              <Skeleton className="col-span-2 h-24 animate-none bg-secondary" />
              <Skeleton className="h-11 animate-none bg-secondary" />
              <Skeleton className="h-11 animate-none bg-secondary" />
              <Skeleton className="col-span-2 h-11 animate-none bg-secondary" />
            </div>
          </div>
        </LoadingState>
      )}
      {galat && (
        <div className="mb-5">
          <ErrorState message={"Antrean belum bisa dimuat. " + (data ? "Periksa sambungan. Antrean terakhir tetap tampil." : "Periksa sambungan lalu coba lagi.")} onRetry={muatUlang} />
        </div>
      )}
      {data && (
        <div ref={isi} tabIndex={-1} aria-label="Hasil pemeriksaan">
          {pilihan?.status === "menunggu" ? (
            <div className="grid items-start gap-5 md:gap-6 lg:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
              <Antrean antrean={antrean} terpilih={pilihan.id} />
              <KartuKeputusan key={pilihan.id} draf={pilihan} menu={data.menu}
                judul={labelJenis[pilihan.jenis]} deskripsi={deskripsiSetujui[pilihan.jenis]}
                posisi={(indeks + 1) + " dari " + antrean.length} selesai={selesai} onUrungkan={urungkan} />
            </div>
          ) : pilihan ? (
            <EmptyState
              title={namaKeputusan(pilihan)}
              description={jenisDrafUsaha(pilihan.jenis) ? `Perubahan ini sudah ${pilihan.status}.`
                : (pilihan.jenis === "selesai" ? keputusanKartuSelesai : keputusanSelesai)[pilihan.status]}
              action={
                <div className="flex flex-wrap items-center gap-3">
                  <StatusChip status={pilihan.status} />
                  <Button asChild variant="secondary" className="h-touch md:h-9"><Link href="/cek">Kembali ke Perlu dicek</Link></Button>
                </div>
              }
            />
          ) : terakhir && !idAktif ? (
            <EmptyState
              title={namaKeputusan(terakhir.draf) + " " + terakhir.status}
              description={terakhir.status === "disetujui" ? hasilSetujui[terakhir.draf.jenis]
                : jenisDrafUsaha(terakhir.draf.jenis) ? "Perubahan tidak disimpan."
                  : terakhir.draf.jenis === "selesai" ? keputusanKartuSelesai.ditolak : keputusanSelesai.ditolak}
              action={<Button asChild className="h-touch md:h-9">
                {terakhir.draf.jenis === "ubah_pelanggan" ? <Link href="/pelanggan">Lihat Pelanggan</Link>
                  : terakhir.draf.jenis === "ubah_menu" ? <Link href="/menu">Lihat Menu dan harga</Link>
                    : <Link href="/">Lihat Hari ini</Link>}
              </Button>}
            />
          ) : (
            <EmptyState
              title={idAktif ? "Kartu tidak ditemukan di antrean" : "Antrean kosong"}
              description={idAktif ? "Kartu mungkin sudah diputuskan. Buka antrean untuk melihat kartu lain." : "Pesanan dan perubahan data usaha dari WhatsApp muncul di sini."}
              action={<Button asChild variant="secondary" className="h-touch md:h-9"><Link href={idAktif ? "/cek" : "/"}>{idAktif ? "Kembali ke Perlu dicek" : "Lihat Hari ini"}</Link></Button>}
            />
          )}
        </div>
      )}
    </>
  );
}
