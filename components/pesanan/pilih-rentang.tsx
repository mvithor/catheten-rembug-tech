"use client";

import { Check } from "lucide-react";
import { useState } from "react";
import { id } from "react-day-picker/locale";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { keDate, keTanggal, RENTANG_CEPAT, rentangCepat, tanggalAcuanPesanan, type Rentang } from "@/lib/ui/data";

/** Rentang cepat dan kalender. `susunan` "samping" untuk popover desktop. */
export function PilihRentang({ nilai, onPilih, susunan = "tumpuk" }: {
  nilai: Rentang | undefined;
  onPilih: (rentang: Rentang) => void;
  susunan?: "tumpuk" | "samping";
}) {
  const acuan = tanggalAcuanPesanan();
  const [bulan, setBulan] = useState(() => keDate(nilai?.dari ?? acuan));
  const samping = susunan === "samping";

  function pilihHari(date: Date) {
    const hari = keTanggal(date);
    // Ketukan pertama memilih satu hari, ketukan kedua menutup rentangnya.
    if (!nilai || nilai.dari !== nilai.sampai) onPilih({ dari: hari, sampai: hari });
    else onPilih(hari < nilai.dari ? { dari: hari, sampai: nilai.dari } : { dari: nilai.dari, sampai: hari });
  }

  return (
    <div className={cn("flex", samping ? "flex-row" : "flex-col gap-3")}>
      <div role="group" aria-label="Rentang cepat" className={cn(samping ? "flex w-40 flex-col gap-1 border-r p-2" : "flex flex-wrap gap-2")}>
        {RENTANG_CEPAT.map(({ kunci, label }) => {
          const rentang = rentangCepat(kunci, acuan);
          const aktif = nilai?.dari === rentang.dari && nilai.sampai === rentang.sampai;
          return (
            <Button
              key={kunci}
              type="button"
              variant="ghost"
              aria-pressed={aktif}
              onClick={() => {
                onPilih(rentang);
                setBulan(keDate(rentang.dari));
              }}
              className={cn(
                samping
                  ? "h-9 justify-between px-3 font-normal aria-pressed:bg-muted aria-pressed:font-semibold"
                  : "h-touch rounded-full bg-muted px-4 aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-foreground",
              )}
            >
              {label}
              {samping && aktif && <Check aria-hidden="true" strokeWidth={1.75} />}
            </Button>
          );
        })}
      </div>
      <Calendar
        mode="range"
        locale={id}
        weekStartsOn={1}
        showOutsideDays={false}
        month={bulan}
        onMonthChange={setBulan}
        today={keDate(acuan)}
        selected={nilai ? { from: keDate(nilai.dari), to: keDate(nilai.sampai) } : undefined}
        onSelect={(_, hari) => pilihHari(hari)}
        classNames={{ today: "rounded-md ring-2 ring-primary ring-inset" }}
        className={cn(
          "[&_[data-range-middle=true]]:bg-accent",
          samping
            ? "p-3 [--cell-size:--spacing(9)]"
            : "mx-auto w-full max-w-sm rounded-xl bg-muted p-0 [--cell-size:--spacing(10)] [&_button]:min-h-touch [&_nav_button]:size-touch",
        )}
      />
    </div>
  );
}
