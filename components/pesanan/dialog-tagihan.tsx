"use client";

import { Copy } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatUang } from "@/lib/format";
import type { PesananDetail } from "@/lib/kontrak";
import { JendelaKerja, tombolKedua, tombolUtama } from "./bersama";

export function DialogTagihan({ pesanan, teksTagihan, label, className }: {
  pesanan: Pick<PesananDetail, "namaTampil" | "sisa" | "total">;
  teksTagihan: string;
  label: ReactNode;
  className?: string;
}) {
  const [buka, setBuka] = useState(false);
  const [teks, setTeks] = useState(teksTagihan);
  const [gagal, setGagal] = useState(false);
  const id = useId();

  async function salin() {
    try {
      await navigator.clipboard.writeText(teks);
      toast.success("Teks tagihan disalin.");
      setBuka(false);
    } catch {
      setGagal(true);
      toast.error("Teks belum bisa disalin.");
    }
  }

  return (
    <JendelaKerja
      open={buka}
      onOpenChange={(open) => {
        if (open) {
          setTeks(teksTagihan);
          setGagal(false);
        }
        setBuka(open);
      }}
      judul={`Teks tagihan ${pesanan.namaTampil}`}
      keterangan="Teks bisa diubah sebelum disalin."
      pemicu={
        <Button type="button" variant="ghost" className={`${tombolKedua} ${className ?? ""}`}>
          <Copy aria-hidden="true" strokeWidth={1.75} />
          {label}
        </Button>
      }
      kaki={
        <>
          <Button type="button" variant="ghost" className={tombolKedua} onClick={() => setBuka(false)}>Tutup</Button>
          <Button type="button" className={tombolUtama} onClick={salin} disabled={!teks.trim()}>
            <Copy aria-hidden="true" strokeWidth={1.75} />
            Salin teks
          </Button>
        </>
      }
    >
      <Label htmlFor={id} className="mb-2">Teks tagihan</Label>
      <Textarea
        id={id}
        value={teks}
        onChange={(e) => setTeks(e.target.value)}
        className="min-h-32 bg-card md:text-sm"
      />
      <p className="mt-2 flex flex-wrap justify-between gap-2 text-caption text-muted-foreground">
        <span>Sisa {formatUang(pesanan.sisa)} dari {formatUang(pesanan.total)}</span>
        <span>{teks.length} huruf</span>
      </p>
      {gagal && (
        <p role="alert" className="mt-3 rounded-md bg-gagal-bg p-3 text-gagal">
          Browser menolak menyalin. Pilih teks di atas, lalu salin manual.
        </p>
      )}
    </JendelaKerja>
  );
}
