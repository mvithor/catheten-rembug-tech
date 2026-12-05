"use client";

import { Copy, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { Draf } from "@/lib/kontrak";

// Entri pemeriksaan "ganda" menandai pesanan, bukan satu isian: tidak dihitung sebagai kolom ragu.
export const KOLOM_GANDA = "ganda";

export const bukanGanda = ({ kolom }: { kolom: string }) => kolom !== KOLOM_GANDA;

export function pesanGanda(pemeriksaan: Draf["pemeriksaan"]) {
  return pemeriksaan.filter(({ kolom, lulus }) => kolom === KOLOM_GANDA && !lulus).map(({ pesan }) => pesan);
}

export function PeringatanGanda({ pemeriksaan }: { pemeriksaan: Draf["pemeriksaan"] }) {
  const pesan = pesanGanda(pemeriksaan);
  if (pesan.length === 0) return null;
  return (
    <ul aria-label="Peringatan pesanan ganda" className="mb-4 grid gap-2">
      {pesan.map((teks, indeks) => (
        <li key={indeks} className="flex items-start gap-2 rounded-lg bg-perlu-cek-bg px-3 py-2 font-semibold text-perlu-cek wrap-anywhere">
          <TriangleAlert aria-hidden="true" strokeWidth={1.75} className="mt-0.5 size-4 shrink-0" />
          <span><span className="sr-only">Perlu dicek. </span>{teks}</span>
        </li>
      ))}
    </ul>
  );
}

export async function salinTeksTanya(teks: string) {
  try {
    await navigator.clipboard.writeText(teks);
    toast.success("Teks tanya tersalin");
    return true;
  } catch {
    toast.error("Teks belum bisa disalin.");
    return false;
  }
}

export function SalinTeksTanya({ teksTanya }: { teksTanya?: string | null }) {
  const [gagal, setGagal] = useState(false);
  const id = useId();
  if (!teksTanya?.trim()) return null;
  const teks = teksTanya;

  async function salin() {
    setGagal(!(await salinTeksTanya(teks)));
  }

  return (
    <>
      <Button type="button" variant="secondary" className="h-touch md:h-9" onClick={salin}
        aria-describedby={gagal ? id : undefined}>
        <Copy aria-hidden="true" strokeWidth={1.75} /> Salin teks tanya
      </Button>
      {gagal && (
        <div id={id} role="alert" className="basis-full rounded-lg bg-gagal-bg p-3 text-gagal">
          <p>Browser menolak menyalin. Pilih teks di bawah, lalu salin manual.</p>
          <p className="mt-2 rounded-md bg-card p-3 whitespace-pre-wrap text-foreground wrap-anywhere select-all">{teks}</p>
        </div>
      )}
    </>
  );
}
