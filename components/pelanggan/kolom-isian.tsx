"use client";

import { CircleX } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { Label } from "@/components/ui/label";

// Dipakai formulir pelanggan, menu, dan pengaturan.

export const gayaIsian = "h-touch rounded-lg border-input bg-card text-base text-foreground md:h-10 md:text-sm";

export function KolomIsian({ id, label, galat, keterangan, children }: {
  id: string;
  label: string;
  galat?: string;
  keterangan?: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="font-semibold text-foreground">{label}</Label>
      {children}
      {galat && (
        <p id={`${id}-galat`} role="alert" className="flex items-center gap-1.5 text-caption font-semibold text-gagal">
          <CircleX className="size-4 shrink-0" aria-hidden="true" strokeWidth={1.75} />
          {galat}
        </p>
      )}
      {keterangan && <p id={`${id}-keterangan`} className="text-caption text-muted-foreground">{keterangan}</p>}
    </div>
  );
}

export const atributIsian = (id: string, galat?: string) => ({
  id,
  "aria-invalid": galat ? true : undefined,
  "aria-describedby": galat ? `${id}-galat` : undefined,
});

/** Satu pengiriman pada satu waktu; galatnya menjadi kalimat untuk ditampilkan. */
export function useSimpan() {
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState("");
  const terkunci = useRef(false);

  async function simpan(kerja: () => Promise<void>) {
    if (terkunci.current) return;
    terkunci.current = true;
    setSibuk(true);
    setGalat("");
    try {
      await kerja();
    } catch (sebab) {
      setGalat(`Belum tersimpan. ${sebab instanceof Error ? sebab.message : "Coba lagi."}`);
    } finally {
      terkunci.current = false;
      setSibuk(false);
    }
  }

  return { sibuk, galat, setGalat, simpan };
}
