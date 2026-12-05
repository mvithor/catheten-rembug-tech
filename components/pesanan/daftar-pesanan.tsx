"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useDeferredValue, useState } from "react";
import { EmptyState, ErrorState, LoadingState, PageTitle } from "@/components/dashboard/states";
import { Button } from "@/components/ui/button";
import { useData } from "@/hooks/use-data";
import { useIsMobile } from "@/hooks/use-mobile";
import type { DaftarPesanan as HasilDaftar } from "@/lib/kontrak";
import { muatDaftarPesanan } from "@/lib/ui/data";
import { tombolUtama } from "./bersama";
import { DaftarSeluler } from "./daftar-seluler";
import { DialogUnduhExcel } from "./dialog-unduh-excel";
import { CariPesanan, SaringDesktop, SaringSeluler, TabStatus, type Saringan } from "./saring-pesanan";
import { Paginasi, TabelPesanan } from "./tabel-pesanan";

export function DaftarPesanan() {
  const mobile = useIsMobile();
  const [saringan, setSaringan] = useState<Saringan>({});
  const [halaman, setHalaman] = useState(1);
  const [per, setPer] = useState(10);
  const [banyakSeluler, setBanyakSeluler] = useState(10);
  const cari = useDeferredValue(saringan.cari);
  const saring = { ...saringan, cari };
  const kunciSaring = JSON.stringify(saring);

  const permintaan = {
    ...saring,
    hal: mobile ? 1 : halaman,
    per: mobile ? banyakSeluler : per,
  };
  const { data, galat, memuat, muatUlang } = useData(
    (signal) => muatDaftarPesanan(permintaan, signal),
    { kunci: JSON.stringify(permintaan) },
  );
  // Pertahankan baris yang sudah tampil saat memuat tambahan untuk saringan yang sama.
  const [terakhir, setTerakhir] = useState<{ kunci: string; data: HasilDaftar }>();
  if (mobile && data && (terakhir?.data !== data || terakhir.kunci !== kunciSaring)) {
    setTerakhir({ kunci: kunciSaring, data });
  }
  const hasil = data ?? (mobile && terakhir?.kunci === kunciSaring ? terakhir.data : undefined);
  if (!mobile && data && halaman > Math.max(1, Math.ceil(data.total / per))) {
    setHalaman(Math.max(1, Math.ceil(data.total / per)));
  }

  function ubah(perubahan: Partial<Saringan>) {
    setSaringan((sebelum) => ({ ...sebelum, ...perubahan }));
    setHalaman(1);
    setBanyakSeluler(10);
  }

  const disaring = Boolean(saringan.cari || saringan.status || saringan.dari || saringan.cara);
  const rentang = saringan.dari && saringan.sampai ? { dari: saringan.dari, sampai: saringan.sampai } : undefined;

  return (
    <>
      <div className="md:flex md:items-start md:justify-between md:gap-4">
        <div>
          <PageTitle>Pesanan</PageTitle>
          <p className="hidden text-muted-foreground md:-mt-3 md:mb-5 md:block">Diurutkan menurut hari kirim.</p>
        </div>
        <DialogUnduhExcel className="hidden md:inline-flex" awal={rentang} />
      </div>

      <div className="mb-7 flex flex-col gap-4 md:mb-4 md:flex-row md:flex-wrap md:items-center md:justify-between md:gap-3">
        <div className="order-2 md:order-1">
          <TabStatus status={saringan.status} jumlah={hasil?.jumlahPerStatus} onUbah={ubah} />
        </div>
        <div className="order-1 flex items-center gap-3 md:order-2 md:flex-1 md:justify-end md:gap-2">
          <div className="flex min-w-0 flex-1 md:max-w-xs">
            <CariPesanan cari={saringan.cari ?? ""} onUbah={ubah} />
          </div>
          {mobile
            ? <SaringSeluler saringan={saringan} onUbah={ubah} />
            : <div className="hidden md:contents"><SaringDesktop saringan={saringan} onUbah={ubah} /></div>}
        </div>
      </div>

      {galat ? (
        <div className="mb-5"><ErrorState message={`Daftar pesanan belum bisa dimuat. ${galat.message}`} onRetry={muatUlang} /></div>
      ) : null}
      {!hasil ? (
        galat ? null :
        <LoadingState message="Memuat pesanan…" />
      ) : hasil.total === 0 ? (
        disaring ? (
          <EmptyState
            title="Tidak ada pesanan yang cocok"
            description="Kata pencarian atau saringan tidak cocok dengan pesanan mana pun."
            action={
              <Button
                type="button"
                className={tombolUtama}
                onClick={() => ubah({ cari: undefined, status: undefined, dari: undefined, sampai: undefined, cara: undefined })}
              >
                Hapus saringan
              </Button>
            }
          />
        ) : (
          <EmptyState
            title="Belum ada pesanan"
            description="Pesanan muncul di sini setelah disetujui di Perlu dicek."
            action={
              <Button asChild className={tombolUtama}>
                <Link href="/tambah"><Plus aria-hidden="true" strokeWidth={1.75} />Tambah pesanan</Link>
              </Button>
            }
          />
        )
      ) : mobile ? (
        <DaftarSeluler baris={hasil.baris} total={hasil.total} memuat={memuat} onMuatLagi={galat ? undefined : () => setBanyakSeluler((n) => n + 10)} />
      ) : (
        <div className="hidden md:block">
          <TabelPesanan baris={hasil.baris} />
          <Paginasi
            hal={halaman}
            per={per}
            total={hasil.total}
            onHal={setHalaman}
            onPer={(banyak) => {
              setPer(banyak);
              setHalaman(1);
            }}
          />
        </div>
      )}
      {mobile && hasil && hasil.total > 0 && (
        <DialogUnduhExcel className="mt-4 w-full" awal={rentang} />
      )}
    </>
  );
}
