"use client";

import { CalendarDays, ChevronDown, Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import type { IsiEkspor } from "@/lib/kontrak";
import { rentangCepat, tanggalAcuanPesanan, unduhEkspor, type Rentang } from "@/lib/ui/data/pesanan";
import { JendelaKerja, tombolKedua, tombolUtama } from "./bersama";
import { labelRentang } from "./logika";
import { PilihRentang } from "./pilih-rentang";

const PILIHAN_ISI: { nilai: IsiEkspor; label: string }[] = [
  { nilai: "pesanan", label: "Daftar pesanan" },
  { nilai: "masak", label: "Daftar masak per hari" },
  { nilai: "bayar", label: "Pembayaran dan sisa" },
];

export function DialogUnduhExcel({ awal, className, label = "Unduh Excel" }: {
  awal?: Rentang;
  className?: string;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [rentang, setRentang] = useState<Rentang>();
  const [kalender, setKalender] = useState(false);
  const [isi, setIsi] = useState<IsiEkspor[]>(["pesanan", "masak"]);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const permintaan = useRef<AbortController>(null);
  const dipakai = rentang ?? awal ?? rentangCepat("bulan_ini", tanggalAcuanPesanan());

  useEffect(() => () => permintaan.current?.abort(), []);

  function ubahBuka(buka: boolean) {
    setOpen(buka);
    if (!buka) {
      permintaan.current?.abort();
      permintaan.current = null;
      setSibuk(false);
      setGalat("");
      setRentang(undefined);
      setKalender(false);
    }
  }

  async function unduh() {
    if (permintaan.current || !isi.length) return;
    const controller = new AbortController();
    permintaan.current = controller;
    setSibuk(true);
    setGalat("");
    try {
      const { berkas, nama } = await unduhEkspor({ ...dipakai, isi }, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(berkas);
      const tautan = document.createElement("a");
      tautan.href = url;
      tautan.download = nama;
      document.body.append(tautan);
      tautan.click();
      tautan.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      ubahBuka(false);
    } catch (sebab) {
      if (!controller.signal.aborted) {
        setGalat(sebab instanceof Error ? sebab.message : "Unduhan Excel gagal. Coba lagi.");
      }
    } finally {
      if (permintaan.current === controller) {
        permintaan.current = null;
        setSibuk(false);
      }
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
          {label}
        </Button>
      }
      kaki={
        <>
          <Button type="button" variant="ghost" className={tombolKedua} onClick={() => ubahBuka(false)}>
            Batal
          </Button>
          <Button type="button" disabled={sibuk || !isi.length} className={tombolUtama} onClick={() => void unduh()}>
            <Download aria-hidden="true" strokeWidth={1.75} />
            {sibuk ? "Menyiapkan…" : "Unduh"}
          </Button>
        </>
      }
    >
      <p className="mb-1.5 font-semibold">Rentang</p>
      <Button
        type="button"
        variant="ghost"
        disabled={sibuk}
        aria-expanded={kalender}
        onClick={() => setKalender(!kalender)}
        className="h-touch w-full justify-start gap-2 border-input px-3 font-normal"
      >
        <CalendarDays aria-hidden="true" strokeWidth={1.75} />
        <span className="flex-1 text-left">{labelRentang(dipakai.dari, dipakai.sampai)}</span>
        <ChevronDown aria-hidden="true" strokeWidth={1.75} />
      </Button>
      {kalender && !sibuk && (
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
              disabled={sibuk}
              onCheckedChange={(centang) =>
                setIsi((sebelum) => (centang === true ? [...sebelum, nilai] : sebelum.filter((v) => v !== nilai)))}
              className="size-5"
            />
            {label}
          </label>
        ))}
      </fieldset>
      {sibuk && <p role="status" className="mt-3 text-caption text-muted-foreground">Menyiapkan berkas Excel…</p>}
      {galat && <p role="alert" className="mt-3 rounded-lg bg-gagal-bg p-3 text-gagal">{galat}</p>}
    </JendelaKerja>
  );
}
