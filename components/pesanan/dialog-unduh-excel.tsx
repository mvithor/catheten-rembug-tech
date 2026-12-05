"use client";

import { CalendarDays, ChevronDown, Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { IsiEkspor } from "@/lib/kontrak";
import { EKSPOR_TERSEDIA, rentangCepat, tanggalAcuanPesanan, urlEkspor, type Rentang } from "@/lib/ui/data";
import { JendelaKerja, tombolKedua, TombolSegera, tombolUtama } from "./bersama";
import { labelRentang } from "./logika";
import { PilihRentang } from "./pilih-rentang";

const PILIHAN_ISI: { nilai: IsiEkspor; label: string }[] = [
  { nilai: "pesanan", label: "Daftar pesanan" },
  { nilai: "masak", label: "Daftar masak per hari" },
  { nilai: "bayar", label: "Pembayaran dan sisa" },
];

export function DialogUnduhExcel({ awal, className }: { awal?: Rentang; className?: string }) {
  const [open, setOpen] = useState(false);
  const [rentang, setRentang] = useState<Rentang>();
  const [kalender, setKalender] = useState(false);
  const [isi, setIsi] = useState<IsiEkspor[]>(["pesanan", "masak"]);
  const dipakai = rentang ?? awal ?? rentangCepat("bulan_ini", tanggalAcuanPesanan());

  function ubahBuka(buka: boolean) {
    setOpen(buka);
    if (!buka) {
      setRentang(undefined);
      setKalender(false);
    }
  }

  return (
    <JendelaKerja
      open={open}
      onOpenChange={ubahBuka}
      judul="Unduh Excel"
      keterangan="Satu berkas, satu lembar per isi."
      pemicu={
        <Button type="button" variant="ghost" className={`${tombolKedua} ${className ?? ""}`}>
          <Download aria-hidden="true" strokeWidth={1.75} />
          Unduh Excel
        </Button>
      }
      kaki={
        <>
          <Button type="button" variant="ghost" className={tombolKedua} onClick={() => ubahBuka(false)}>
            Batal
          </Button>
          {!EKSPOR_TERSEDIA ? (
            <TombolSegera>
              <Download aria-hidden="true" strokeWidth={1.75} />
              Unduh
            </TombolSegera>
          ) : isi.length === 0 ? (
            <Button type="button" disabled className={tombolUtama}>Unduh</Button>
          ) : (
            <Button asChild className={tombolUtama}>
              <a href={urlEkspor({ ...dipakai, isi })} download>
                <Download aria-hidden="true" strokeWidth={1.75} />
                Unduh
              </a>
            </Button>
          )}
        </>
      }
    >
      <p className="mb-1.5 font-semibold">Rentang</p>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={kalender}
        onClick={() => setKalender(!kalender)}
        className="h-touch w-full justify-start gap-2 border-input px-3 font-normal"
      >
        <CalendarDays aria-hidden="true" strokeWidth={1.75} />
        <span className="flex-1 text-left">{labelRentang(dipakai.dari, dipakai.sampai)}</span>
        <ChevronDown aria-hidden="true" strokeWidth={1.75} />
      </Button>
      {kalender && (
        <div className="mt-3">
          <PilihRentang nilai={dipakai} onPilih={setRentang} />
        </div>
      )}
      <fieldset className="mt-4">
        <legend className="mb-1 font-semibold">Isi</legend>
        {PILIHAN_ISI.map(({ nilai, label }) => (
          <label key={nilai} className="flex min-h-touch cursor-pointer items-center gap-3 md:min-h-9">
            <Checkbox
              checked={isi.includes(nilai)}
              onCheckedChange={(centang) =>
                setIsi((sebelum) => (centang === true ? [...sebelum, nilai] : sebelum.filter((v) => v !== nilai)))}
              className="size-5"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {!EKSPOR_TERSEDIA && <p className="mt-3 text-caption text-muted-foreground">Unduhan belum tersedia.</p>}
    </JendelaKerja>
  );
}
