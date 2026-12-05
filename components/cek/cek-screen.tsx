"use client";

import { Check, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/dashboard/states";
import { StatusChip } from "@/components/dashboard/status-chip";
import { Button } from "@/components/ui/button";
import { useData } from "@/hooks/use-data";
import { INTERVAL_HARIAN_MS, usePerubahanHarian } from "@/hooks/use-harian";
import { usePutusanDraf, type PutusanDraf } from "@/hooks/use-putusan-draf";
import type { Draf } from "@/lib/kontrak";
import { HARIAN_MEMAKAI_CONTOH, ambilDraf, ambilMenuCek, labelSumber } from "@/lib/ui/data/harian";
import { formatJam, formatTanggal, formatUang } from "@/lib/ui/format";
import { KutipanDraf, PemeriksaanDraf } from "./bukti-cek";
import { KartuKeputusan, pesanRagu } from "./kartu-keputusan";
import { KonfirmasiSetujui, KonfirmasiTolak } from "./konfirmasi-cek";

const labelJenis = { pesanan_baru: "Pesanan baru", ubah: "Perubahan", batal: "Pembatalan", info_bayar: "Pembayaran" };
const labelBayar = { belum_bayar: "Belum bayar", dp: "DP", lunas: "Lunas" };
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
};
const hasilSetujui = {
  pesanan_baru: keputusanSelesai.disetujui,
  ubah: "Perubahan sudah dicatat pada pesanan terkait.",
  batal: "Pesanan terkait sudah dibatalkan.",
  info_bayar: "Pembayaran sudah dicatat pada pesanan terkait.",
};
const namaPelanggan = (draf: Draf) => draf.data.pelanggan.nama ?? draf.sasaran?.namaTampil ?? "Pelanggan";

