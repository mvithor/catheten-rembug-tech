"use client";

import { CalendarDays } from "lucide-react";
import { useState } from "react";
import { id } from "react-day-picker/locale";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "cn";
import { ResponsivePicker } from "./responsive-picker";
import { keDate, keTanggal, waktuWib } from "@/lib/ui/data/pesanan";
import { formatTanggal } from "@/lib/ui/format";

export function DatePicker({ value, onChange, min, tanggalIsi = [], label, className, children, id: triggerId, petunjuk }: {
  value: string | null;
  onChange: (tanggal: string) => void;
  min?: string;
  tanggalIsi?: string[];
  label: string;
  id?: string;
  petunjuk?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const hariIni = min ?? waktuWib(new Date().toISOString()).tanggal;
  return (
    <ResponsivePicker judul={label} open={open} onOpenChange={setOpen} pemicu={
      <button type="button" id={triggerId}
        aria-label={triggerId && value ? label + ", " + formatTanggal(value) : label}
        aria-describedby={petunjuk}
        className={cn("flex min-h-touch items-center gap-2 rounded-lg px-3 md:min-h-10", className)}>
        <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
        {children}
      </button>
    }>
      <Calendar
        locale={id}
        weekStartsOn={1}
        mode="single"
        className="mx-auto bg-card p-0 [--cell-size:clamp(2.15rem,calc((100dvw-2.5rem)/7),2.75rem)] md:[--cell-size:2.5rem]"
        classNames={{ day: "min-h-(--cell-size) min-w-(--cell-size)" }}
        selected={value ? keDate(value) : undefined}
        defaultMonth={keDate(value ?? hariIni)}
        today={keDate(hariIni)}
        disabled={min ? { before: keDate(min) } : undefined}
        modifiers={{ terisi: tanggalIsi.map(keDate) }}
        modifiersClassNames={{ terisi: "[&_button]:underline [&_button]:underline-offset-4" }}
        showOutsideDays={false}
        onSelect={(date) => {
          if (!date) return;
          onChange(keTanggal(date));
          setOpen(false);
        }}
      />
    </ResponsivePicker>
  );
}
