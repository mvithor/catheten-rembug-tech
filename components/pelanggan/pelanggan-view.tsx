"use client";

import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Pencil,
  Search,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useData } from "@/hooks/use-data";
import { formatUang } from "@/lib/format";
import {
  ambilPelanggan,
  hitungRingkasanPelanggan,
  olahPelanggan,
  paginasiPelanggan,
  type ArahUrut,
  type FilterStatusPelanggan,
  type KolomUrutPelanggan,
} from "@/lib/ui/data/usaha";
import { DialogUbahPelanggan } from "./dialog-ubah-pelanggan";

const PILIHAN_PER_HALAMAN = [10, 20, 50] as const;

function IkonUrut({ aktif, arah }: { aktif: boolean; arah: ArahUrut }) {
  if (!aktif) {
    return <ArrowUpDown className="size-3.5 text-tinta-500" aria-hidden="true" strokeWidth={1.75} />;
  }
  return arah === "asc"
    ? <ArrowUp className="size-3.5 text-primary" aria-hidden="true" strokeWidth={1.75} />
    : <ArrowDown className="size-3.5 text-primary" aria-hidden="true" strokeWidth={1.75} />;
}

export function PelangganView() {
  const [cariInput, setCariInput] = useState("");
  const [cariAktif, setCariAktif] = useState("");
  const [status, setStatus] = useState<FilterStatusPelanggan>("semua");
  const [urut, setUrut] = useState<KolomUrutPelanggan>("belumLunas");
  const [arah, setArah] = useState<ArahUrut>("desc");
  const [halaman, setHalaman] = useState(1);
  const [perHalaman, setPerHalaman] = useState<number>(10);
  const [batasSeluler, setBatasSeluler] = useState(10);

  useEffect(() => {
    const jeda = setTimeout(() => {
      const bersih = cariInput.trim();
      setCariAktif((sebelum) => {
        if (sebelum !== bersih) {
          setHalaman(1);
          setBatasSeluler(10);
        }
        return bersih;
      });
    }, 200);
    return () => clearTimeout(jeda);
  }, [cariInput]);

  const pemuat = useCallback(
    (signal: AbortSignal) => ambilPelanggan({ cari: cariAktif || undefined }, { signal }),
    [cariAktif],
  );

  const { data, galat, memuat, muatUlang } = useData(pemuat, {
    kunci: `pelanggan:${cariAktif}`,
  });

  const ringkasan = useMemo(
    () => hitungRingkasanPelanggan(data?.baris ?? []),
    [data],
  );

  const terolah = useMemo(
    () => olahPelanggan(data?.baris ?? [], { status, urut, arah }),
    [data, status, urut, arah],
  );

  const paginasi = useMemo(
    () => paginasiPelanggan(terolah, halaman, perHalaman),
    [terolah, halaman, perHalaman],
  );

  const daftarSeluler = useMemo(
    () => terolah.slice(0, batasSeluler),
    [terolah, batasSeluler],
  );

  function ubahUrut(kolom: KolomUrutPelanggan) {
    setHalaman(1);
    if (urut === kolom) {
      setArah((sebelum) => (sebelum === "asc" ? "desc" : "asc"));
      return;
    }
    setUrut(kolom);
    setArah(kolom === "nama" ? "asc" : "desc");
  }

  function ubahStatus(nilai: string) {
    if (nilai === "semua" || nilai === "belum_lunas") {
      setStatus(nilai);
      setHalaman(1);
      setBatasSeluler(10);
    }
  }

  function aturUlangSaringan() {
    setCariInput("");
    setCariAktif("");
    setStatus("semua");
    setHalaman(1);
    setBatasSeluler(10);
  }

  return (
    <div>
      <div className="md:mb-5">
        <h1 className="sr-only md:not-sr-only md:text-title md:font-bold">Pelanggan</h1>
        <p className="hidden text-tinta-700 md:mt-1 md:block">
          Tercatat otomatis saat pesanan pertama disetujui.
        </p>
      </div>

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:order-2 md:w-72">
          <label htmlFor="cari-pelanggan" className="sr-only">
            Cari nama atau alamat
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-tinta-500"
            aria-hidden="true"
            strokeWidth={1.75}
          />
          <Input
            id="cari-pelanggan"
            type="search"
            value={cariInput}
            onChange={(e) => setCariInput(e.target.value)}
            placeholder="Cari nama atau alamat"
            className="h-touch rounded-xl border-input bg-card pl-9 pr-3 text-base placeholder:text-tinta-500 md:h-9 md:rounded-lg md:bg-muted md:text-sm"
          />
        </div>

        <Tabs value={status} onValueChange={ubahStatus} className="w-full md:order-1 md:w-auto">
          <TabsList className="grid w-full grid-cols-2 rounded-tab bg-santan-50 p-1 group-data-horizontal/tabs:h-auto md:inline-flex md:w-fit md:bg-muted">
            <TabsTrigger
              value="semua"
              className="min-h-11 gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-tinta-700 data-active:bg-card data-active:font-bold data-active:text-foreground data-active:shadow-current md:min-h-8"
            >
              <span>Semua</span>
              <span className="rounded-sm bg-background px-1.5 py-0.5 text-xs font-semibold text-tinta-700 md:bg-muted">
                {ringkasan.semua}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="belum_lunas"
              className="min-h-11 gap-2 rounded-md px-3 py-1.5 text-sm font-medium text-tinta-700 data-active:bg-card data-active:font-bold data-active:text-foreground data-active:shadow-current md:min-h-8"
            >
              <span>Belum lunas</span>
              <span className="rounded-sm bg-background px-1.5 py-0.5 text-xs font-semibold text-tinta-700 md:bg-muted">
                {ringkasan.belumLunas}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {galat ? (
        <ErrorState message={`Daftar pelanggan belum bisa dimuat. ${galat.message}`} onRetry={muatUlang} />
      ) : memuat || !data ? (
        <LoadingState message="Memuat daftar pelanggan…" />
      ) : terolah.length === 0 ? (
        <EmptyState
          title={cariAktif || status === "belum_lunas" ? "Tidak ada pelanggan yang cocok" : "Belum ada pelanggan"}
          description={
            cariAktif || status === "belum_lunas"
              ? "Ubah kata kunci pencarian atau tampilkan semua pelanggan."
              : "Pelanggan tercatat otomatis saat pesanan pertama disetujui di WhatsApp atau web."
          }
          action={
            cariAktif || status === "belum_lunas" ? (
              <Button
                type="button"
                variant="secondary"
                onClick={aturUlangSaringan}
                className="h-touch px-4 font-semibold md:h-9"
              >
                Tampilkan semua
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader className="[&_tr]:border-0">
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead
                    aria-sort={urut === "nama" ? (arah === "asc" ? "ascending" : "descending") : "none"}
                    className="rounded-l-lg px-3"
                  >
                    <button
                      type="button"
                      onClick={() => ubahUrut("nama")}
                      className="inline-flex items-center gap-1.5 font-semibold text-tinta-700 hover:text-foreground"
                    >
                      <span>Pelanggan</span>
                      <IkonUrut aktif={urut === "nama"} arah={arah} />
                    </button>
                  </TableHead>
                  <TableHead className="px-3 font-semibold text-tinta-700">Alamat</TableHead>
                  <TableHead className="px-3 text-right font-semibold text-tinta-700">Pesanan</TableHead>
                  <TableHead
                    aria-sort={urut === "nilai" ? (arah === "asc" ? "ascending" : "descending") : "none"}
                    className="px-3 text-right"
                  >
                    <button
                      type="button"
                      onClick={() => ubahUrut("nilai")}
                      className="ml-auto inline-flex items-center gap-1.5 font-semibold text-tinta-700 hover:text-foreground"
                    >
                      <span>Total nilai</span>
                      <IkonUrut aktif={urut === "nilai"} arah={arah} />
                    </button>
                  </TableHead>
                  <TableHead
                    aria-sort={urut === "belumLunas" ? (arah === "asc" ? "ascending" : "descending") : "none"}
                    className="px-3 text-right"
                  >
                    <button
                      type="button"
                      onClick={() => ubahUrut("belumLunas")}
                      className="ml-auto inline-flex items-center gap-1.5 font-semibold text-tinta-700 hover:text-foreground"
                    >
                      <span>Belum dibayar</span>
                      <IkonUrut aktif={urut === "belumLunas"} arah={arah} />
                    </button>
                  </TableHead>
                  <TableHead className="rounded-r-lg px-3 text-right font-semibold text-tinta-700">
                    <span className="sr-only">Tindakan</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginasi.baris.map((pelanggan) => (
                  <TableRow key={pelanggan.id} className="hover:bg-santan-50">
                    <TableCell className="px-3 py-3 font-bold text-foreground">
                      {pelanggan.nama}
                      {!!pelanggan.namaLain?.length && (
                        <p className="max-w-60 wrap-anywhere whitespace-normal text-caption font-normal text-muted-foreground">
                          {pelanggan.namaLain.join(" · ")}
                        </p>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-tinta-700">
                      {pelanggan.alamat ?? <span className="text-tinta-500">Belum dicatat</span>}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right text-tinta-700">
                      {pelanggan.pesanan}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right text-tinta-700">
                      {formatUang(pelanggan.nilai)}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                      {pelanggan.belumLunas > 0 ? (
                        <span className="font-bold text-gagal">{formatUang(pelanggan.belumLunas)}</span>
                      ) : (
                        <span className="text-tinta-700">Lunas</span>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3 text-right">
                      <DialogUbahPelanggan
                        pelanggan={pelanggan}
                        onTersimpan={muatUlang}
                        pemicu={
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Ubah ${pelanggan.nama}`}
                            className="h-8 gap-1.5 font-semibold"
                          >
                            <Pencil className="size-3.5" aria-hidden="true" strokeWidth={1.75} />
                            Ubah
                          </Button>
                        }
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4 text-caption text-tinta-700">
              <p>
                Menampilkan {paginasi.mulai} sampai {paginasi.selesai} dari {paginasi.total} pelanggan
              </p>
              <div className="flex flex-wrap items-center gap-4">
                <div className="flex items-center gap-2">
                  <label htmlFor="per-halaman-pelanggan">Baris per halaman</label>
                  <Select
                    value={String(perHalaman)}
                    onValueChange={(nilai) => {
                      setPerHalaman(Number(nilai));
                      setHalaman(1);
                    }}
                  >
                    <SelectTrigger id="per-halaman-pelanggan" className="h-8 w-16 bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PILIHAN_PER_HALAMAN.map((opsi) => (
                        <SelectItem key={opsi} value={String(opsi)}>
                          {opsi}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <span className="font-semibold text-foreground">
                  Halaman {paginasi.halaman} dari {paginasi.totalHalaman}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Halaman pertama"
                    disabled={paginasi.halaman <= 1}
                    onClick={() => setHalaman(1)}
                    className="size-8 bg-muted/60 hover:bg-muted disabled:pointer-events-auto disabled:cursor-not-allowed"
                  >
                    <ChevronsLeft className="size-4" aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Halaman sebelumnya"
                    disabled={paginasi.halaman <= 1}
                    onClick={() => setHalaman((sebelum) => Math.max(1, sebelum - 1))}
                    className="size-8 bg-muted/60 hover:bg-muted disabled:pointer-events-auto disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Halaman berikutnya"
                    disabled={paginasi.halaman >= paginasi.totalHalaman}
                    onClick={() => setHalaman((sebelum) => Math.min(paginasi.totalHalaman, sebelum + 1))}
                    className="size-8 bg-muted/60 hover:bg-muted disabled:pointer-events-auto disabled:cursor-not-allowed"
                  >
                    <ChevronRight className="size-4" aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Halaman terakhir"
                    disabled={paginasi.halaman >= paginasi.totalHalaman}
                    onClick={() => setHalaman(paginasi.totalHalaman)}
                    className="size-8 bg-muted/60 hover:bg-muted disabled:pointer-events-auto disabled:cursor-not-allowed"
                  >
                    <ChevronsRight className="size-4" aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-3 md:hidden">
            <ul className="divide-y divide-border overflow-hidden rounded-2xl bg-card">
              {daftarSeluler.map((pelanggan) => (
                <li key={pelanggan.id} className="px-4 py-3.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="min-w-0 truncate font-bold text-foreground">{pelanggan.nama}</p>
                    {pelanggan.belumLunas > 0 ? (
                      <span className="shrink-0 font-bold text-gagal">{formatUang(pelanggan.belumLunas)}</span>
                    ) : (
                      <span className="shrink-0 text-caption font-semibold text-tinta-700">Lunas</span>
                    )}
                  </div>
                  {!!pelanggan.namaLain?.length && (
                    <p className="mt-1 wrap-anywhere text-caption text-muted-foreground">{pelanggan.namaLain.join(" · ")}</p>
                  )}
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="min-w-0 truncate text-caption text-tinta-500">
                      {pelanggan.pesanan} pesanan · {pelanggan.alamat ?? formatUang(pelanggan.nilai)}
                    </p>
                    <DialogUbahPelanggan
                      pelanggan={pelanggan}
                      onTersimpan={muatUlang}
                      pemicu={
                        <Button
                          type="button"
                          variant="ghost"
                          aria-label={`Ubah ${pelanggan.nama}`}
                          className="h-11 shrink-0 gap-1 rounded-lg bg-muted px-3 text-xs font-semibold"
                        >
                          <Pencil className="size-3.5" aria-hidden="true" strokeWidth={1.75} />
                          Ubah
                        </Button>
                      }
                    />
                  </div>
                </li>
              ))}
            </ul>

            {terolah.length > daftarSeluler.length && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setBatasSeluler((sebelum) => sebelum + 10)}
                className="h-touch w-full rounded-xl bg-card font-semibold text-foreground hover:bg-santan-50"
              >
                Muat 10 lagi ({daftarSeluler.length} dari {terolah.length})
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