function Antrean({ antrean, terpilih }: { antrean: Draf[]; terpilih?: string }) {
  return (
    <nav aria-label="Pesanan yang perlu dicek" className="min-w-0 rounded-xl lg:bg-muted lg:p-1.5">
      <ul className="grid grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-1">
        {antrean.map((draf) => {
          const jumlah = new Set([
            ...draf.pemeriksaan.filter(({ lulus }) => !lulus).map(({ kolom }) => kolom),
            ...draf.data.ragu.map(({ kolom }) => kolom),
          ]).size;
          const aktif = draf.id === terpilih;
          const tanggal = draf.data.kirim.tanggal ?? draf.sasaran?.tanggalKirim;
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
                <p className="hidden text-caption text-tinta-700 lg:block">
                  {draf.data.item.map(({ menu, teks, jumlah }) => [menu ?? teks, jumlah ? "× " + jumlah : null].filter(Boolean).join(" ")).join(", ") || labelJenis[draf.jenis]}
                </p>
                <p className="text-caption text-muted-foreground">
                  {tanggal ? formatTanggal(tanggal) : "Tanggal belum disebut"}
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

function RingkasanKeputusan({ draf, posisi, selesai }: {
  draf: Draf;
  posisi: string;
  selesai: (status: PutusanDraf) => void;
}) {
  const [konfirmasi, setKonfirmasi] = useState(false);
  const nama = namaPelanggan(draf);
  const { sibuk, putuskan } = usePutusanDraf(draf.id, nama, selesai);
  const { item, kirim, bayar } = draf.data;
  const status = bayar.status;
  const jam = kirim.jam ?? draf.saran.jamKirim;
  const labelCara = kirim.cara === "diantar" ? "Kirim" : kirim.cara === "diambil" ? "Ambil sendiri" : "Belum disebut";
  const kolom = [
    { label: "Nama pelanggan", isi: namaPelanggan(draf), kunci: "pelanggan.nama" },
    { label: "Menu dan jumlah", isi: item.map(({ menu, teks, jumlah }) => [menu ?? teks, jumlah ? "× " + jumlah : null].filter(Boolean).join(" ")).join(", ") || "Belum disebut", kunci: "item" },
    { label: "Tanggal kirim", isi: kirim.tanggal ? formatTanggal(kirim.tanggal) : "Belum disebut", kunci: "kirim.tanggal" },
    { label: "Jam kirim", isi: jam ? formatJam(jam) + (!kirim.jam ? " (saran)" : "") : "Belum disebut", kunci: "kirim.jam" },
    { label: "Cara", isi: labelCara, kunci: "kirim.cara" },
    { label: "Alamat kirim", isi: kirim.alamat ?? "Belum disebut", kunci: "kirim.alamat", sembunyi: kirim.cara === "diambil" },
    { label: "Pembayaran", isi: status ? labelBayar[status] + (status === "dp" && bayar.nominal ? " " + formatUang(bayar.nominal) : "") : "Belum disebut", kunci: "bayar.status" },
  ];
  return (
    <article aria-labelledby="keputusan-baca" className="min-w-0 pb-20 md:pb-0">
      <header className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h2 id="keputusan-baca" className="text-card-title font-bold wrap-anywhere">{labelJenis[draf.jenis]} dari {namaPelanggan(draf)}</h2>
        <p className="text-caption text-muted-foreground">{posisi}</p>
      </header>
      <div className="grid items-start gap-4 min-[1320px]:grid-cols-[minmax(0,1fr)_minmax(11.5rem,.4fr)]">
        <div className="min-w-0 rounded-2xl bg-card p-5 md:p-0">
          <KutipanDraf draf={draf} />
          <dl className="grid grid-cols-2 gap-x-3 gap-y-4">
            {kolom.filter(({ sembunyi }) => !sembunyi).map(({ label, isi, kunci }) => {
              const ragu = draf.pemeriksaan.find(({ kolom, lulus }) => !lulus && (kolom === kunci || kolom.startsWith(kunci + ".")))?.pesan
                ?? draf.data.ragu.find(({ kolom }) => kolom === kunci)?.alasan;
              return (
                <div key={kunci} className={cn("min-w-0 rounded-lg bg-muted px-3 py-2 wrap-anywhere", kunci === "kirim.alamat" && "col-span-2", ragu && "bg-perlu-cek-bg")}>
                  <dt className="font-semibold">{label}</dt>
                  <dd className="mt-1">{isi}</dd>
                  {ragu && <dd className="mt-1 flex items-start gap-1 text-caption text-perlu-cek"><TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />{ragu}</dd>}
                </div>
              );
            })}
          </dl>
          <Button type="button" disabled variant="secondary" className="mt-4 h-touch md:h-9">Ubah · Segera</Button>
        </div>
        <PemeriksaanDraf pemeriksaan={draf.pemeriksaan} />
      </div>
      <div className="fixed inset-x-0 bottom-(--bottom-bar-height) z-30 flex items-center gap-3 border-t bg-card px-5 py-3 md:static md:mt-5 md:justify-between md:px-0">
        <KonfirmasiTolak nama={nama} sibuk={sibuk} onTolak={(alasan) => void putuskan(alasan)} />
        <Button type="button" id="setujui-draf" disabled={sibuk} onClick={() => setKonfirmasi(true)} className="h-touch flex-1 md:h-9 md:flex-none">
          <Check aria-hidden="true" /> Setujui
        </Button>
      </div>
      <KonfirmasiSetujui nama={nama} pesan={pesanRagu(draf)} deskripsi={deskripsiSetujui[draf.jenis]}
        open={konfirmasi} onOpenChange={setKonfirmasi} onSetujui={() => void putuskan()} />
    </article>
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

  return (
    <>
      <PageTitle>Perlu dicek</PageTitle>
      <p className="-mt-2 mb-5 hidden text-muted-foreground md:block">Pesanan masuk jadwal setelah disetujui.</p>
      {memuat && <LoadingState message="Memuat pesanan yang perlu dicek…" />}
      {galat && <ErrorState message="Pesanan belum bisa dimuat. Periksa sambungan lalu coba lagi." onRetry={muatUlang} />}
      {data && (
        <div ref={isi} tabIndex={-1} aria-label="Hasil pemeriksaan pesanan">
          {pilihan?.status === "menunggu" ? (
            <div className="grid items-start gap-5 md:gap-6 lg:grid-cols-[minmax(10rem,15rem)_minmax(0,1fr)]">
              <Antrean antrean={antrean} terpilih={pilihan.id} />
              {HARIAN_MEMAKAI_CONTOH ? (
                <KartuKeputusan key={pilihan.id} draf={pilihan} menu={data.menu} posisi={(indeks + 1) + " dari " + antrean.length} selesai={selesai} />
              ) : (
                <RingkasanKeputusan key={pilihan.id} draf={pilihan} posisi={(indeks + 1) + " dari " + antrean.length} selesai={selesai} />
              )}
            </div>
          ) : pilihan ? (
            <EmptyState
              title={"Pesanan " + namaPelanggan(pilihan)}
              description={keputusanSelesai[pilihan.status]}
              action={
                <div className="flex flex-wrap items-center gap-3">
                  <StatusChip status={pilihan.status} />
                  <Button asChild variant="secondary" className="h-touch md:h-9"><Link href="/cek">Kembali ke Perlu dicek</Link></Button>
                </div>
              }
            />
          ) : terakhir && !idAktif ? (
            <EmptyState
              title={"Pesanan " + namaPelanggan(terakhir.draf) + " " + terakhir.status}
              description={terakhir.status === "disetujui" ? hasilSetujui[terakhir.draf.jenis] : keputusanSelesai.ditolak}
              action={<Button asChild className="h-touch md:h-9"><Link href="/">Lihat Hari ini</Link></Button>}
            />
          ) : (
            <EmptyState
              title={idAktif ? "Pesanan tidak ditemukan di antrean" : "Semua pesanan sudah dicek"}
              description={idAktif ? "Pesanan mungkin sudah diputuskan. Kembali ke antrean untuk memeriksa pesanan lain." : "Pesanan baru muncul di sini setelah pesan pelanggan diteruskan ke CATHETEN."}
              action={<Button asChild variant="secondary" className="h-touch md:h-9"><Link href={idAktif ? "/cek" : "/"}>{idAktif ? "Kembali ke Perlu dicek" : "Lihat Hari ini"}</Link></Button>}
            />
          )}
        </div>
      )}
    </>
  );
}
