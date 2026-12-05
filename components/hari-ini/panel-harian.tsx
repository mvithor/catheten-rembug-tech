import { Printer, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { DialogUnduhExcel } from "@/components/pesanan/dialog-unduh-excel";
import { Button } from "@/components/ui/button";
import { StatusChip } from "@/components/dashboard/status-chip";
import type { HariIni, PesananRingkas } from "@/lib/kontrak";
import { formatJam, formatTanggal, formatUang } from "@/lib/ui/format";
import { labelSumber } from "@/lib/ui/data/harian";
import { waktuWib } from "@/lib/ui/data/pesanan";

function MenuPesanan({ item }: { item: PesananRingkas["item"] }) {
  return item.map(({ namaMenu, jumlah }, indeks) => (
    <span className="block wrap-anywhere" key={indeks}>{namaMenu} × {jumlah}</span>
  ));
}

function CaraPesanan({ pesanan }: { pesanan: PesananRingkas }) {
  if (pesanan.cara === "diambil") return "Ambil sendiri";
  if (pesanan.cara === "diantar") return pesanan.alamat ? "Kirim, " + pesanan.alamat : "Kirim";
  return "Cara pengiriman belum disebut";
}

export function JadwalHarian({ jadwal, berikutnyaId }: { jadwal: HariIni["jadwal"]; berikutnyaId?: string }) {
  return (
    <section aria-labelledby="judul-jadwal" className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3">
        <h2 id="judul-jadwal" className="text-section font-bold">Jadwal kirim dan ambil</h2>
        <Link href="/pesanan" className="inline-flex min-h-touch items-center rounded-sm text-caption font-semibold text-primary underline underline-offset-2 md:min-h-9">
          Semua pesanan
        </Link>
      </div>
      <ul className="divide-y rounded-2xl bg-card px-4 lg:hidden">
        {jadwal.map((pesanan) => (
          <li key={pesanan.id} className="grid min-h-16 grid-cols-[3.6rem_minmax(0,1fr)_auto] items-center gap-2 py-3">
            <div className="font-bold">
              {pesanan.jamKirim ? formatJam(pesanan.jamKirim) : "Belum ada"}
              {pesanan.id === berikutnyaId && <p className="text-xs font-semibold text-primary">berikutnya</p>}
            </div>
            <div className="min-w-0 wrap-anywhere">
              <p className="font-semibold">{pesanan.namaTampil}</p>
              <div className="text-caption text-muted-foreground"><MenuPesanan item={pesanan.item} /></div>
            </div>
            <div className="flex flex-col items-end gap-1">
              <StatusChip status={pesanan.statusBayar} />
              {pesanan.status === "selesai" && <StatusChip status="selesai" />}
            </div>
          </li>
        ))}
      </ul>
      <table className="hidden w-full table-fixed text-left lg:table">
        <caption className="sr-only">Jadwal kirim dan ambil</caption>
        <thead className="bg-muted text-caption text-muted-foreground"><tr>
          <th scope="col" className="w-[13%] px-3 py-2">Jam</th>
          <th scope="col" className="w-[31%] px-3 py-2">Pelanggan</th>
          <th scope="col" className="w-[24%] px-3 py-2">Pesanan</th>
          <th scope="col" className="w-[19%] px-3 py-2">Bayar</th>
          <th scope="col" className="px-3 py-2">Asal</th>
        </tr></thead>
        <tbody className="divide-y border-b">
          {jadwal.map((pesanan) => (
            <tr className="hover:bg-santan-50" key={pesanan.id}>
              <td className="px-3 py-2.5 font-bold">
                {pesanan.jamKirim ? formatJam(pesanan.jamKirim) : "Belum ada"}
                {pesanan.id === berikutnyaId && <p className="text-caption font-semibold text-primary">berikutnya</p>}
              </td>
              <td className="px-3 py-2.5 wrap-anywhere">
                <p className="font-semibold">{pesanan.namaTampil}</p>
                <p className="text-caption text-muted-foreground"><CaraPesanan pesanan={pesanan} /></p>
              </td>
              <td className="px-3 py-2.5"><MenuPesanan item={pesanan.item} /></td>
              <td className="px-3 py-2.5">
                <StatusChip status={pesanan.statusBayar} />
                {pesanan.statusBayar === "dp" && <p className="mt-0.5 text-caption text-dp">{formatUang(pesanan.dibayar)}</p>}
                {pesanan.status === "selesai" && <div className="mt-1"><StatusChip status="selesai" /></div>}
              </td>
              <td className="px-3 py-2.5 text-caption text-muted-foreground">{labelSumber[pesanan.sumber]}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

export function AlatDapur({ className, tanggal }: { className: string; tanggal: string }) {
  return (
    <div className={className}>
      <Button variant="ghost" type="button" className="h-touch px-3 md:h-9" onClick={() => window.print()}>
        <Printer aria-hidden="true" /> <span>Cetak<span className="hidden md:inline"> lembar dapur</span></span>
      </Button>
      <DialogUnduhExcel awal={{ dari: tanggal, sampai: tanggal }} />
    </div>
  );
}

export function DaftarMasak({ daftar, tanggalAlat, kapasitas, satuan = "box" }: {
  daftar: HariIni["daftarMasak"];
  tanggalAlat?: string;
  /** Batas masak per hari; kosong berarti tidak dipakai. */
  kapasitas?: number | null;
  /** "box/porsi" bila ada item bersatuan selain box hari itu. */
  satuan?: HariIni["kapasitasSatuan"];
}) {
  const jumlahBox = daftar.reduce((total, item) => total + item.jumlah, 0);
  const lewat = kapasitas ? jumlahBox - kapasitas : 0;
  return (
    <section aria-labelledby="judul-masak" className="hari-masak rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
        <h2 id="judul-masak" className="text-section font-bold">Daftar masak</h2>
        <span className="text-caption text-muted-foreground">yang disetujui</span>
      </div>
      {kapasitas ? (
        <div className="mt-1 mb-4">
          {/* Total box tetap fokus layar; batas ditulis lebih kecil agar muat di layar HP. */}
          <p className="font-bold wrap-anywhere">
            <span className="text-focus">{jumlahBox}</span>
            <span className="text-section text-tinta-700"> / {kapasitas} {satuan}</span>
            <span className="sr-only"> dari kapasitas masak per hari</span>
          </p>
          {lewat > 0 ? (
            <p role="note" className="mt-2 flex items-start gap-2 rounded-lg bg-perlu-cek-bg px-3 py-2 font-semibold text-perlu-cek wrap-anywhere">
              <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
              <span><span className="sr-only">Perlu dicek. </span>Lewat kapasitas {lewat} {satuan}.</span>
            </p>
          ) : <p className="text-caption text-muted-foreground">kapasitas masak per hari</p>}
        </div>
      ) : <p className="mt-1 mb-4 text-focus font-bold">{jumlahBox} box</p>}
      <ul className="grid gap-3">
        {daftar.map(({ namaMenu, jumlah }) => (
          <li key={namaMenu}>
            <div className="mb-1 flex justify-between gap-2">
              <span className="wrap-anywhere">{namaMenu}</span><strong className="shrink-0">{jumlah} box</strong>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-sm bg-accent">
              <div className="h-full rounded-sm bg-input" style={{ width: (jumlah / daftar[0].jumlah * 100) + "%" }} />
            </div>
          </li>
        ))}
      </ul>
      {tanggalAlat && <AlatDapur tanggal={tanggalAlat} className="mt-4 flex flex-row-reverse flex-wrap justify-end gap-2 md:hidden print:hidden" />}
    </section>
  );
}

export function PembayaranHarian({ pembayaran }: { pembayaran: HariIni["pembayaran"] }) {
  return (
    <section className="rounded-2xl bg-card p-5 md:rounded-xl md:bg-muted" aria-labelledby="judul-bayar">
      <h2 id="judul-bayar" className="mb-3 text-section font-bold">Pembayaran hari ini</h2>
      <dl className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 gap-y-1.5">
        <dt>Nilai pesanan</dt><dd className="text-right font-semibold">{formatUang(pembayaran.nilai)}</dd>
        <dt>Sudah masuk</dt><dd className="text-right font-semibold">{formatUang(pembayaran.masuk)}</dd>
        <dt className="font-semibold text-gagal">Belum dibayar</dt><dd className="text-right font-bold text-gagal">{formatUang(pembayaran.belum)}</dd>
      </dl>
    </section>
  );
}

export function PerubahanHarian({ perubahan }: { perubahan: HariIni["perubahan"] }) {
  return (
    <section aria-labelledby="judul-perubahan">
      <h2 id="judul-perubahan" className="mb-2 text-section font-bold">Perubahan terbaru</h2>
      {perubahan.length > 0 ? <ul className="grid gap-2">
        {perubahan.slice(0, 3).map(({ waktu, keterangan }, indeks) => {
          const { tanggal, jam } = waktuWib(waktu);
          return (
            <li key={indeks}>
              <p className="font-semibold">{keterangan}</p>
              <time dateTime={waktu} className="text-caption text-muted-foreground">{formatTanggal(tanggal)}, {formatJam(jam)}</time>
            </li>
          );
        })}
      </ul> : <p className="text-muted-foreground">Belum ada perubahan pesanan.</p>}
    </section>
  );
}

