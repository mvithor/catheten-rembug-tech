"use client";

import { Ban, Check, Pencil, Plus } from "lucide-react";
import { useCallback } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/dashboard/states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useData } from "@/hooks/use-data";
import { formatUang } from "@/lib/format";
import { ambilMenu } from "@/lib/ui/data/usaha";

function StatusMenu({ aktif }: { aktif: boolean }) {
  if (aktif) {
    return (
      <Badge className="h-auto rounded-sm border-0 bg-lunas-bg px-2 py-0.5 font-semibold text-lunas md:text-caption">
        <Check aria-hidden="true" strokeWidth={1.75} />
        Bisa dipesan
      </Badge>
    );
  }

  return (
    <Badge className="h-auto rounded-sm border-0 bg-ditolak-bg px-2 py-0.5 font-semibold text-ditolak md:text-caption">
      <Ban aria-hidden="true" strokeWidth={1.75} />
      Nonaktif
    </Badge>
  );
}

export function MenuView() {
  const pemuat = useCallback((signal: AbortSignal) => ambilMenu({ signal }), []);
  const { data, galat, memuat, muatUlang } = useData(pemuat, { kunci: "menu" });

  const daftarMenu = data?.baris ?? [];

  return (
    <div>
      <div className="md:mb-5 md:flex md:items-start md:justify-between md:gap-4">
        <div>
          <h1 className="sr-only md:not-sr-only md:text-title md:font-bold">Menu dan harga</h1>
          <p className="hidden text-tinta-700 md:mt-1 md:block">
            AI hanya menerima menu di daftar ini. Menu lain ditandai Perlu dicek.
          </p>
        </div>
        {/* TODO(FE-5): sambungkan ke dialog tambah menu saat POST /api/web/menu tersedia. */}
        <Button
          type="button"
          disabled
          className="hidden h-10 shrink-0 gap-2 bg-muted px-4 font-semibold text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 md:inline-flex"
        >
          <Plus className="size-4" aria-hidden="true" strokeWidth={1.75} />
          <span>Tambah menu</span>
          <span className="rounded-sm bg-card px-1.5 py-0.5 text-xs font-semibold text-tinta-500">
            Segera
          </span>
        </Button>
      </div>

      {galat ? (
        <ErrorState message={`Daftar menu belum bisa dimuat. ${galat.message}`} onRetry={muatUlang} />
      ) : memuat || !data ? (
        <LoadingState message="Memuat daftar menu…" />
      ) : daftarMenu.length === 0 ? (
        <EmptyState
          title="Belum ada menu"
          description="Tambahkan daftar menu dan sebutan pelanggan supaya pesanan dari chat terbaca tepat."
          action={
            /* TODO(FE-5): sambungkan ke dialog tambah menu saat POST /api/web/menu tersedia. */
            <Button
              type="button"
              disabled
              className="h-touch gap-2 bg-muted px-4 font-semibold text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100 md:h-9"
            >
              <Plus className="size-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Tambah menu</span>
              <span className="rounded-sm bg-card px-1.5 py-0.5 text-xs font-semibold text-tinta-500">
                Segera
              </span>
            </Button>
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <Table>
              <TableHeader className="[&_tr]:border-0">
                <TableRow className="bg-muted hover:bg-muted">
                  <TableHead className="rounded-l-lg px-3 font-semibold text-tinta-700">Menu</TableHead>
                  <TableHead className="px-3 font-semibold text-tinta-700">
                    Sebutan pelanggan yang dikenali
                  </TableHead>
                  <TableHead className="px-3 text-right font-semibold text-tinta-700">Harga</TableHead>
                  <TableHead className="px-3 font-semibold text-tinta-700">Status</TableHead>
                  <TableHead className="rounded-r-lg px-3 text-right font-semibold text-tinta-700">
                    <span className="sr-only">Tindakan</span>
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {daftarMenu.map((menu) => (
                  <TableRow key={menu.id} className="hover:bg-santan-50">
                    <TableCell className="px-3 py-3.5 align-middle font-bold text-foreground">
                      <div>{menu.nama}</div>
                      {menu.isi && (
                        <p className="mt-0.5 text-caption font-normal text-tinta-500">{menu.isi}</p>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3.5 align-middle whitespace-normal">
                      {menu.alias.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {menu.alias.map((sebutan) => (
                            <span
                              key={sebutan}
                              className="rounded-sm bg-muted px-2 py-0.5 text-caption text-tinta-700"
                            >
                              {sebutan}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-caption text-tinta-500">Belum ada sebutan</span>
                      )}
                    </TableCell>
                    <TableCell className="px-3 py-3.5 text-right align-middle font-semibold text-foreground">
                      {formatUang(menu.harga)}
                      <span className="font-normal text-tinta-700"> / {menu.satuan}</span>
                    </TableCell>
                    <TableCell className="px-3 py-3.5 align-middle">
                      <StatusMenu aktif={menu.aktif} />
                    </TableCell>
                    <TableCell className="px-3 py-3.5 text-right align-middle">
                      {/* TODO(FE-5): sambungkan ke dialog ubah menu saat PATCH /api/web/menu/:id tersedia. */}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled
                        className="h-8 gap-1.5 text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" strokeWidth={1.75} />
                        <span>Ubah</span>
                        <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-semibold text-tinta-500">
                          Segera
                        </span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="mt-4 text-caption text-tinta-700">
              Sebutan bertambah saat pemilik membetulkan bacaan AI, supaya pesanan berikutnya terbaca benar.
            </p>
          </div>

          <div className="space-y-4 md:hidden">
            <p className="text-caption text-tinta-700">
              Sebutan di bawah tiap menu bertambah saat pemilik membetulkan bacaan AI.
            </p>
            <ul className="space-y-4">
              {daftarMenu.map((menu) => (
                <li key={menu.id} className="rounded-2xl bg-card p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h2 className="text-card-title font-bold text-foreground">{menu.nama}</h2>
                      {menu.isi && (
                        <p className="mt-0.5 text-caption text-tinta-500">{menu.isi}</p>
                      )}
                    </div>
                    {/* TODO(FE-5): sambungkan ke dialog ubah menu saat PATCH /api/web/menu/:id tersedia. */}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled
                      className="h-11 shrink-0 gap-1 rounded-lg bg-muted px-2.5 text-xs font-semibold text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" strokeWidth={1.75} />
                      <span>Ubah</span>
                      <span>· Segera</span>
                    </Button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-foreground">
                      <span className="font-bold">{formatUang(menu.harga)}</span>{" "}
                      <span className="text-tinta-700">per {menu.satuan}</span>
                    </p>
                    <StatusMenu aktif={menu.aktif} />
                  </div>
                  {menu.alias.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {menu.alias.map((sebutan) => (
                        <span
                          key={sebutan}
                          className="rounded-sm bg-muted px-2.5 py-1 text-caption text-tinta-700"
                        >
                          {sebutan}
                        </span>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ul>
            {/* TODO(FE-5): sambungkan ke dialog tambah menu saat POST /api/web/menu tersedia. */}
            <Button
              type="button"
              disabled
              className="h-touch w-full gap-2 rounded-xl bg-santan-50 font-semibold text-tinta-500 disabled:pointer-events-auto disabled:cursor-not-allowed disabled:opacity-100"
            >
              <Plus className="size-4" aria-hidden="true" strokeWidth={1.75} />
              <span>Tambah menu</span>
              <span className="rounded-sm bg-muted px-1.5 py-0.5 text-xs font-semibold text-tinta-500">
                Segera
              </span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
